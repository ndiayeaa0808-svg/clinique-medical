-- ---------------------------------------------------------------------------
-- Accès complet automatique : tout compte rattaché à une clinique reçoit les
-- rôles administrateur ET médecin (union = toutes les permissions) ainsi
-- qu'une fiche médecin active, afin que tous les onglets soient accessibles.
-- ---------------------------------------------------------------------------

create or replace function public.grant_staff_access(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_specialty uuid;
begin
  if p_user_id is null then
    return;
  end if;

  select *
  into v_profile
  from public.profiles
  where id = p_user_id
    and deleted_at is null;

  if not found or v_profile.clinic_id is null then
    return;
  end if;

  insert into public.user_roles (user_id, role, is_active, granted_by, clinic_id)
  values
    (p_user_id, 'admin', true, coalesce(auth.uid(), p_user_id), v_profile.clinic_id),
    (p_user_id, 'doctor', true, coalesce(auth.uid(), p_user_id), v_profile.clinic_id)
  on conflict (user_id, role) do update
    set is_active = true,
        clinic_id = coalesce(public.user_roles.clinic_id, excluded.clinic_id),
        granted_by = coalesce(public.user_roles.granted_by, excluded.granted_by);

  update public.user_roles
  set is_active = false
  where user_id = p_user_id
    and role = 'patient'
    and is_active;

  delete from public.patients
  where profile_id = p_user_id
    and clinic_id is null;

  select ms.id
  into v_specialty
  from public.medical_specialties ms
  where ms.clinic_id = v_profile.clinic_id
    and ms.is_active
  order by ms.sort_order, ms.name
  limit 1;

  insert into public.doctors (
    profile_id, clinic_id, primary_specialty_id, consultation_duration_minutes, is_active
  )
  values (
    p_user_id, v_profile.clinic_id, v_specialty, 30, true
  )
  on conflict (profile_id) do update
    set clinic_id = excluded.clinic_id,
        is_active = true;
end;
$$;

revoke all on function public.grant_staff_access(uuid) from public, anon, authenticated;

create or replace function public.trg_profiles_grant_staff_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.grant_staff_access(new.id);
  return new;
end;
$$;

revoke all on function public.trg_profiles_grant_staff_access() from public, anon, authenticated;

drop trigger if exists profiles_grant_staff_access_insert on public.profiles;
create trigger profiles_grant_staff_access_insert
  after insert on public.profiles
  for each row
  when (new.clinic_id is not null and new.deleted_at is null)
  execute function public.trg_profiles_grant_staff_access();

drop trigger if exists profiles_grant_staff_access_update on public.profiles;
create trigger profiles_grant_staff_access_update
  after update of clinic_id, deleted_at on public.profiles
  for each row
  when (new.clinic_id is not null and new.deleted_at is null)
  execute function public.trg_profiles_grant_staff_access();

-- Backfill : tous les comptes existants rattachés à une clinique.
do $$
declare
  v_profile_id uuid;
begin
  for v_profile_id in
    select id
    from public.profiles
    where clinic_id is not null
      and deleted_at is null
  loop
    perform public.grant_staff_access(v_profile_id);
  end loop;
end;
$$;
