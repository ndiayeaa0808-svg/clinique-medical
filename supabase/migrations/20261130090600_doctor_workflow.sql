-- ===========================================================================
-- 0007 — Espace médecin : planification personnelle, statuts RDV,
--        consultations (finalisation / amendement) et ordonnances.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Planification : le médecin gère ses propres horaires, congés et blocages.
-- Les politiques « admin » existantes restent en place (RLS = OR).
-- ---------------------------------------------------------------------------
drop policy if exists "blocked_slots_staff_write" on public.blocked_slots;

create policy "blocked_slots_reception_admin_write"
  on public.blocked_slots for all to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

create policy "blocked_slots_doctor_own"
  on public.blocked_slots for all to authenticated
  using (public.is_doctor() and doctor_id = public.current_doctor_id())
  with check (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and created_by = auth.uid()
  );

create policy "doctor_schedules_doctor_own"
  on public.doctor_schedules for all to authenticated
  using (public.is_doctor() and doctor_id = public.current_doctor_id())
  with check (public.is_doctor() and doctor_id = public.current_doctor_id());

create policy "doctor_leaves_doctor_insert"
  on public.doctor_leaves for insert to authenticated
  with check (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and status = 'pending'
  );

create policy "doctor_leaves_doctor_update"
  on public.doctor_leaves for update to authenticated
  using (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and status = 'pending'
  )
  with check (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and status = 'pending'
  );

create policy "doctor_leaves_doctor_delete"
  on public.doctor_leaves for delete to authenticated
  using (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and status = 'pending'
  );

-- ---------------------------------------------------------------------------
-- Consultations : la modification directe est limitée aux brouillons.
-- La finalisation et l'amendement passent par des RPC contrôlées.
-- ---------------------------------------------------------------------------
drop policy if exists "consultations_doctor_update" on public.medical_consultations;

create policy "consultations_doctor_update_draft"
  on public.medical_consultations for update to authenticated
  using (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and public.can_access_patient(patient_id)
    and status = 'draft'
  )
  with check (
    public.is_doctor()
    and doctor_id = public.current_doctor_id()
    and public.can_access_patient(patient_id)
    and status = 'draft'
  );

-- ---------------------------------------------------------------------------
-- Changement de statut d'un rendez-vous par le médecin (transitions validées)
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

  if v_doctor_id is null then
    raise exception 'Un compte médecin est requis.' using errcode = '42501';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if v_appointment.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas autorisé à modifier ce rendez-vous.' using errcode = '42501';
  end if;

  if p_status = v_appointment.status then
    return v_appointment;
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
-- Démarrage d'une consultation depuis un rendez-vous
-- ---------------------------------------------------------------------------
create or replace function public.start_consultation(p_appointment_id uuid)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_appointment public.appointments;
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if v_doctor_id is null then
    raise exception 'Un compte médecin est requis.' using errcode = '42501';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if v_appointment.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas autorisé à démarrer cette consultation.' using errcode = '42501';
  end if;

  select * into v_consultation
  from public.medical_consultations
  where appointment_id = p_appointment_id
  limit 1;

  if found then
    return v_consultation;
  end if;

  insert into public.medical_consultations (
    patient_id, doctor_id, appointment_id, consultation_date, status
  )
  values (
    v_appointment.patient_id, v_doctor_id, p_appointment_id, now(), 'draft'
  )
  returning * into v_consultation;

  if v_appointment.status in ('pending', 'confirmed', 'checked_in') then
    update public.appointments
    set status = 'in_consultation', updated_at = now()
    where id = p_appointment_id;
  end if;

  return v_consultation;
end;
$$;

revoke all on function public.start_consultation(uuid) from public, anon;
grant execute on function public.start_consultation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Enregistrement d'un brouillon (ou reprise après amendement)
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

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- Finalisation
-- ---------------------------------------------------------------------------
create or replace function public.finalize_consultation(p_consultation_id uuid)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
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

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- Amendement d'une consultation finalisée (snapshot + motif obligatoire)
-- ---------------------------------------------------------------------------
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

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- Émission d'une ordonnance (consultation finalisée uniquement)
-- ---------------------------------------------------------------------------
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

  if v_consultation.doctor_id <> v_doctor_id then
    raise exception 'Vous n''êtes pas l''auteur de cette consultation.' using errcode = '42501';
  end if;

  if v_consultation.status not in ('finalized', 'amended') then
    raise exception 'Finalisez la consultation avant d''émettre une ordonnance.' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Ajoutez au moins un médicament à l''ordonnance.' using errcode = 'P0001';
  end if;

  insert into public.prescriptions (
    consultation_id, patient_id, doctor_id, status, issued_at
  )
  values (
    p_consultation_id, v_consultation.patient_id, v_doctor_id, 'issued', now()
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
