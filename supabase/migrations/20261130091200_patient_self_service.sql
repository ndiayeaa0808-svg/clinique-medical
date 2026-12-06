-- ===========================================================================
-- Espace patient : mise à jour contrôlée de ses coordonnées.
-- Fonction SECURITY DEFINER limitée aux champs non sensibles : le patient ne
-- peut ni changer son numéro de dossier, ni son rattachement, ni son statut.
-- ===========================================================================

create or replace function public.patient_update_profile(
  p_first_name text,
  p_last_name text,
  p_phone text default null,
  p_date_of_birth date default null,
  p_sex public.sex_type default 'unknown',
  p_address text default null,
  p_emergency_contact_name text default null,
  p_emergency_contact_phone text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_patient_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.user_roles
    where user_id = v_uid
      and role = 'patient'
      and is_active = true
  ) then
    raise exception 'not_a_patient' using errcode = 'P0001';
  end if;

  if char_length(btrim(coalesce(p_first_name, ''))) not between 1 and 80
     or char_length(btrim(coalesce(p_last_name, ''))) not between 1 and 80 then
    raise exception 'invalid_names' using errcode = 'P0001';
  end if;

  if p_phone is not null and char_length(btrim(p_phone)) > 30 then
    raise exception 'invalid_phone' using errcode = 'P0001';
  end if;

  if p_address is not null and char_length(btrim(p_address)) > 255 then
    raise exception 'invalid_address' using errcode = 'P0001';
  end if;

  if p_emergency_contact_name is not null
     and char_length(btrim(p_emergency_contact_name)) > 120 then
    raise exception 'invalid_emergency_contact' using errcode = 'P0001';
  end if;

  if p_emergency_contact_phone is not null
     and char_length(btrim(p_emergency_contact_phone)) > 30 then
    raise exception 'invalid_emergency_contact' using errcode = 'P0001';
  end if;

  if p_date_of_birth is not null and p_date_of_birth > current_date then
    raise exception 'invalid_date_of_birth' using errcode = 'P0001';
  end if;

  update public.profiles
     set first_name = btrim(p_first_name),
         last_name = btrim(p_last_name),
         phone = nullif(btrim(coalesce(p_phone, '')), '')
   where id = v_uid;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;

  select p.id
    into v_patient_id
    from public.patients p
   where p.profile_id = v_uid
     and p.deleted_at is null
   limit 1;

  if v_patient_id is not null then
    update public.patients
       set first_name = btrim(p_first_name),
           last_name = btrim(p_last_name),
           phone = nullif(btrim(coalesce(p_phone, '')), ''),
           date_of_birth = p_date_of_birth,
           sex = coalesce(p_sex, 'unknown'::public.sex_type),
           address = nullif(btrim(coalesce(p_address, '')), ''),
           emergency_contact_name = nullif(btrim(coalesce(p_emergency_contact_name, '')), ''),
           emergency_contact_phone = nullif(btrim(coalesce(p_emergency_contact_phone, '')), '')
     where id = v_patient_id;
  end if;
end;
$$;

revoke all on function public.patient_update_profile(
  text, text, text, date, public.sex_type, text, text, text
) from public;

grant execute on function public.patient_update_profile(
  text, text, text, date, public.sex_type, text, text, text
) to authenticated;
