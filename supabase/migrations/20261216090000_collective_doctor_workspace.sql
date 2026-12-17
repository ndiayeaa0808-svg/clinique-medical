-- ===========================================================================
-- Espace médecin collectif et partagé
-- ---------------------------------------------------------------------------
-- Objectifs :
--   1. Tous les médecins actifs d'une même clinique voient les mêmes
--      rendez-vous, patients, consultations, ordonnances et analyses.
--   2. Chaque rendez-vous possède un médecin « responsable » désigné au
--      moment de la prise en charge (bouton « Prendre en charge »).
--   3. La prise en charge est atomique : un seul médecin peut la réussir,
--      les autres reçoivent un message explicite.
--   4. Seul le médecin responsable (ou un utilisateur portant une
--      autorisation spéciale) modifie la consultation et ses prescriptions.
--   5. Le transfert de responsabilité est tracé (ancien, nouveau, date,
--      motif).
-- Migration additive : aucune donnée historique n'est supprimée.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Colonnes de responsabilité sur les rendez-vous
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column if not exists responsible_doctor_id uuid
    references public.doctors (id) on delete set null,
  add column if not exists taken_at timestamptz,
  add column if not exists taken_by uuid references public.profiles (id) on delete set null;

create index if not exists appointments_responsible_doctor_idx
  on public.appointments (responsible_doctor_id, starts_at);

-- ---------------------------------------------------------------------------
-- 2. Historique des prises en charge et transferts de responsabilité
-- ---------------------------------------------------------------------------
create table if not exists public.appointment_responsibility_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  from_doctor_id uuid references public.doctors (id) on delete set null,
  to_doctor_id uuid references public.doctors (id) on delete set null,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists appointment_resp_history_appointment_idx
  on public.appointment_responsibility_history (appointment_id, created_at);
create index if not exists appointment_resp_history_clinic_idx
  on public.appointment_responsibility_history (clinic_id);

alter table public.appointment_responsibility_history enable row level security;

drop policy if exists "appointment_resp_history_select" on public.appointment_responsibility_history;
create policy "appointment_resp_history_select"
  on public.appointment_responsibility_history for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and (public.is_doctor() or public.is_receptionist() or public.is_admin())
  );

drop policy if exists "appointment_resp_history_insert_staff" on public.appointment_responsibility_history;
create policy "appointment_resp_history_insert_staff"
  on public.appointment_responsibility_history for insert to authenticated
  with check (
    clinic_id = public.current_clinic_id()
    and (public.is_doctor() or public.is_admin())
  );

drop policy if exists tenant_isolation on public.appointment_responsibility_history;
create policy tenant_isolation on public.appointment_responsibility_history
  as restrictive for all to authenticated
  using (clinic_id = public.current_clinic_id())
  with check (clinic_id = public.current_clinic_id());

revoke all on public.appointment_responsibility_history from public, anon;
grant select, insert on public.appointment_responsibility_history to authenticated;

-- Dérivation automatique du clinic_id depuis le rendez-vous parent.
insert into public._clinic_scope (child_table, parent_table, fk_column)
values ('appointment_responsibility_history', 'appointments', 'appointment_id')
on conflict (child_table) do update
  set parent_table = excluded.parent_table,
      fk_column = excluded.fk_column;

drop trigger if exists appointment_responsibility_history_enforce_clinic
  on public.appointment_responsibility_history;
create trigger appointment_responsibility_history_enforce_clinic
  before insert or update or delete on public.appointment_responsibility_history
  for each row execute function public.enforce_clinic_id();

drop trigger if exists audit_appointment_responsibility_history
  on public.appointment_responsibility_history;
create trigger audit_appointment_responsibility_history
  after insert or update or delete on public.appointment_responsibility_history
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- 3. Permissions spéciales (accordées par l'administrateur, non par défaut)
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, label, category, description, sort_order)
values
  ('consultations.override', 'Intervenir sur les consultations d''un confrère', 'consultations',
   'Modifier ou finaliser la consultation d''un autre médecin sans transfert.', 45),
  ('prescriptions.override', 'Modifier les ordonnances d''un confrère', 'prescriptions',
   'Créer, émettre ou annuler les ordonnances d''un autre médecin.', 54),
  ('lab_requests.override', 'Modifier les demandes d''analyses d''un confrère', 'medical',
   'Créer ou transmettre les demandes d''analyses d''un autre médecin.', 76),
  ('appointments.transfer', 'Transférer la responsabilité d''un rendez-vous', 'appointments',
   'Transférer un patient pris en charge vers un autre médecin.', 66)
