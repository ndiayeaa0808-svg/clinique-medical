-- ---------------------------------------------------------------------------
-- Code PIN de sécurité de la clinique
-- ---------------------------------------------------------------------------
-- Les annulations et suppressions sensibles exigent un code PIN défini par
-- l'administrateur. Le PIN est stocké haché (bcrypt) et peut être réinitialisé
-- depuis les paramètres par un compte disposant de `settings.update`.

alter table public.clinic_settings
  add column if not exists pin_hash text,
  add column if not exists pin_updated_at timestamptz;

create or replace function public.set_clinic_pin(
  p_pin text,
  p_current_pin text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clinic uuid := public.current_clinic_id();
  v_hash text;
begin
  if not public.has_permission('settings.update') then
    raise exception 'Permission insuffisante pour modifier le code PIN.' using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattaché à aucune clinique.' using errcode = 'P0001';
  end if;

  if p_pin is null or p_pin !~ '^\d{4,6}$' then
    raise exception 'Le code PIN doit contenir de 4 à 6 chiffres.' using errcode = '22023';
  end if;

  select pin_hash into v_hash
  from public.clinic_settings
  where clinic_id = v_clinic;

  if v_hash is not null then
    if p_current_pin is null or crypt(p_current_pin, v_hash) <> v_hash then
      raise exception 'Code PIN actuel incorrect.' using errcode = 'P0001';
    end if;
  end if;

  update public.clinic_settings
  set pin_hash = crypt(p_pin, gen_salt('bf')),
      pin_updated_at = now(),
      updated_at = now()
  where clinic_id = v_clinic;

  if not found then
    raise exception 'Paramètres de la clinique introuvables.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.reset_clinic_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clinic uuid := public.current_clinic_id();
begin
  if not public.has_permission('settings.update') then
    raise exception 'Permission insuffisante pour réinitialiser le code PIN.'
      using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattaché à aucune clinique.' using errcode = 'P0001';
  end if;

  if p_pin is null or p_pin !~ '^\d{4,6}$' then
    raise exception 'Le code PIN doit contenir de 4 à 6 chiffres.' using errcode = '22023';
  end if;

  update public.clinic_settings
  set pin_hash = crypt(p_pin, gen_salt('bf')),
      pin_updated_at = now(),
      updated_at = now()
  where clinic_id = v_clinic;

  if not found then
    raise exception 'Paramètres de la clinique introuvables.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.verify_clinic_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  if p_pin is null or p_pin !~ '^\d{4,6}$' then
    return false;
  end if;

  select pin_hash into v_hash
  from public.clinic_settings
  where clinic_id = public.current_clinic_id();

  if v_hash is null then
    return false;
  end if;

  return crypt(p_pin, v_hash) = v_hash;
end;
$$;

revoke all on function public.set_clinic_pin(text, text) from public, anon;
revoke all on function public.reset_clinic_pin(text) from public, anon;
revoke all on function public.verify_clinic_pin(text) from public, anon;
grant execute on function public.set_clinic_pin(text, text) to authenticated;
grant execute on function public.reset_clinic_pin(text) to authenticated;
grant execute on function public.verify_clinic_pin(text) to authenticated;
