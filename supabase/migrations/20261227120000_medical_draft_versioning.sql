-- ===========================================================================
-- Versionnement optimiste des brouillons médicaux (consultations, ordonnances)
-- et résolution explicite des conflits. Aucune écriture de brouillon ne peut
-- plus écraser silencieusement une version plus récente.
-- ===========================================================================

alter table public.medical_consultations
  add column if not exists version integer not null default 1;

alter table public.prescriptions
  add column if not exists version integer not null default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'medical_consultations_version_positive'
      and conrelid = 'public.medical_consultations'::regclass
  ) then
    alter table public.medical_consultations
      add constraint medical_consultations_version_positive check (version >= 1);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'prescriptions_version_positive'
      and conrelid = 'public.prescriptions'::regclass
  ) then
    alter table public.prescriptions
      add constraint prescriptions_version_positive check (version >= 1);
  end if;
end;
$$;

-- Toute modification, y compris via une fonction SECURITY DEFINER, incrémente
-- la version. Les inserts conservent la version initiale (1).
create or replace function public.bump_medical_draft_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.version := coalesce(old.version, 0) + 1;
  return new;
end;
$$;

drop trigger if exists medical_consultations_bump_version on public.medical_consultations;
create trigger medical_consultations_bump_version
  before update on public.medical_consultations
  for each row execute function public.bump_medical_draft_version();

drop trigger if exists prescriptions_bump_version on public.prescriptions;
create trigger prescriptions_bump_version
  before update on public.prescriptions
  for each row execute function public.bump_medical_draft_version();

-- Les écritures directes sont interdites : les RPC contrôlées sont désormais
-- le seul chemin d'écriture et imposent la version attendue.
revoke insert, update, delete on public.medical_consultations from authenticated;
revoke insert, update, delete on public.prescriptions from authenticated;
grant select on public.medical_consultations to authenticated;
grant select on public.prescriptions to authenticated;

create or replace function public.raise_draft_version_conflict(
  p_entity text,
  p_record_id uuid,
  p_expected_version integer,
  p_current_version integer,
  p_current_updated_at timestamptz
)
returns void
language plpgsql
set search_path = public
as $$
begin
  raise exception
    'Conflit de version : la version enregistrée sur le serveur a changé (version attendue : %, version actuelle : %).',
    p_expected_version,
    p_current_version
    using errcode = 'P0002',
          detail = json_build_object(
            'code', 'DRAFT_VERSION_CONFLICT',
            'entity', p_entity,
            'id', p_record_id,
            'expectedVersion', p_expected_version,
            'currentVersion', p_current_version,
            'currentUpdatedAt', p_current_updated_at
          )::text;
end;
$$;