on conflict (permission_key) do update
  set label = excluded.label,
      category = excluded.category,
      description = excluded.description,
      sort_order = excluded.sort_order;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin'::public.user_role, t.key, true
from unnest(array[
  'consultations.override',
  'prescriptions.override',
  'lab_requests.override',
  'appointments.transfer'
]) as t(key)
on conflict (role, permission_key) do update set allowed = true;

-- ---------------------------------------------------------------------------
-- 4. Helpers d'autorisation
-- ---------------------------------------------------------------------------
-- Médecin actif rattaché à la clinique courante.
create or replace function public.is_clinic_doctor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.doctors d
    join public.profiles p on p.id = d.profile_id
    where d.profile_id = auth.uid()
      and d.is_active
      and d.clinic_id = public.current_clinic_id()
      and p.is_active
      and p.deleted_at is null
  );
$$;

revoke all on function public.is_clinic_doctor() from public;
grant execute on function public.is_clinic_doctor() to authenticated;

-- Accès collectif aux patients d'une même clinique pour les médecins actifs.
-- Les patients conservent l'accès à leur propre dossier.
create or replace function public.can_access_patient(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public.patients p
      where p.id = p_patient_id
        and p.profile_id = auth.uid()
        and p.deleted_at is null
    )
    or (
      public.is_clinic_doctor()
      and exists (
        select 1
        from public.patients p
        where p.id = p_patient_id
          and p.clinic_id = public.current_clinic_id()
          and p.deleted_at is null
      )
    )
    or (
      public.is_admin()
      and exists (
        select 1
        from public.patients p
        where p.id = p_patient_id
          and p.clinic_id = public.current_clinic_id()
          and p.deleted_at is null
      )
    );
$$;

revoke all on function public.can_access_patient(uuid) from public;
grant execute on function public.can_access_patient(uuid) to anon, authenticated;

-- Un médecin peut-il intervenir sur une consultation ?
create or replace function public.can_manage_consultation(p_consultation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.medical_consultations c
    where c.id = p_consultation_id
      and c.clinic_id = public.current_clinic_id()
      and (
        c.doctor_id = public.current_doctor_id()
        or public.has_permission('consultations.override')
      )
  );
$$;

revoke all on function public.can_manage_consultation(uuid) from public;
grant execute on function public.can_manage_consultation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Politiques RLS : visibilité collective + écriture par le responsable
-- ---------------------------------------------------------------------------
-- Rendez-vous : tous les médecins de la clinique lisent le même agenda.
drop policy if exists "appointments_select" on public.appointments;
create policy "appointments_select"
  on public.appointments for select to authenticated
  using (
    patient_id = public.current_patient_id()
    or doctor_id = public.current_doctor_id()
    or responsible_doctor_id = public.current_doctor_id()
    or (public.is_doctor() and clinic_id = public.current_clinic_id())
    or public.is_receptionist()
    or public.is_admin()
  );

drop policy if exists "appointments_insert" on public.appointments;
create policy "appointments_insert"
  on public.appointments for insert to authenticated
  with check (
    patient_id = public.current_patient_id()
    or doctor_id = public.current_doctor_id()
    or (public.is_doctor() and clinic_id = public.current_clinic_id())
    or public.is_receptionist()
    or public.is_admin()
  );

drop policy if exists "appointments_update_staff" on public.appointments;
create policy "appointments_update_staff"
  on public.appointments for update to authenticated
  using (
    (public.is_doctor() and clinic_id = public.current_clinic_id())
    or public.is_receptionist()
    or public.is_admin()
  )
  with check (
    (public.is_doctor() and clinic_id = public.current_clinic_id())
    or public.is_receptionist()
    or public.is_admin()
  );

drop policy if exists "appointment_history_select" on public.appointment_status_history;
create policy "appointment_history_select"
  on public.appointment_status_history for select to authenticated
  using (
    exists (
      select 1 from public.appointments a
      where a.id = appointment_status_history.appointment_id
        and (
          a.patient_id = public.current_patient_id()
          or a.doctor_id = public.current_doctor_id()
          or a.responsible_doctor_id = public.current_doctor_id()
          or (public.is_doctor() and a.clinic_id = public.current_clinic_id())
          or public.is_receptionist()
          or public.is_admin()
        )
    )
  );

