-- ===========================================================================
-- 0006 — Prise de rendez-vous patient (RPC sécurisées)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Dossier patient automatique
-- ---------------------------------------------------------------------------
create or replace function public.ensure_patient_profile()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient_id uuid;
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'patient' and is_active
  ) then
    raise exception 'Un compte patient est requis.' using errcode = '42501';
  end if;

  select id into v_patient_id
  from public.patients
  where profile_id = auth.uid() and deleted_at is null
  limit 1;

  if v_patient_id is not null then
    return v_patient_id;
  end if;

  select * into v_profile from public.profiles where id = auth.uid();

  insert into public.patients (profile_id, first_name, last_name, phone, email)
  values (
    auth.uid(),
    coalesce(nullif(v_profile.first_name, ''), 'Patient'),
    coalesce(v_profile.last_name, ''),
    v_profile.phone,
    v_profile.email
  )
  returning id into v_patient_id;

  return v_patient_id;
end;
$$;

revoke all on function public.ensure_patient_profile() from public, anon;
grant execute on function public.ensure_patient_profile() to authenticated;

-- Crée le dossier patient dès l'attribution du rôle (inscription ou admin).
create or replace function public.sync_patient_on_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'patient' and new.is_active then
    insert into public.patients (profile_id, first_name, last_name, phone, email)
    select p.id, coalesce(nullif(p.first_name, ''), 'Patient'), coalesce(p.last_name, ''), p.phone, p.email
    from public.profiles p
    where p.id = new.user_id
    on conflict (profile_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists user_roles_sync_patient on public.user_roles;
create trigger user_roles_sync_patient
after insert or update of role, is_active on public.user_roles
for each row execute function public.sync_patient_on_role();

-- ---------------------------------------------------------------------------
-- Historique automatique des statuts
-- ---------------------------------------------------------------------------
create or replace function public.log_appointment_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.appointment_status_history (appointment_id, from_status, to_status, changed_by, reason)
    values (new.id, null, new.status, auth.uid(), 'Création du rendez-vous');
  elsif new.status is distinct from old.status then
    insert into public.appointment_status_history (appointment_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_log_status on public.appointments;
create trigger appointments_log_status
after insert or update of status on public.appointments
for each row execute function public.log_appointment_status();

-- ---------------------------------------------------------------------------
-- Créneaux disponibles (calcul serveur, sans exposer la planification)
-- ---------------------------------------------------------------------------
create or replace function public.get_available_slots(
  p_doctor_id uuid,
  p_service_id uuid,
  p_date date
)
returns setof timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_duration integer;
  v_timezone text;
  v_schedule record;
  v_slot timestamptz;
  v_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  select duration_minutes into v_duration
  from public.services
  where id = p_service_id and is_active;

  if v_duration is null then
    return;
  end if;

  if not exists (
    select 1 from public.doctor_services
    where doctor_id = p_doctor_id and service_id = p_service_id
  ) then
    return;
  end if;

  select coalesce(timezone, 'Africa/Dakar') into v_timezone
  from public.clinic_settings
  limit 1;
  v_timezone := coalesce(v_timezone, 'Africa/Dakar');

  for v_schedule in
    select *
    from public.doctor_schedules s
    where s.doctor_id = p_doctor_id
      and s.is_active
      and s.day_of_week = extract(dow from p_date)::smallint
      and s.effective_from <= p_date
      and (s.effective_to is null or s.effective_to >= p_date)
    order by s.effective_from desc
  loop
    v_slot := (p_date + v_schedule.start_time) at time zone v_timezone;

    while v_slot + make_interval(mins => v_duration)
      <= ((p_date + v_schedule.end_time) at time zone v_timezone)
    loop
      v_end := v_slot + make_interval(mins => v_duration);

      if v_slot > now() + interval '15 minutes'
        and not (
          v_schedule.break_start is not null
          and (v_slot at time zone v_timezone)::time < v_schedule.break_end
          and (v_end at time zone v_timezone)::time > v_schedule.break_start
        )
        and not exists (
          select 1 from public.appointments a
          where a.doctor_id = p_doctor_id
            and a.deleted_at is null
            and a.status not in ('cancelled', 'no_show')
            and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_slot, v_end, '[)')
        )
        and not exists (
          select 1 from public.blocked_slots b
          where b.doctor_id = p_doctor_id
            and tstzrange(b.start_at, b.end_at, '[)') && tstzrange(v_slot, v_end, '[)')
        )
        and not exists (
          select 1 from public.doctor_leaves l
          where l.doctor_id = p_doctor_id
            and l.status = 'approved'
            and p_date between l.start_date and l.end_date
        )
      then
        return next v_slot;
      end if;

      v_slot := v_slot + make_interval(mins => v_schedule.slot_minutes);
    end loop;
  end loop;
end;
$$;

revoke all on function public.get_available_slots(uuid, uuid, date) from public, anon;
grant execute on function public.get_available_slots(uuid, uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Réservation (patient authentifié)
-- ---------------------------------------------------------------------------
create or replace function public.book_appointment(
  p_doctor_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient_id uuid;
  v_service public.services;
  v_schedule record;
  v_timezone text;
  v_local_date date;
  v_local_time time;
  v_ends_at timestamptz;
  v_appointment public.appointments;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  v_patient_id := public.ensure_patient_profile();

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

  insert into public.appointments (
    patient_id, doctor_id, service_id, starts_at, ends_at, status, reason, created_by
  )
  values (
    v_patient_id, p_doctor_id, p_service_id, p_starts_at, v_ends_at, 'pending',
    nullif(trim(p_reason), ''), auth.uid()
  )
  returning * into v_appointment;

  return v_appointment;
exception
  when exclusion_violation then
    raise exception 'Ce créneau vient d''être réservé. Choisissez un autre horaire.' using errcode = 'P0001';
end;
$$;

revoke all on function public.book_appointment(uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Annulation par le patient
-- ---------------------------------------------------------------------------
create or replace function public.cancel_my_appointment(
  p_appointment_id uuid,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment public.appointments;
  v_patient_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  v_patient_id := public.current_patient_id();

  if v_patient_id is null or v_appointment.patient_id <> v_patient_id then
    if not (public.is_receptionist() or public.is_admin()) then
      raise exception 'Vous n''êtes pas autorisé à annuler ce rendez-vous.' using errcode = '42501';
    end if;
  elsif v_appointment.starts_at <= now() + interval '2 hours' then
    raise exception 'L''annulation en ligne n''est plus possible moins de 2 heures avant le rendez-vous. Contactez l''accueil.' using errcode = 'P0001';
  end if;

  if v_appointment.status not in ('pending', 'confirmed') then
    raise exception 'Ce rendez-vous ne peut plus être annulé.' using errcode = 'P0001';
  end if;

  update public.appointments
  set status = 'cancelled',
      cancelled_reason = nullif(trim(p_reason), ''),
      cancelled_by = auth.uid(),
      updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

revoke all on function public.cancel_my_appointment(uuid, text) from public, anon;
grant execute on function public.cancel_my_appointment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS : la création directe est réservée au personnel ; les patients passent
-- obligatoirement par public.book_appointment (validation serveur complète).
-- ---------------------------------------------------------------------------
drop policy if exists "appointments_insert" on public.appointments;

drop policy if exists "appointments_insert_staff" on public.appointments;
create policy "appointments_insert_staff"
  on public.appointments for insert to authenticated
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Associations praticien / prestations
-- ---------------------------------------------------------------------------
create or replace function public.sync_doctor_services()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.primary_specialty_id is not null then
    insert into public.doctor_services (doctor_id, service_id)
    select new.id, s.id
    from public.services s
    where s.specialty_id = new.primary_specialty_id and s.is_active
    on conflict (doctor_id, service_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists doctors_sync_services on public.doctors;
create trigger doctors_sync_services
after insert or update of primary_specialty_id on public.doctors
for each row execute function public.sync_doctor_services();

insert into public.doctor_services (doctor_id, service_id)
select d.id, s.id
from public.doctors d
join public.services s on s.specialty_id = d.primary_specialty_id
on conflict (doctor_id, service_id) do nothing;
