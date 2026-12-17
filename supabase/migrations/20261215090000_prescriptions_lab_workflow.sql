-- ===========================================================================
-- Prescriptions et demandes d'analyses : cycle complet, catalogues, résultats
-- et traçabilité. Migration additive : les données existantes sont conservées.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Permissions complémentaires pour le suivi des analyses
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, label, category, description, sort_order)
values
  ('lab_requests.process', 'Suivre et saisir les résultats d''analyses', 'medical',
   'Marquer les prélèvements, saisir les résultats et joindre le compte rendu.', 74),
  ('lab_requests.validate', 'Valider les résultats d''analyses', 'medical',
   'Valider les résultats d''analyses avant leur mise à disposition.', 75)
on conflict (permission_key) do update
set label = excluded.label,
    category = excluded.category,
    description = excluded.description,
    sort_order = excluded.sort_order;

insert into public.role_permissions (role, permission_key, allowed)
select 'doctor'::public.user_role, t.key, true
from unnest(array['lab_requests.process', 'lab_requests.validate']) as t(key)
on conflict (role, permission_key) do update set allowed = true;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin'::public.user_role, t.key, true
from unnest(array['lab_requests.process', 'lab_requests.validate']) as t(key)
on conflict (role, permission_key) do update set allowed = true;

-- ---------------------------------------------------------------------------
-- Catalogues médicaments et examens (personnalisables par l'administrateur)
-- ---------------------------------------------------------------------------
create table if not exists public.medication_catalog (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  dosage text,
  form text,
  presentation text,
  route text,
  notes text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists medication_catalog_unique_idx
  on public.medication_catalog (
    clinic_id,
    lower(name),
    coalesce(lower(dosage), ''),
    coalesce(lower(form), '')
  );
create index if not exists medication_catalog_clinic_idx
  on public.medication_catalog (clinic_id, is_active, sort_order);

create table if not exists public.lab_exam_catalog (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  category text not null default 'Général' check (length(trim(category)) > 0),
  name text not null check (length(trim(name)) > 0),
  sample_type text,
  preparation text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists lab_exam_catalog_unique_idx
  on public.lab_exam_catalog (clinic_id, lower(category), lower(name));
create index if not exists lab_exam_catalog_clinic_idx
  on public.lab_exam_catalog (clinic_id, is_active, category, sort_order);

alter table public.medication_catalog enable row level security;
alter table public.lab_exam_catalog enable row level security;

drop policy if exists "medication_catalog_staff_select" on public.medication_catalog;
create policy "medication_catalog_staff_select"
  on public.medication_catalog for select to authenticated
  using (clinic_id = public.current_clinic_id() and public.is_staff());

drop policy if exists "medication_catalog_admin_write" on public.medication_catalog;
create policy "medication_catalog_admin_write"
  on public.medication_catalog for all to authenticated
  using (clinic_id = public.current_clinic_id() and public.has_permission('catalog.manage'))
  with check (clinic_id = public.current_clinic_id() and public.has_permission('catalog.manage'));

drop policy if exists "lab_exam_catalog_staff_select" on public.lab_exam_catalog;
create policy "lab_exam_catalog_staff_select"
  on public.lab_exam_catalog for select to authenticated
  using (clinic_id = public.current_clinic_id() and public.is_staff());

drop policy if exists "lab_exam_catalog_admin_write" on public.lab_exam_catalog;
create policy "lab_exam_catalog_admin_write"
  on public.lab_exam_catalog for all to authenticated
  using (clinic_id = public.current_clinic_id() and public.has_permission('catalog.manage'))
  with check (clinic_id = public.current_clinic_id() and public.has_permission('catalog.manage'));

grant select, insert, update, delete on public.medication_catalog to authenticated;
grant select, insert, update, delete on public.lab_exam_catalog to authenticated;

-- Catalogue de référence : dénominations et présentations uniquement, sans
-- posologie ni conduite thérapeutique prédéfinie.
insert into public.medication_catalog (clinic_id, name, dosage, form, route, sort_order)
select c.id, v.name, v.dosage, v.form, v.route, v.sort_order
from public.clinics c
cross join (
  values
    ('Paracétamol', '500 mg', 'Comprimé', 'Orale', 10),
    ('Paracétamol', '1000 mg', 'Comprimé', 'Orale', 20),
    ('Paracétamol', '120 mg/5 ml', 'Sirop', 'Orale', 30),
    ('Ibuprofène', '200 mg', 'Comprimé', 'Orale', 40),
    ('Ibuprofène', '400 mg', 'Comprimé', 'Orale', 50),
    ('Amoxicilline', '500 mg', 'Gélule', 'Orale', 60),
    ('Amoxicilline', '1 g', 'Comprimé', 'Orale', 70),
    ('Amoxicilline / acide clavulanique', '500 mg / 62,5 mg', 'Comprimé', 'Orale', 80),
    ('Azithromycine', '250 mg', 'Comprimé', 'Orale', 90),
    ('Ciprofloxacine', '500 mg', 'Comprimé', 'Orale', 100),
    ('Métronidazole', '500 mg', 'Comprimé', 'Orale', 110),
    ('Oméprazole', '20 mg', 'Gélule', 'Orale', 120),
    ('Artéméther / luméfantrine', '20 mg / 120 mg', 'Comprimé', 'Orale', 130),
    ('Cétirizine', '10 mg', 'Comprimé', 'Orale', 140),
    ('Prednisolone', '20 mg', 'Comprimé', 'Orale', 150),
    ('Salbutamol', '100 µg/dose', 'Aérosol', 'Inhalation', 160)
) as v(name, dosage, form, route, sort_order)
where not exists (
  select 1
  from public.medication_catalog m
  where m.clinic_id = c.id
    and lower(m.name) = lower(v.name)
    and coalesce(lower(m.dosage), '') = coalesce(lower(v.dosage), '')
    and coalesce(lower(m.form), '') = coalesce(lower(v.form), '')
);

insert into public.lab_exam_catalog (clinic_id, category, name, sample_type, sort_order)
select c.id, v.category, v.name, v.sample_type, v.sort_order
from public.clinics c
cross join (
  values
    ('Hématologie', 'Numération formule sanguine (NFS)', 'Sang', 10),
    ('Hématologie', 'Vitesse de sédimentation', 'Sang', 20),
    ('Hématologie', 'Groupe sanguin ABO-Rhésus', 'Sang', 30),
    ('Hématologie', 'Taux de prothrombine (TP / INR)', 'Sang', 40),
    ('Biochimie', 'Glycémie à jeun', 'Sang', 50),
    ('Biochimie', 'Créatininémie', 'Sang', 60),
    ('Biochimie', 'Urée', 'Sang', 70),
    ('Biochimie', 'Bilan hépatique', 'Sang', 80),
    ('Biochimie', 'Bilan lipidique', 'Sang', 90),
    ('Biochimie', 'Ionogramme sanguin', 'Sang', 100),
    ('Biochimie', 'Acide urique', 'Sang', 110),
    ('Biochimie', 'CRP', 'Sang', 120),
    ('Sérologie / Immunologie', 'Antigène HBs', 'Sang', 130),
    ('Sérologie / Immunologie', 'Anticorps anti-VHC', 'Sang', 140),
    ('Sérologie / Immunologie', 'Test VIH', 'Sang', 150),
    ('Sérologie / Immunologie', 'TPHA-VDRL', 'Sang', 160),
    ('Sérologie / Immunologie', 'Facteur rhumatoïde', 'Sang', 170),
    ('Microbiologie', 'Examen cytobactériologique des urines (ECBU)', 'Urines', 180),
    ('Microbiologie', 'Coproculture', 'Selles', 190),
    ('Microbiologie', 'Prélèvement vaginal', 'Prélèvement', 200),
    ('Microbiologie', 'Goutte épaisse / TDR paludisme', 'Sang', 210),
    ('Microbiologie', 'Test de grossesse (bêta-hCG)', 'Sang ou urines', 220),
    ('Hormonologie', 'TSH', 'Sang', 230),
    ('Hormonologie', 'T4 libre', 'Sang', 240)
) as v(category, name, sample_type, sort_order)
where not exists (
  select 1
  from public.lab_exam_catalog e
  where e.clinic_id = c.id
    and lower(e.category) = lower(v.category)
    and lower(e.name) = lower(v.name)
);

-- ---------------------------------------------------------------------------
-- Ordonnances : champs complémentaires et lignes enrichies
-- ---------------------------------------------------------------------------
alter table public.prescriptions
  add column if not exists general_instructions text,
  add column if not exists finalized_at timestamptz,
  add column if not exists finalized_by uuid references public.profiles (id) on delete set null,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles (id) on delete set null,
  add column if not exists cancel_reason text;

alter table public.prescription_items
  add column if not exists form text,
  add column if not exists presentation text,
  add column if not exists quantity text,
  add column if not exists route text,
  add column if not exists catalog_medication_id uuid
    references public.medication_catalog (id) on delete set null;

alter table public.prescription_items
  alter column dosage drop not null,
  alter column frequency drop not null,
  alter column duration drop not null;

-- Les écritures directes sont remplacées par des RPC contrôlées.
drop policy if exists "prescriptions_doctor_write" on public.prescriptions;
drop policy if exists "prescription_items_doctor_write" on public.prescription_items;
revoke insert, update, delete on public.prescriptions from authenticated;
revoke insert, update, delete on public.prescription_items from authenticated;
grant select on public.prescriptions to authenticated;
grant select on public.prescription_items to authenticated;

-- ---------------------------------------------------------------------------
-- Demandes d'analyses : statuts, résultats, pièces jointes et historique
-- ---------------------------------------------------------------------------
alter table public.lab_requests drop constraint if exists lab_requests_status_check;

update public.lab_requests
set status = 'validated'
where status = 'completed';

alter table public.lab_requests
  add constraint lab_requests_status_check
  check (status in (
    'draft', 'requested', 'collected', 'in_progress',
    'results_available', 'validated', 'cancelled'
  ));

alter table public.lab_requests
  add column if not exists sample_instructions text,
  add column if not exists results_summary text,
  add column if not exists collected_at timestamptz,
  add column if not exists collected_by uuid references public.profiles (id) on delete set null,
  add column if not exists results_recorded_at timestamptz,
  add column if not exists results_recorded_by uuid references public.profiles (id) on delete set null,
  add column if not exists validated_at timestamptz,
  add column if not exists validated_by uuid references public.profiles (id) on delete set null,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles (id) on delete set null,
  add column if not exists cancel_reason text,
  add column if not exists result_file_path text,
  add column if not exists result_file_name text,
  add column if not exists result_mime_type text,
  add column if not exists result_size_bytes bigint check (result_size_bytes is null or result_size_bytes > 0),
  add column if not exists updated_by uuid references public.profiles (id) on delete set null;

create table if not exists public.lab_request_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  lab_request_id uuid not null references public.lab_requests (id) on delete cascade,
  from_status text,
  to_status text not null check (to_status in (
    'draft', 'requested', 'collected', 'in_progress',
    'results_available', 'validated', 'cancelled'
  )),
  changed_by uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists lab_request_history_request_idx
  on public.lab_request_history (lab_request_id, created_at);
create index if not exists lab_request_history_clinic_idx
  on public.lab_request_history (clinic_id);

alter table public.lab_request_history enable row level security;

drop policy if exists "lab_request_history_select" on public.lab_request_history;
create policy "lab_request_history_select"
  on public.lab_request_history for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('lab_requests.view')
  );

revoke all on public.lab_request_history from public, anon;
grant select on public.lab_request_history to authenticated;

-- Les brouillons et transitions passent par les RPC ci-dessous.
drop policy if exists "lab_requests_insert" on public.lab_requests;
revoke insert, update, delete on public.lab_requests from authenticated;
grant select on public.lab_requests to authenticated;

-- ---------------------------------------------------------------------------
-- Audit automatique des tables sensibles du module
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'prescription_items',
    'lab_requests',
    'lab_request_history',
    'medication_catalog',
    'lab_exam_catalog'
  ]
  loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s;', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change();',
      t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC Ordonnances
-- ---------------------------------------------------------------------------
create or replace function public.save_prescription_draft(
  p_prescription_id uuid,
  p_consultation_id uuid,
  p_items jsonb,
  p_general_instructions text default null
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

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
  end if;

  if v_consultation.status not in ('finalized', 'amended') then
    raise exception 'Finalisez la consultation avant de préparer une ordonnance.' using errcode = 'P0001';
  end if;

  if p_prescription_id is null then
    insert into public.prescriptions (
      clinic_id, consultation_id, patient_id, doctor_id,
      status, general_instructions, issued_at
    )
    values (
      coalesce(v_consultation.clinic_id, v_clinic_id), p_consultation_id,
      v_consultation.patient_id, v_doctor_id,
      'draft', nullif(trim(coalesce(p_general_instructions, '')), ''), now()
    )
    returning * into v_prescription;
  else
    select * into v_prescription
    from public.prescriptions
    where id = p_prescription_id
    for update;

    if not found then
      raise exception 'Ordonnance introuvable.' using errcode = 'P0001';
    end if;

    if v_prescription.doctor_id <> v_doctor_id then
      raise exception 'Vous n''êtes pas l''auteur de cette ordonnance.' using errcode = '42501';
    end if;

    if v_prescription.status <> 'draft' then
      raise exception 'Seule une ordonnance en brouillon peut être modifiée.' using errcode = 'P0001';
    end if;

    if v_prescription.consultation_id <> p_consultation_id then
      raise exception 'L''ordonnance ne correspond pas à cette consultation.' using errcode = 'P0001';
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

revoke all on function public.save_prescription_draft(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.save_prescription_draft(uuid, uuid, jsonb, text) to authenticated;

create or replace function public.issue_prescription(p_prescription_id uuid)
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

  select * into v_prescription
  from public.prescriptions
  where id = p_prescription_id
  for update;

  if not found then
    raise exception 'Ordonnance introuvable.' using errcode = 'P0001';
  end if;

  if v_prescription.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette ordonnance.' using errcode = '42501';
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

revoke all on function public.issue_prescription(uuid) from public, anon;
grant execute on function public.issue_prescription(uuid) to authenticated;

create or replace function public.cancel_prescription(
  p_prescription_id uuid,
  p_reason text
)
returns public.prescriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_prescription public.prescriptions;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('prescriptions.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Indiquez le motif d''annulation.' using errcode = 'P0001';
  end if;

  select * into v_prescription
  from public.prescriptions
  where id = p_prescription_id
  for update;

  if not found then
    raise exception 'Ordonnance introuvable.' using errcode = 'P0001';
  end if;

  if v_prescription.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette ordonnance.' using errcode = '42501';
  end if;

  if v_prescription.status = 'cancelled' then
    raise exception 'Cette ordonnance est déjà annulée.' using errcode = 'P0001';
  end if;

  update public.prescriptions
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancel_reason = left(trim(p_reason), 500),
      updated_at = now()
  where id = p_prescription_id
  returning * into v_prescription;

  return v_prescription;
end;
$$;

revoke all on function public.cancel_prescription(uuid, text) from public, anon;
grant execute on function public.cancel_prescription(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC Demandes d'analyses
-- ---------------------------------------------------------------------------
create or replace function public.save_lab_request_draft(
  p_request_id uuid,
  p_consultation_id uuid,
  p_exams jsonb,
  p_priority text,
  p_clinical_notes text,
  p_sample_instructions text default null
)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_consultation public.medical_consultations;
  v_request public.lab_requests;
  v_exam jsonb;
  v_name text;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('lab_requests.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if v_doctor_id is null then
    raise exception 'Un compte médecin est requis.' using errcode = '42501';
  end if;

  if p_priority is null or p_priority not in ('normal', 'urgent') then
    raise exception 'Priorité invalide.' using errcode = 'P0001';
  end if;

  if p_exams is null or jsonb_typeof(p_exams) <> 'array'
    or jsonb_array_length(p_exams) = 0 or jsonb_array_length(p_exams) > 30
  then
    raise exception 'Ajoutez entre 1 et 30 examens à la demande.' using errcode = 'P0001';
  end if;

  for v_exam in select * from jsonb_array_elements(p_exams)
  loop
    if jsonb_typeof(v_exam) <> 'object' then
      raise exception 'Examen invalide.' using errcode = 'P0001';
    end if;
    v_name := trim(coalesce(v_exam ->> 'name', ''));
    if v_name = '' then
      raise exception 'Chaque ligne doit indiquer un examen.' using errcode = 'P0001';
    end if;
    v_count := v_count + 1;
  end loop;

  select * into v_consultation
  from public.medical_consultations
  where id = p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation introuvable.' using errcode = 'P0001';
  end if;

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
  end if;

  if v_consultation.status not in ('finalized', 'amended') then
    raise exception 'Finalisez la consultation avant de préparer une demande d''analyses.'
      using errcode = 'P0001';
  end if;

  if p_request_id is null then
    insert into public.lab_requests (
      clinic_id, patient_id, doctor_id, consultation_id, status, priority,
      clinical_notes, sample_instructions, exams, created_by, requested_at, updated_by
    )
    values (
      coalesce(v_consultation.clinic_id, v_clinic_id), v_consultation.patient_id,
      v_doctor_id, p_consultation_id, 'draft', p_priority,
      nullif(trim(coalesce(p_clinical_notes, '')), ''),
      nullif(trim(coalesce(p_sample_instructions, '')), ''),
      p_exams, auth.uid(), now(), auth.uid()
    )
    returning * into v_request;
  else
    select * into v_request
    from public.lab_requests
    where id = p_request_id
    for update;

    if not found then
      raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
    end if;

    if v_request.doctor_id <> v_doctor_id then
      raise exception 'Vous n''êtes pas l''auteur de cette demande.' using errcode = '42501';
    end if;

    if v_request.status <> 'draft' then
      raise exception 'Seule une demande en brouillon peut être modifiée.' using errcode = 'P0001';
    end if;

    if v_request.consultation_id is distinct from p_consultation_id then
      raise exception 'La demande ne correspond pas à cette consultation.' using errcode = 'P0001';
    end if;

    update public.lab_requests
    set priority = p_priority,
        clinical_notes = nullif(trim(coalesce(p_clinical_notes, '')), ''),
        sample_instructions = nullif(trim(coalesce(p_sample_instructions, '')), ''),
        exams = p_exams,
        updated_at = now(),
        updated_by = auth.uid()
    where id = p_request_id
    returning * into v_request;
  end if;

  return v_request;
end;
$$;

revoke all on function public.save_lab_request_draft(uuid, uuid, jsonb, text, text, text) from public, anon;
grant execute on function public.save_lab_request_draft(uuid, uuid, jsonb, text, text, text) to authenticated;

create or replace function public.submit_lab_request(p_request_id uuid)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_request public.lab_requests;
  v_exam jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('lab_requests.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  select * into v_request
  from public.lab_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
  end if;

  if v_request.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette demande.' using errcode = '42501';
  end if;

  if v_request.status <> 'draft' then
    raise exception 'Cette demande a déjà été transmise ou annulée.' using errcode = 'P0001';
  end if;

  if v_request.exams is null or jsonb_typeof(v_request.exams) <> 'array'
    or jsonb_array_length(v_request.exams) = 0
  then
    raise exception 'Ajoutez au moins un examen avant de transmettre la demande.'
      using errcode = 'P0001';
  end if;

  for v_exam in select * from jsonb_array_elements(v_request.exams)
  loop
    if coalesce(trim(v_exam ->> 'name'), '') = '' then
      raise exception 'Chaque ligne doit indiquer un examen.' using errcode = 'P0001';
    end if;
  end loop;

  update public.lab_requests
  set status = 'requested',
      requested_at = now(),
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_request_id
  returning * into v_request;

  insert into public.lab_request_history (
    clinic_id, lab_request_id, from_status, to_status, changed_by
  )
  values (v_request.clinic_id, v_request.id, 'draft', 'requested', auth.uid());

  return v_request;
end;
$$;

revoke all on function public.submit_lab_request(uuid) from public, anon;
grant execute on function public.submit_lab_request(uuid) to authenticated;

create or replace function public.update_lab_request_status(
  p_request_id uuid,
  p_status text,
  p_note text default null
)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.lab_requests;
  v_from_status text;
  v_allowed boolean := false;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  select * into v_request
  from public.lab_requests
  where id = p_request_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
  end if;

  if p_status = 'validated' then
    if not public.has_permission('lab_requests.validate') then
      raise exception 'Accès refusé : la validation des résultats est requise.' using errcode = '42501';
    end if;
  else
    if not public.has_permission('lab_requests.process') then
      raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
    end if;
  end if;

  v_allowed :=
    (v_request.status = 'requested' and p_status in ('collected', 'in_progress', 'cancelled'))
    or (v_request.status = 'collected' and p_status in ('in_progress', 'cancelled'))
    or (v_request.status = 'in_progress' and p_status in ('results_available', 'cancelled'))
    or (v_request.status = 'results_available' and p_status = 'validated');

  if not v_allowed then
    raise exception 'Transition de statut non autorisée.' using errcode = 'P0001';
  end if;

  if p_status = 'cancelled' and v_note is null then
    raise exception 'Indiquez le motif d''annulation.' using errcode = 'P0001';
  end if;

  if p_status in ('results_available', 'validated')
    and (v_request.results_summary is null or trim(v_request.results_summary) = '')
    and v_request.result_file_path is null
  then
    raise exception 'Saisissez une synthèse des résultats ou joignez un compte rendu.'
      using errcode = 'P0001';
  end if;

  v_from_status := v_request.status;

  update public.lab_requests
  set status = p_status,
      updated_at = now(),
      updated_by = auth.uid(),
      collected_at = case when p_status = 'collected' then now() else collected_at end,
      collected_by = case when p_status = 'collected' then auth.uid() else collected_by end,
      results_recorded_at = case
        when p_status = 'results_available' then now() else results_recorded_at end,
      results_recorded_by = case
        when p_status = 'results_available' then auth.uid() else results_recorded_by end,
      validated_at = case when p_status = 'validated' then now() else validated_at end,
      validated_by = case when p_status = 'validated' then auth.uid() else validated_by end,
      cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when p_status = 'cancelled' then auth.uid() else cancelled_by end,
      cancel_reason = case when p_status = 'cancelled' then v_note else cancel_reason end
  where id = p_request_id
  returning * into v_request;

  insert into public.lab_request_history (
    clinic_id, lab_request_id, from_status, to_status, changed_by, note
  )
  values (v_request.clinic_id, v_request.id, v_from_status, p_status, auth.uid(), v_note);

  return v_request;
end;
$$;

revoke all on function public.update_lab_request_status(uuid, text, text) from public, anon;
grant execute on function public.update_lab_request_status(uuid, text, text) to authenticated;

create or replace function public.record_lab_results(
  p_request_id uuid,
  p_results_summary text
)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.lab_requests;
  v_status public.lab_requests.status%type;
  v_summary text := nullif(trim(coalesce(p_results_summary, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('lab_requests.process') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  select * into v_request
  from public.lab_requests
  where id = p_request_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
  end if;

  if v_request.status not in ('collected', 'in_progress', 'results_available') then
    raise exception 'La demande doit être prélevée ou en cours d''analyse.' using errcode = 'P0001';
  end if;

  if v_summary is null and v_request.result_file_path is null then
    raise exception 'Saisissez une synthèse des résultats ou joignez un compte rendu.'
      using errcode = 'P0001';
  end if;

  v_status := v_request.status;

  update public.lab_requests
  set results_summary = v_summary,
      status = 'results_available',
      results_recorded_at = coalesce(results_recorded_at, now()),
      results_recorded_by = coalesce(results_recorded_by, auth.uid()),
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_request_id
  returning * into v_request;

  if v_status <> 'results_available' then
    insert into public.lab_request_history (
      clinic_id, lab_request_id, from_status, to_status, changed_by
    )
    values (v_request.clinic_id, v_request.id, v_status, 'results_available', auth.uid());
  end if;

  return v_request;
end;
$$;

revoke all on function public.record_lab_results(uuid, text) from public, anon;
grant execute on function public.record_lab_results(uuid, text) to authenticated;

create or replace function public.set_lab_result_file(
  p_request_id uuid,
  p_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.lab_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('lab_requests.process') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if coalesce(trim(p_path), '') = '' or coalesce(trim(p_file_name), '') = ''
    or p_size_bytes is null or p_size_bytes <= 0
  then
    raise exception 'Pièce jointe invalide.' using errcode = 'P0001';
  end if;

  select * into v_request
  from public.lab_requests
  where id = p_request_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
  end if;

  if v_request.status not in ('collected', 'in_progress', 'results_available') then
    raise exception 'Le compte rendu ne peut être joint qu''après le prélèvement.'
      using errcode = 'P0001';
  end if;

  update public.lab_requests
  set result_file_path = trim(p_path),
      result_file_name = left(trim(p_file_name), 255),
      result_mime_type = left(trim(p_mime_type), 120),
      result_size_bytes = p_size_bytes,
      results_recorded_at = coalesce(results_recorded_at, now()),
      results_recorded_by = coalesce(results_recorded_by, auth.uid()),
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;

revoke all on function public.set_lab_result_file(uuid, text, text, text, bigint) from public, anon;
grant execute on function public.set_lab_result_file(uuid, text, text, text, bigint) to authenticated;