-- Consultations : lecture collective via can_access_patient, écriture limitée
-- au médecin responsable (ou détenteur de l'autorisation spéciale).
drop policy if exists "consultations_doctor_update_draft" on public.medical_consultations;
create policy "consultations_doctor_update_draft"
  on public.medical_consultations for update to authenticated
  using (
    public.is_doctor()
    and public.can_access_patient(patient_id)
    and (doctor_id = public.current_doctor_id() or public.has_permission('consultations.override'))
    and status in ('draft', 'amended')
  )
  with check (
    public.is_doctor()
    and public.can_access_patient(patient_id)
    and (doctor_id = public.current_doctor_id() or public.has_permission('consultations.override'))
    and status in ('draft', 'amended')
  );

drop policy if exists "consultations_doctor_insert" on public.medical_consultations;
create policy "consultations_doctor_insert"
  on public.medical_consultations for insert to authenticated
  with check (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and public.can_access_patient(patient_id)
  );

drop policy if exists "amendments_doctor_insert" on public.consultation_amendments;
create policy "amendments_doctor_insert"
  on public.consultation_amendments for insert to authenticated
  with check (
    changed_by = auth.uid()
    and exists (
      select 1 from public.medical_consultations c
      where c.id = consultation_amendments.consultation_id
        and (c.doctor_id = public.current_doctor_id()
             or public.has_permission('consultations.override'))
        and public.can_access_patient(c.patient_id)
    )
  );

-- Diagnostics et notes : lecture collective déjà acquise via can_access_patient.
-- Les écritures directes restent réservées aux médecins de la clinique.

-- ---------------------------------------------------------------------------
-- 6. RPC : prise en charge atomique du patient
-- ---------------------------------------------------------------------------
create or replace function public.take_appointment_charge(p_appointment_id uuid)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_appointment public.appointments;
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if v_doctor_id is null or not public.is_clinic_doctor() then
    raise exception 'Un compte médecin actif de la clinique est requis.' using errcode = '42501';
  end if;

  -- Verrouille la ligne : deux prises en charge simultanées sont sérialisées.
  select * into v_appointment
  from public.appointments
  where id = p_appointment_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if v_appointment.clinic_id is distinct from v_clinic_id then
    raise exception 'Ce rendez-vous appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_appointment.status in ('cancelled', 'no_show', 'completed') then
    raise exception 'Ce rendez-vous est clôturé.' using errcode = 'P0001';
  end if;

  if v_appointment.responsible_doctor_id is not null
     and v_appointment.responsible_doctor_id <> v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Ce patient a déjà été pris en charge par un confrère.'
      using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where appointment_id = p_appointment_id
  limit 1
  for update;

  if v_consultation.id is not null
     and v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Ce patient a déjà été pris en charge par un confrère.'
      using errcode = 'P0001';
  end if;

  -- Attribution de la responsabilité (premier arrivé, premier servi).
  if v_appointment.responsible_doctor_id is null then
    update public.appointments
    set responsible_doctor_id = v_doctor_id,
        taken_at = now(),
        taken_by = auth.uid(),
        updated_at = now()
    where id = p_appointment_id
    returning * into v_appointment;

    insert into public.appointment_responsibility_history (
      clinic_id, appointment_id, from_doctor_id, to_doctor_id, changed_by, reason
    )
    values (
      v_appointment.clinic_id, p_appointment_id, null, v_doctor_id, auth.uid(),
      'Prise en charge'
    );
  end if;

  if v_consultation.id is null then
    insert into public.medical_consultations (
      clinic_id, patient_id, doctor_id, appointment_id, consultation_date, status
    )
    values (
      v_appointment.clinic_id, v_appointment.patient_id, v_doctor_id,
      p_appointment_id, now(), 'draft'
    )
    returning * into v_consultation;
  end if;

  if v_appointment.status in ('pending', 'confirmed', 'checked_in') then
    update public.appointments
    set status = 'in_consultation', updated_at = now()
    where id = p_appointment_id
    returning * into v_appointment;
  end if;

  return v_consultation;
end;
$$;

revoke all on function public.take_appointment_charge(uuid) from public, anon;
grant execute on function public.take_appointment_charge(uuid) to authenticated;

-- start_consultation devient un alias de la prise en charge atomique.
create or replace function public.start_consultation(p_appointment_id uuid)
returns public.medical_consultations
language sql
security definer
set search_path = public
as $$
  select public.take_appointment_charge(p_appointment_id);
$$;

revoke all on function public.start_consultation(uuid) from public, anon;
grant execute on function public.start_consultation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. RPC : transfert de responsabilité
-- ---------------------------------------------------------------------------
create or replace function public.transfer_appointment_charge(
  p_appointment_id uuid,
  p_new_doctor_id uuid,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_appointment public.appointments;
  v_from_doctor_id uuid;
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if v_appointment.clinic_id is distinct from v_clinic_id then
    raise exception 'Ce rendez-vous appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_appointment.responsible_doctor_id is null then
    raise exception 'Ce patient n''a pas encore été pris en charge.' using errcode = 'P0001';
  end if;

  if v_appointment.responsible_doctor_id <> v_doctor_id
     and not public.has_permission('appointments.transfer')
  then
    raise exception 'Seul le médecin responsable peut transférer la prise en charge.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.doctors d
    join public.profiles p on p.id = d.profile_id
    where d.id = p_new_doctor_id
      and d.is_active
      and d.clinic_id = v_clinic_id
      and p.is_active
      and p.deleted_at is null
  ) then
    raise exception 'Médecin destinataire introuvable ou inactif.' using errcode = 'P0001';
  end if;

  if p_new_doctor_id = v_appointment.responsible_doctor_id then
    raise exception 'Le patient est déjà suivi par ce médecin.' using errcode = 'P0001';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where appointment_id = p_appointment_id
  limit 1
  for update;

  if v_consultation.id is not null and v_consultation.status = 'finalized' then
    raise exception 'Une consultation finalisée ne peut pas être transférée.'
      using errcode = 'P0001';
  end if;

  v_from_doctor_id := v_appointment.responsible_doctor_id;

  update public.appointments
  set responsible_doctor_id = p_new_doctor_id,
      taken_at = now(),
      taken_by = auth.uid(),
      updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  if v_consultation.id is not null then
    update public.medical_consultations
    set doctor_id = p_new_doctor_id,
        updated_at = now()
    where id = v_consultation.id;
  end if;

  insert into public.appointment_responsibility_history (
    clinic_id, appointment_id, from_doctor_id, to_doctor_id, changed_by, reason
  )
  values (
    v_clinic_id, p_appointment_id, v_from_doctor_id, p_new_doctor_id, auth.uid(),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_appointment;
end;
$$;

revoke all on function public.transfer_appointment_charge(uuid, uuid, text) from public, anon;
grant execute on function public.transfer_appointment_charge(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Statut de rendez-vous par un médecin de la clinique
-- ---------------------------------------------------------------------------
create or replace function public.doctor_set_appointment_status(
  p_appointment_id uuid,
  p_status public.appointment_status,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_appointment public.appointments;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if v_doctor_id is null or not public.is_clinic_doctor() then
    raise exception 'Un compte médecin actif de la clinique est requis.' using errcode = '42501';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if v_appointment.clinic_id is distinct from public.current_clinic_id() then
    raise exception 'Ce rendez-vous appartient à une autre clinique.' using errcode = '42501';
  end if;

  if p_status = v_appointment.status then
    return v_appointment;
  end if;

  if p_status in ('in_consultation', 'completed')
     and v_appointment.responsible_doctor_id is distinct from v_doctor_id
     and not public.has_permission('consultations.override')
  then
    raise exception 'Prenez d''abord le patient en charge pour démarrer ou clôturer la consultation.'
      using errcode = '42501';
  end if;

  v_allowed :=
    (v_appointment.status = 'pending' and p_status in ('confirmed', 'cancelled', 'no_show'))
    or (v_appointment.status = 'confirmed' and p_status in ('checked_in', 'cancelled', 'no_show'))
    or (v_appointment.status = 'checked_in' and p_status in ('in_consultation', 'completed', 'no_show'))
    or (v_appointment.status = 'in_consultation' and p_status in ('completed', 'no_show'));

  if not v_allowed then
    raise exception 'Ce changement de statut n''est pas autorisé.' using errcode = 'P0001';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_reason = case
        when p_status = 'cancelled' then nullif(trim(p_reason), '')
        else cancelled_reason
      end,
      cancelled_by = case
        when p_status = 'cancelled' then auth.uid()
        else cancelled_by
      end,
      updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

revoke all on function public.doctor_set_appointment_status(uuid, public.appointment_status, text)
  from public, anon;
grant execute on function public.doctor_set_appointment_status(uuid, public.appointment_status, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Consultation : brouillon, finalisation, amendement
--    Le responsable (doctor_id de la consultation) ou un détenteur de
--    l'autorisation consultations.override peut intervenir.
-- ---------------------------------------------------------------------------
create or replace function public.save_consultation_draft(
  p_consultation_id uuid,
  p_chief_complaint text,
  p_symptoms text,
  p_observations text,
  p_vital_signs jsonb,
  p_diagnosis_summary text,
  p_treatment_plan text,
  p_recommendations text,
  p_follow_up_date date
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
  uuid, text, text, text, jsonb, text, text, text, date
) from public, anon;
grant execute on function public.save_consultation_draft(
  uuid, text, text, text, jsonb, text, text, text, date
) to authenticated;

create or replace function public.finalize_consultation(p_consultation_id uuid)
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

revoke all on function public.finalize_consultation(uuid) from public, anon;
grant execute on function public.finalize_consultation(uuid) to authenticated;

create or replace function public.amend_consultation(
  p_consultation_id uuid,
  p_reason text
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

revoke all on function public.amend_consultation(uuid, text) from public, anon;
grant execute on function public.amend_consultation(uuid, text) to authenticated;

-- Ancienne RPC create_prescription (conservée pour compatibilité).
create or replace function public.create_prescription(
  p_consultation_id uuid,
  p_items jsonb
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
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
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
    raise exception 'Finalisez la consultation avant d''émettre une ordonnance.' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Ajoutez au moins un médicament à l''ordonnance.' using errcode = 'P0001';
  end if;

  insert into public.prescriptions (
    clinic_id, consultation_id, patient_id, doctor_id, status, issued_at
  )
  values (
    v_consultation.clinic_id, p_consultation_id, v_consultation.patient_id,
    v_consultation.doctor_id, 'issued', now()
  )
  returning * into v_prescription;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if coalesce(trim(v_item ->> 'medication_name'), '') = '' then
      raise exception 'Chaque ligne doit indiquer un médicament.' using errcode = 'P0001';
    end if;

    if coalesce(trim(v_item ->> 'dosage'), '') = ''
      or coalesce(trim(v_item ->> 'frequency'), '') = ''
      or coalesce(trim(v_item ->> 'duration'), '') = ''
    then
      raise exception 'Dosage, fréquence et durée sont requis pour chaque médicament.'
        using errcode = 'P0001';
    end if;

    v_sort := v_sort + 1;

    insert into public.prescription_items (
      prescription_id, medication_name, dosage, frequency, duration, instructions, sort_order
    )
    values (
      v_prescription.id,
      trim(v_item ->> 'medication_name'),
      trim(v_item ->> 'dosage'),
      trim(v_item ->> 'frequency'),
      trim(v_item ->> 'duration'),
      nullif(trim(coalesce(v_item ->> 'instructions', '')), ''),
      v_sort
    );
  end loop;

  return v_prescription;
end;
$$;

revoke all on function public.create_prescription(uuid, jsonb) from public, anon;
grant execute on function public.create_prescription(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Ordonnances : le responsable ou prescriptions.override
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
      status, general_instructions, issued_at
    )
    values (
      coalesce(v_consultation.clinic_id, v_clinic_id), p_consultation_id,
      v_consultation.patient_id, v_consultation.doctor_id,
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

    if v_prescription.doctor_id <> v_doctor_id
       and not public.has_permission('prescriptions.override')
    then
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

  if v_prescription.doctor_id <> v_doctor_id
     and not public.has_permission('prescriptions.override')
  then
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

  if v_prescription.doctor_id <> v_doctor_id
     and not public.has_permission('prescriptions.override')
  then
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
-- 11. Demandes d'analyses : le responsable ou lab_requests.override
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

  if v_consultation.clinic_id is distinct from v_clinic_id then
    raise exception 'Cette consultation appartient à une autre clinique.' using errcode = '42501';
  end if;

  if v_consultation.doctor_id <> v_doctor_id
     and not public.has_permission('lab_requests.override')
  then
    raise exception 'Seul le médecin responsable peut prescrire des analyses pour cette consultation.'
      using errcode = '42501';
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
      v_consultation.doctor_id, p_consultation_id, 'draft', p_priority,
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

    if v_request.doctor_id <> v_doctor_id
       and not public.has_permission('lab_requests.override')
    then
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

  if v_request.doctor_id <> v_doctor_id
     and not public.has_permission('lab_requests.override')
  then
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

-- ---------------------------------------------------------------------------
-- 12. Synchronisation temps réel (publication Supabase Realtime)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appointments'
    ) then
      alter publication supabase_realtime add table public.appointments;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'medical_consultations'
    ) then
      alter publication supabase_realtime add table public.medical_consultations;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appointment_responsibility_history'
    ) then
      alter publication supabase_realtime add table public.appointment_responsibility_history;
    end if;
  end if;
end;
$$;
