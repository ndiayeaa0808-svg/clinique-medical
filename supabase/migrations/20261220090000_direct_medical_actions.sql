-- Parcours simplifiés : consultation directe, ordonnance et demande d'analyses
-- émises directement depuis le dossier patient ou depuis les menus dédiés.

alter table public.prescriptions
  alter column consultation_id drop not null;

create or replace function public.start_direct_consultation(p_patient_id uuid)
returns public.medical_consultations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid := public.current_doctor_id();
  v_clinic_id uuid := public.current_clinic_id();
  v_patient public.patients;
  v_consultation public.medical_consultations;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if v_doctor_id is null or not public.is_clinic_doctor() then
    raise exception 'Un compte médecin actif de la clinique est requis.' using errcode = '42501';
  end if;

  if not public.has_permission('consultations.create') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  select * into v_patient
  from public.patients
  where id = p_patient_id
    and deleted_at is null;

  if not found then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if v_patient.clinic_id is distinct from v_clinic_id then
    raise exception 'Ce patient appartient à une autre clinique.' using errcode = '42501';
  end if;

  insert into public.medical_consultations (
    clinic_id, patient_id, doctor_id, consultation_date, status
  )
  values (v_clinic_id, p_patient_id, v_doctor_id, now(), 'draft')
  returning * into v_consultation;

  return v_consultation;
end;
$$;

revoke all on function public.start_direct_consultation(uuid) from public, anon;
grant execute on function public.start_direct_consultation(uuid) to authenticated;

create or replace function public.create_direct_prescription(
  p_patient_id uuid,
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
  v_patient public.patients;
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

  select * into v_patient
  from public.patients
  where id = p_patient_id
    and deleted_at is null;

  if not found then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if v_patient.clinic_id is distinct from v_clinic_id then
    raise exception 'Ce patient appartient à une autre clinique.' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30
  then
    raise exception 'Ajoutez entre 1 et 30 médicaments à l''ordonnance.' using errcode = 'P0001';
  end if;

  insert into public.prescriptions (
    clinic_id, consultation_id, patient_id, doctor_id,
    status, general_instructions, issued_at, finalized_at, finalized_by
  )
  values (
    v_clinic_id, null, p_patient_id, v_doctor_id,
    'issued', nullif(trim(coalesce(p_general_instructions, '')), ''),
    now(), now(), auth.uid()
  )
  returning * into v_prescription;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Ligne de prescription invalide.' using errcode = 'P0001';
    end if;

    v_name := trim(coalesce(v_item ->> 'medication_name', ''));
    if v_name = '' then
      raise exception 'Chaque ligne doit indiquer un médicament.' using errcode = 'P0001';
    end if;

    if coalesce(trim(v_item ->> 'dosage'), '') = ''
      or coalesce(trim(v_item ->> 'frequency'), '') = ''
      or coalesce(trim(v_item ->> 'duration'), '') = ''
    then
      raise exception 'Dosage, fréquence et durée sont requis pour chaque médicament.'
        using errcode = 'P0001';
    end if;

    v_catalog_id := null;
    if coalesce(v_item ->> 'catalog_medication_id', '') ~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      select m.id into v_catalog_id
      from public.medication_catalog m
      where m.id = (v_item ->> 'catalog_medication_id')::uuid
        and m.clinic_id = v_clinic_id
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
      left(trim(v_item ->> 'dosage'), 200),
      nullif(left(trim(coalesce(v_item ->> 'form', '')), 100), ''),
      nullif(left(trim(coalesce(v_item ->> 'route', '')), 100), ''),
      left(trim(v_item ->> 'frequency'), 200),
      left(trim(v_item ->> 'duration'), 200),
      nullif(left(trim(coalesce(v_item ->> 'quantity', '')), 100), ''),
      nullif(left(trim(coalesce(v_item ->> 'instructions', '')), 500), ''),
      v_sort
    );
  end loop;

  return v_prescription;
end;
$$;

revoke all on function public.create_direct_prescription(uuid, jsonb, text) from public, anon;
grant execute on function public.create_direct_prescription(uuid, jsonb, text) to authenticated;

create or replace function public.create_direct_lab_request(
  p_patient_id uuid,
  p_exams jsonb,
  p_priority text default 'normal',
  p_clinical_notes text default null,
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
  v_patient public.patients;
  v_request public.lab_requests;
  v_exam jsonb;
  v_exam_name text;
  v_exams jsonb := '[]'::jsonb;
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

  select * into v_patient
  from public.patients
  where id = p_patient_id
    and deleted_at is null;

  if not found then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if v_patient.clinic_id is distinct from v_clinic_id then
    raise exception 'Ce patient appartient à une autre clinique.' using errcode = '42501';
  end if;

  if p_exams is null or jsonb_typeof(p_exams) <> 'array'
    or jsonb_array_length(p_exams) = 0 or jsonb_array_length(p_exams) > 30
  then
    raise exception 'Ajoutez entre 1 et 30 examens à la demande.' using errcode = 'P0001';
  end if;

  for v_exam in select * from jsonb_array_elements(p_exams)
  loop
    if jsonb_typeof(v_exam) <> 'object' then
      raise exception 'Ligne d''examen invalide.' using errcode = 'P0001';
    end if;

    v_exam_name := trim(coalesce(v_exam ->> 'name', ''));
    if v_exam_name = '' then
      raise exception 'Chaque ligne doit indiquer un examen.' using errcode = 'P0001';
    end if;

    v_exams := v_exams || jsonb_build_array(
      jsonb_build_object(
        'name', left(v_exam_name, 200),
        'notes', nullif(left(trim(coalesce(v_exam ->> 'notes', '')), 300), '')
      )
    );
  end loop;

  insert into public.lab_requests (
    clinic_id, patient_id, doctor_id, consultation_id, status, priority,
    clinical_notes, sample_instructions, exams, requested_at, created_by, updated_by
  )
  values (
    v_clinic_id, p_patient_id, v_doctor_id, null, 'requested', p_priority,
    nullif(trim(coalesce(p_clinical_notes, '')), ''),
    nullif(trim(coalesce(p_sample_instructions, '')), ''),
    v_exams, now(), auth.uid(), auth.uid()
  )
  returning * into v_request;

  insert into public.lab_request_history (
    clinic_id, lab_request_id, from_status, to_status, changed_by
  )
  values (v_request.clinic_id, v_request.id, null, 'requested', auth.uid());

  return v_request;
end;
$$;

revoke all on function public.create_direct_lab_request(uuid, jsonb, text, text, text)
  from public, anon;
grant execute on function public.create_direct_lab_request(uuid, jsonb, text, text, text)
  to authenticated;
