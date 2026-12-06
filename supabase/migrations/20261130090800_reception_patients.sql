-- ===========================================================================
-- 0009 — Réception : dossier patient et réservation au comptoir.
-- ===========================================================================

create or replace function public.staff_book_appointment(
  p_patient_id uuid,
  p_doctor_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_reason text default null,
  p_confirm boolean default true
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_service public.services;
  v_schedule record;
  v_timezone text;
  v_local_date date;
  v_local_time time;
  v_ends_at timestamptz;
  v_appointment public.appointments;
  v_status public.appointment_status;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (public.is_receptionist() or public.is_admin()) then
    raise exception 'Accès réservé à la réception.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active;

  if not found then
    raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.doctors where id = p_doctor_id and is_active) then
    raise exception 'Ce praticien n''est pas disponible.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.doctor_services
    where doctor_id = p_doctor_id and service_id = p_service_id
  ) then
    raise exception 'Cette prestation n''est pas proposée par ce praticien.' using errcode = 'P0001';
  end if;

  select coalesce(timezone, 'Africa/Dakar') into v_timezone
  from public.clinic_settings
  limit 1;
  v_timezone := coalesce(v_timezone, 'Africa/Dakar');

  if p_starts_at <= now() + interval '15 minutes' then
    raise exception 'Ce créneau est trop proche. Choisissez un autre horaire.' using errcode = 'P0001';
  end if;

  v_local_date := (p_starts_at at time zone v_timezone)::date;
  v_local_time := (p_starts_at at time zone v_timezone)::time;

  select * into v_schedule
  from public.doctor_schedules s
  where s.doctor_id = p_doctor_id
    and s.is_active
    and s.day_of_week = extract(dow from (p_starts_at at time zone v_timezone))::smallint
    and s.effective_from <= v_local_date
    and (s.effective_to is null or s.effective_to >= v_local_date)
  order by s.effective_from desc
  limit 1;

  if not found then
    raise exception 'Aucun créneau n''est ouvert pour cette date.' using errcode = 'P0001';
  end if;

  if v_local_time < v_schedule.start_time or v_local_time >= v_schedule.end_time then
    raise exception 'Ce créneau est en dehors des horaires du praticien.' using errcode = 'P0001';
  end if;

  if v_schedule.break_start is not null
    and v_local_time >= v_schedule.break_start
    and v_local_time < v_schedule.break_end
  then
    raise exception 'Ce créneau correspond à une pause.' using errcode = 'P0001';
  end if;

  if mod(
    extract(epoch from (v_local_time - v_schedule.start_time)) / 60,
    v_schedule.slot_minutes
  ) <> 0 then
    raise exception 'Ce créneau n''est pas aligné sur le planning.' using errcode = 'P0001';
  end if;

  v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);

  if v_ends_at > ((v_local_date + v_schedule.end_time) at time zone v_timezone) then
    raise exception 'La consultation dépasserait les horaires du praticien.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.doctor_leaves l
    where l.doctor_id = p_doctor_id
      and l.status = 'approved'
      and v_local_date between l.start_date and l.end_date
  ) then
    raise exception 'Le praticien est absent à cette date.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.blocked_slots b
    where b.doctor_id = p_doctor_id
      and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(p_starts_at, v_ends_at, '[)')
  ) then
    raise exception 'Ce créneau est bloqué.' using errcode = 'P0001';
  end if;

  v_status := case when p_confirm then 'confirmed' else 'pending' end;

  insert into public.appointments (
    patient_id, doctor_id, service_id, starts_at, ends_at, status, reason, created_by
  )
  values (
    p_patient_id, p_doctor_id, p_service_id, p_starts_at, v_ends_at, v_status,
    nullif(trim(p_reason), ''), auth.uid()
  )
  returning * into v_appointment;

  return v_appointment;
exception
  when exclusion_violation then
    raise exception 'Ce créneau vient d''être réservé. Choisissez un autre horaire.' using errcode = 'P0001';
end;
$$;

revoke all on function public.staff_book_appointment(uuid, uuid, uuid, timestamptz, text, boolean)
  from public, anon;
grant execute on function public.staff_book_appointment(uuid, uuid, uuid, timestamptz, text, boolean)
  to authenticated;