revoke all on function public.raise_draft_version_conflict(text, uuid, integer, integer, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Consultation : brouillon
-- ---------------------------------------------------------------------------
drop function if exists public.save_consultation_draft(
  uuid, text, text, text, jsonb, text, text, text, date
);

create function public.save_consultation_draft(
  p_consultation_id uuid,
  p_chief_complaint text,
  p_symptoms text,
  p_observations text,
  p_vital_signs jsonb,
  p_diagnosis_summary text,
  p_treatment_plan text,
  p_recommendations text,
  p_follow_up_date date,
  p_expected_version integer
)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception 'Version attendue de la consultation manquante. Rechargez la page.'
      using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where id = p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation introuvable.' using errcode = 'P0001';
  end if;

  if v_consultation.clinic_id is distinct from v_clinic_id then
    raise exception 'Cette consultation appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Seul le médecin responsable peut modifier cette consultation.'
      using errcode = '42501';
  end if;

  if v_consultation.version <> p_expected_version then
    perform public.raise_draft_version_conflict(
      'consultation', p_consultation_id, p_expected_version,
      v_consultation.version, v_consultation.updated_at
    );
  end if;

  if v_consultation.status not in ('draft', 'amended') then
    raise exception 'Cette consultation est finalisée. Utilisez un amendement.' using errcode = 'P0001';
  end if;

  update public.medical_consultations
  set chief_complaint = nullif(trim(p_chief_complaint), ''),
      symptoms = nullif(trim(p_symptoms), ''),
      observations = nullif(trim(p_observations), ''),
      vital_signs = p_vital_signs,
      diagnosis_summary = nullif(trim(p_diagnosis_summary), ''),
      treatment_plan = nullif(trim(p_treatment_plan), ''),
      recommendations = nullif(trim(p_recommendations), ''),
      follow_up_date = p_follow_up_date,
      updated_at = now()
  where id = p_consultation_id
  returning * into v_consultation;

  return v_consultation;
end;
$$;

revoke all on function public.save_consultation_draft(
  uuid, text, text, text, jsonb, text, text, text, date, integer
) from public, anon;
grant execute on function public.save_consultation_draft(
  uuid, text, text, text, jsonb, text, text, text, date, integer
) to authenticated;

-- ---------------------------------------------------------------------------
-- Consultation : finalisation
-- ---------------------------------------------------------------------------
drop function if exists public.finalize_consultation(uuid);

create function public.finalize_consultation(
  p_consultation_id uuid,
  p_expected_version integer
)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception 'Version attendue de la consultation manquante. Rechargez la page.'
      using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where id = p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation introuvable.' using errcode = 'P0001';
  end if;

  if v_consultation.clinic_id is distinct from v_clinic_id then
    raise exception 'Cette consultation appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Seul le médecin responsable peut finaliser cette consultation.'
      using errcode = '42501';
  end if;

  if v_consultation.version <> p_expected_version then
    perform public.raise_draft_version_conflict(
      'consultation', p_consultation_id, p_expected_version,
      v_consultation.version, v_consultation.updated_at
    );
  end if;

  if v_consultation.status not in ('draft', 'amended') then
    raise exception 'Cette consultation est déjà finalisée.' using errcode = 'P0001';
  end if;

  update public.medical_consultations
  set status = 'finalized',
      finalized_at = now(),
      finalized_by = auth.uid(),
      updated_at = now()
  where id = p_consultation_id
  returning * into v_consultation;

  if v_consultation.appointment_id is not null then
    update public.appointments
    set status = 'completed', updated_at = now()
    where id = v_consultation.appointment_id
      and status not in ('cancelled', 'no_show');
  end if;

  return v_consultation;
end;
$$;

revoke all on function public.finalize_consultation(uuid, integer) from public, anon;
grant execute on function public.finalize_consultation(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Consultation : amendement
-- ---------------------------------------------------------------------------
drop function if exists public.amend_consultation(uuid, text);

create function public.amend_consultation(
  p_consultation_id uuid,
  p_reason text,
  p_expected_version integer
)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Le motif de l''amendement est requis.' using errcode = 'P0001';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception 'Version attendue de la consultation manquante. Rechargez la page.'
      using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where id = p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation introuvable.' using errcode = 'P0001';
  end if;

  if v_consultation.clinic_id is distinct from v_clinic_id then
    raise exception 'Cette consultation appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Seul le médecin responsable peut amender cette consultation.'
      using errcode = '42501';
  end if;

  if v_consultation.version <> p_expected_version then
    perform public.raise_draft_version_conflict(
      'consultation', p_consultation_id, p_expected_version,
      v_consultation.version, v_consultation.updated_at
    );
  end if;

  if v_consultation.status <> 'finalized' then
    raise exception 'Seule une consultation finalisée peut être amendée.' using errcode = 'P0001';
  end if;

  insert into public.consultation_amendments (
    consultation_id, changed_by, reason, previous_snapshot
  )
  values (
    p_consultation_id, auth.uid(), trim(p_reason), to_jsonb(v_consultation)
  );

  update public.medical_consultations
  set status = 'amended', updated_at = now()
  where id = p_consultation_id
  returning * into v_consultation;

  return v_consultation;
end;
$$;

revoke all on function public.amend_consultation(uuid, text, integer) from public, anon;
grant execute on function public.amend_consultation(uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Ordonnance : brouillon
-- ---------------------------------------------------------------------------
drop function if exists public.save_prescription_draft(uuid, uuid, jsonb, text);

create function public.save_prescription_draft(
  p_prescription_id uuid,
  p_consultation_id uuid,
  p_items jsonb,
  p_general_instructions text default null,
  p_expected_version integer default null
)
returns public.prescriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_consultation public.medical_consultations;
  v_prescription public.prescriptions;
  v_item jsonb;
  v_sort integer := 0;
  v_catalog_id uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('prescriptions.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if v_doctor_id is null then
    raise exception 'Un compte médecin est requis.' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30
  then
    raise exception 'Ajoutez entre 1 et 30 médicaments à l''ordonnance.' using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where id = p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation introuvable.' using errcode = 'P0001';
  end if;

  if v_consultation.clinic_id is distinct from v_clinic_id then
    raise exception 'Cette consultation appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('prescriptions.override')
  then
    raise exception 'Seul le médecin responsable peut prescrire pour cette consultation.'
      using errcode = '42501';
  end if;

  if v_consultation.status not in ('finalized', 'amended') then
    raise exception 'Finalisez la consultation avant de préparer une ordonnance.' using errcode = 'P0001';
  end if;

  if p_prescription_id is null then
    insert into public.prescriptions (
      clinic_id, consultation_id, patient_id, doctor_id,
      status, general_instructions, issued_at, version
    )
    values (
      coalesce(v_consultation.clinic_id, v_clinic_id), p_consultation_id,
      v_consultation.patient_id, v_consultation.doctor_id,
      'draft', nullif(trim(coalesce(p_general_instructions, '')), ''), now(), 1
    )
    returning * into v_prescription;
  else
    if p_expected_version is null or p_expected_version < 1 then
      raise exception 'Version attendue de l''ordonnance manquante. Rechargez la page.'
        using errcode = 'P0001';
    end if;

    select * into v_prescription
    from public.prescriptions
    where id = p_prescription_id
    for update;

    if not found then
      raise exception 'Ordonnance introuvable.' using errcode = 'P0001';
    end if;

    if v_prescription.doctor_id <> v_doctor_id
       and not public.has_permission('prescriptions.override')
    then
      raise exception 'Vous n''êtes pas l''auteur de cette ordonnance.' using errcode = '42501';
    end if;

    if v_prescription.consultation_id is distinct from p_consultation_id then
      raise exception 'L''ordonnance ne correspond pas à cette consultation.' using errcode = 'P0001';
    end if;

    if v_prescription.version <> p_expected_version then
      perform public.raise_draft_version_conflict(
        'prescription', p_prescription_id, p_expected_version,
        v_prescription.version, v_prescription.updated_at
      );
    end if;

    if v_prescription.status <> 'draft' then
      raise exception 'Seule une ordonnance en brouillon peut être modifiée.' using errcode = 'P0001';
    end if;

    update public.prescriptions
    set general_instructions = nullif(trim(coalesce(p_general_instructions, '')), ''),
        updated_at = now()
    where id = p_prescription_id
    returning * into v_prescription;

    delete from public.prescription_items
    where prescription_id = p_prescription_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Ligne de prescription invalide.' using errcode = 'P0001';
    end if;

    v_name := trim(coalesce(v_item ->> 'medication_name', ''));
    if v_name = '' then
      raise exception 'Chaque ligne doit indiquer un médicament.' using errcode = 'P0001';
    end if;

    v_catalog_id := null;
    if coalesce(v_item ->> 'catalog_medication_id', '') ~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      select m.id into v_catalog_id
      from public.medication_catalog m
      where m.id = (v_item ->> 'catalog_medication_id')::uuid
        and m.clinic_id = coalesce(v_consultation.clinic_id, v_clinic_id)
      limit 1;
    end if;

    v_sort := v_sort + 1;

    insert into public.prescription_items (
      prescription_id, catalog_medication_id, medication_name, presentation,
      dosage, form, route, frequency, duration, quantity, instructions, sort_order
    )
    values (
      v_prescription.id,
      v_catalog_id,
      left(v_name, 200),
      nullif(left(trim(coalesce(v_item ->> 'presentation', '')), 300), ''),
      nullif(left(trim(coalesce(v_item ->> 'dosage', '')), 200), ''),
      nullif(left(trim(coalesce(v_item ->> 'form', '')), 100), ''),
      nullif(left(trim(coalesce(v_item ->> 'route', '')), 100), ''),
      nullif(left(trim(coalesce(v_item ->> 'frequency', '')), 200), ''),
      nullif(left(trim(coalesce(v_item ->> 'duration', '')), 200), ''),
      nullif(left(trim(coalesce(v_item ->> 'quantity', '')), 100), ''),
      nullif(left(trim(coalesce(v_item ->> 'instructions', '')), 500), ''),
      v_sort
    );
  end loop;

  return v_prescription;
end;
$$;

revoke all on function public.save_prescription_draft(uuid, uuid, jsonb, text, integer)
  from public, anon;
grant execute on function public.save_prescription_draft(uuid, uuid, jsonb, text, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Ordonnance : émission
-- ---------------------------------------------------------------------------
drop function if exists public.issue_prescription(uuid);

create function public.issue_prescription(
  p_prescription_id uuid,
  p_expected_version integer
)
returns public.prescriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_prescription public.prescriptions;
  v_item record;
  v_position integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('prescriptions.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if v_doctor_id is null then
    raise exception 'Un compte médecin est requis.' using errcode = '42501';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception 'Version attendue de l''ordonnance manquante. Rechargez la page.'
      using errcode = 'P0001';
  end if;

  select * into v_prescription
  from public.prescriptions
  where id = p_prescription_id
  for update;

  if not found then
    raise exception 'Ordonnance introuvable.' using errcode = 'P0001';
  end if;

  if v_prescription.doctor_id <> v_doctor_id
     and not public.has_permission('prescriptions.override')
  then
    raise exception 'Vous n''êtes pas l''auteur de cette ordonnance.' using errcode = '42501';
  end if;

  if v_prescription.version <> p_expected_version then
    perform public.raise_draft_version_conflict(
      'prescription', p_prescription_id, p_expected_version,
      v_prescription.version, v_prescription.updated_at
    );
  end if;

  if v_prescription.status <> 'draft' then
    raise exception 'Cette ordonnance a déjà été émise ou annulée.' using errcode = 'P0001';
  end if;

  for v_item in
    select * from public.prescription_items
    where prescription_id = p_prescription_id
    order by sort_order
  loop
    v_position := v_position + 1;
    if coalesce(trim(v_item.medication_name), '') = ''
      or coalesce(trim(v_item.dosage), '') = ''
      or coalesce(trim(v_item.frequency), '') = ''
      or coalesce(trim(v_item.duration), '') = ''
    then
      raise exception 'Ligne % : médicament, dosage, fréquence et durée sont requis.',
        v_position using errcode = 'P0001';
    end if;
  end loop;

  if v_position = 0 then
    raise exception 'Ajoutez au moins un médicament avant de valider l''ordonnance.'
      using errcode = 'P0001';
  end if;

  update public.prescriptions
  set status = 'issued',
      finalized_at = now(),
      finalized_by = auth.uid(),
      issued_at = now(),
      updated_at = now()
  where id = p_prescription_id
  returning * into v_prescription;

  return v_prescription;
end;
$$;

revoke all on function public.issue_prescription(uuid, integer) from public, anon;
grant execute on function public.issue_prescription(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Historique des versions des brouillons médicaux
-- Chaque création/modification conserve le snapshot complet précédent. Aucune
-- écriture directe n'est autorisée : seuls les triggers alimentent l'historique.
-- ---------------------------------------------------------------------------
create table if not exists public.medical_draft_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  entity_type text not null check (entity_type in ('consultation', 'prescription')),
  entity_id uuid not null,
  version integer not null check (version >= 1),
  change_kind text not null check (change_kind in ('created', 'updated')),
  changed_by uuid null,
  changed_at timestamptz not null default now(),
  snapshot jsonb not null
);

create index if not exists medical_draft_history_entity_idx
  on public.medical_draft_history (entity_type, entity_id, version desc);

alter table public.medical_draft_history enable row level security;
revoke all on table public.medical_draft_history from public, anon, authenticated;
grant select on table public.medical_draft_history to authenticated;

drop policy if exists medical_draft_history_select on public.medical_draft_history;
create policy medical_draft_history_select
  on public.medical_draft_history for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and (
      (entity_type = 'consultation' and public.has_permission('consultations.view'))
      or (entity_type = 'prescription' and public.has_permission('prescriptions.view'))
    )
  );

create or replace function public.record_medical_draft_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.medical_draft_history (
      clinic_id, entity_type, entity_id, version, change_kind, changed_by, snapshot
    )
    values (
      new.clinic_id, tg_argv[0], new.id, new.version, 'created', auth.uid(), to_jsonb(new)
    );
  elsif tg_op = 'UPDATE' then
    insert into public.medical_draft_history (
      clinic_id, entity_type, entity_id, version, change_kind, changed_by, snapshot
    )
    values (
      old.clinic_id, tg_argv[0], old.id, old.version, 'updated', auth.uid(), to_jsonb(old)
    );
  end if;

  return coalesce(new, old);
end;
$$;

revoke all on function public.record_medical_draft_history() from public, anon, authenticated;

drop trigger if exists medical_consultations_record_history on public.medical_consultations;
create trigger medical_consultations_record_history
  after insert or update on public.medical_consultations
  for each row execute function public.record_medical_draft_history('consultation');

drop trigger if exists prescriptions_record_history on public.prescriptions;
create trigger prescriptions_record_history
  after insert or update on public.prescriptions
  for each row execute function public.record_medical_draft_history('prescription');
