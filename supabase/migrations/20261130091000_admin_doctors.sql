-- ===========================================================================
-- 0011 — Administration : fiches médecins, disponibilités et congés.
-- ===========================================================================

-- Traçabilité des décisions de congé.
alter table public.doctor_leaves
  add column if not exists decided_by uuid references public.profiles (id) on delete set null,
  add column if not exists decided_at timestamptz,
  add column if not exists decision_note text;

-- ---------------------------------------------------------------------------
-- Création d'une fiche médecin à partir d'un compte existant.
-- Active le rôle doctor et crée la fiche dans la même transaction.
-- ---------------------------------------------------------------------------
create or replace function public.admin_create_doctor(
  p_profile_id uuid,
  p_specialty_id uuid default null,
  p_duration integer default 30,
  p_bio text default null
)
returns public.doctors
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_doctor public.doctors;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration.' using errcode = '42501';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_profile_id and deleted_at is null;

  if not found then
    raise exception 'Utilisateur introuvable.' using errcode = 'P0001';
  end if;

  if not v_profile.is_active then
    raise exception 'Ce compte est désactivé.' using errcode = 'P0001';
  end if;

  if p_duration is null or p_duration < 5 or p_duration > 240 then
    raise exception 'Durée de consultation invalide.' using errcode = 'P0001';
  end if;

  if p_specialty_id is not null and not exists (
    select 1 from public.medical_specialties
    where id = p_specialty_id and is_active
  ) then
    raise exception 'Spécialité invalide.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.doctors where profile_id = p_profile_id) then
    raise exception 'Ce compte possède déjà une fiche médecin.' using errcode = 'P0001';
  end if;

  insert into public.user_roles (user_id, role, is_active, granted_by)
  values (p_profile_id, 'doctor', true, auth.uid())
  on conflict (user_id, role) do update
    set is_active = true,
        granted_by = excluded.granted_by;

  insert into public.doctors (
    profile_id, primary_specialty_id, consultation_duration_minutes, bio, is_active
  )
  values (
    p_profile_id,
    p_specialty_id,
    p_duration,
    nullif(trim(p_bio), ''),
    true
  )
  returning * into v_doctor;

  return v_doctor;
end;
$$;

revoke all on function public.admin_create_doctor(uuid, uuid, integer, text)
  from public, anon;
grant execute on function public.admin_create_doctor(uuid, uuid, integer, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Mise à jour d'une fiche médecin.
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_doctor(
  p_doctor_id uuid,
  p_specialty_id uuid,
  p_duration integer,
  p_bio text,
  p_is_active boolean
)
returns public.doctors
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor public.doctors;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration.' using errcode = '42501';
  end if;

  if p_duration is null or p_duration < 5 or p_duration > 240 then
    raise exception 'Durée de consultation invalide.' using errcode = 'P0001';
  end if;

  if p_specialty_id is not null and not exists (
    select 1 from public.medical_specialties
    where id = p_specialty_id and is_active
  ) then
    raise exception 'Spécialité invalide.' using errcode = 'P0001';
  end if;

  update public.doctors
  set primary_specialty_id = p_specialty_id,
      consultation_duration_minutes = p_duration,
      bio = nullif(trim(p_bio), ''),
      is_active = coalesce(p_is_active, is_active)
  where id = p_doctor_id
  returning * into v_doctor;

  if v_doctor.id is null then
    raise exception 'Médecin introuvable.' using errcode = 'P0001';
  end if;

  return v_doctor;
end;
$$;

revoke all on function public.admin_update_doctor(uuid, uuid, integer, text, boolean)
  from public, anon;
grant execute on function public.admin_update_doctor(uuid, uuid, integer, text, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Décision sur une demande de congé.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_leave_status(
  p_leave_id uuid,
  p_status public.leave_status,
  p_note text default null
)
returns public.doctor_leaves
language plpgsql
security definer
set search_path = public
as $$
declare
  v_leave public.doctor_leaves;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration.' using errcode = '42501';
  end if;

  select * into v_leave
  from public.doctor_leaves
  where id = p_leave_id
  for update;

  if not found then
    raise exception 'Demande de congé introuvable.' using errcode = 'P0001';
  end if;

  update public.doctor_leaves
  set status = p_status,
      decision_note = case
        when p_status = 'pending' then null
        else nullif(trim(p_note), '')
      end,
      decided_by = case when p_status = 'pending' then null else auth.uid() end,
      decided_at = case when p_status = 'pending' then null else now() end
  where id = p_leave_id
  returning * into v_leave;

  return v_leave;
end;
$$;

revoke all on function public.admin_set_leave_status(uuid, public.leave_status, text)
  from public, anon;
grant execute on function public.admin_set_leave_status(uuid, public.leave_status, text)
  to authenticated;
