-- Permet à l'administration et à la réception (détenteurs de `patients.update`)
-- d'enregistrer une hospitalisation au dossier, en plus des médecins
-- (`medical_records.update`). Le traçage d'audit reste appliqué.

create or replace function public.record_hospitalization(
  p_patient_id uuid,
  p_admitted_at timestamptz,
  p_discharged_at timestamptz,
  p_ward text,
  p_reason text,
  p_notes text,
  p_doctor_id uuid default null
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.hospitalizations;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := nullif(trim(p_reason), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('patients.update')
  ) then
    raise exception 'Acces refuse : enregistrement d''hospitalisation non autorise.'
      using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if v_reason is null then
    raise exception 'Le motif d''hospitalisation est obligatoire.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.patients
    where id = p_patient_id
      and clinic_id = v_clinic
      and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_discharged_at is not null
     and p_admitted_at is not null
     and p_discharged_at < p_admitted_at then
    raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
  end if;

  perform set_config('app.audit_operation', 'hospitalization.create', true);

  insert into public.hospitalizations (
    clinic_id,
    patient_id,
    doctor_id,
    admitted_at,
    discharged_at,
    ward,
    reason,
    notes,
    created_by
  )
  values (
    v_clinic,
    p_patient_id,
    p_doctor_id,
    coalesce(p_admitted_at, now()),
    p_discharged_at,
    nullif(trim(p_ward), ''),
    v_reason,
    nullif(trim(p_notes), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) from public, anon;
grant execute on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) to authenticated;
