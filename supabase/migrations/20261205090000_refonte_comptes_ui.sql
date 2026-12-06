-- ===========================================================================
-- Refonte 0003 — Gestion des comptes, permissions par utilisateur, activité
-- Migration additive : aucune donnée existante n'est supprimée.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Statut de compte : active | disabled | blocked | suspended
-- RPC SECURITY DEFINER contrôlée par permission + garde-fous.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_account_status(
  p_user_id uuid,
  p_status public.account_status,
  p_blocked_until timestamptz default null,
  p_reason text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_other_active_admins integer;
begin
  if not public.has_permission('users.status.manage') then
    raise exception 'Permission insuffisante pour gérer le statut des comptes.'
      using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas modifier votre propre statut de compte.'
      using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Utilisateur introuvable.' using errcode = 'P0002';
  end if;

  -- Empêche de retirer le dernier administrateur actif.
  if p_status <> 'active' and exists (
    select 1
    from public.user_roles
    where user_id = p_user_id
      and role = 'admin'
      and is_active
  ) then
    select count(*)
    into v_other_active_admins
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.role = 'admin'
      and ur.is_active
      and p.is_active
      and p.status = 'active'
      and p.deleted_at is null
      and ur.user_id <> p_user_id;

    if v_other_active_admins = 0 then
      raise exception 'Impossible de désactiver le dernier administrateur actif.'
        using errcode = 'P0001';
    end if;
  end if;

  update public.profiles
  set status = p_status,
      is_active = (p_status = 'active'),
      blocked_until = case
        when p_status = 'blocked' then p_blocked_until
        else null
      end,
      status_reason = case
        when p_status = 'active' then null
        else nullif(trim(p_reason), '')
      end
  where id = p_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dérogations de permissions par utilisateur (user_permissions)
-- p_allowed null => suppression de la dérogation (retour au défaut du rôle).
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_user_permission(
  p_user_id uuid,
  p_permission_key text,
  p_allowed boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission('users.permissions.manage') then
    raise exception 'Permission insuffisante pour gérer les permissions.'
      using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas modifier vos propres permissions.'
      using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.permissions where permission_key = p_permission_key
  ) then
    raise exception 'Permission inconnue : %', p_permission_key
      using errcode = 'P0002';
  end if;

  if p_allowed is null then
    delete from public.user_permissions
    where user_id = p_user_id
      and permission_key = p_permission_key;
  else
    insert into public.user_permissions (user_id, permission_key, allowed, granted_by)
    values (p_user_id, p_permission_key, p_allowed, auth.uid())
    on conflict (user_id, permission_key) do update
      set allowed = excluded.allowed,
          granted_by = excluded.granted_by,
          updated_at = now();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Suivi d'activité (throttlé) pour la politique d'inactivité
-- ---------------------------------------------------------------------------
create or replace function public.touch_last_seen()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  update public.profiles
  set last_seen_at = now()
  where id = auth.uid()
    and (last_seen_at is null or last_seen_at < now() - interval '2 minutes');
end;
$$;

revoke all on function public.admin_set_account_status(uuid, public.account_status, timestamptz, text) from public, anon;
revoke all on function public.admin_set_user_permission(uuid, text, boolean) from public, anon;
revoke all on function public.touch_last_seen() from public, anon;

grant execute on function public.admin_set_account_status(uuid, public.account_status, timestamptz, text) to authenticated;
grant execute on function public.admin_set_user_permission(uuid, text, boolean) to authenticated;
grant execute on function public.touch_last_seen() to authenticated;

-- ---------------------------------------------------------------------------
-- Durcissement des écritures sur profiles : piloté par permission.
-- La lecture reste couverte par `profiles_select_self_or_staff` (jointures).
-- Suppression physique retirée : l'archivage se fait via le statut.
-- ---------------------------------------------------------------------------
drop policy if exists profiles_admin_all on public.profiles;

drop policy if exists profiles_staff_update on public.profiles;
create policy profiles_staff_update
  on public.profiles for update to authenticated
  using (
    public.has_permission('users.update')
    or public.has_permission('users.status.manage')
  )
  with check (
    public.has_permission('users.update')
    or public.has_permission('users.status.manage')
  );

-- ---------------------------------------------------------------------------
-- Garde-fou : un utilisateur ne peut pas élever son propre statut.
-- Il peut en revanche retirer l'obligation de changer son mot de passe.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_self_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() = old.id and not public.is_admin() then
    new.is_active := old.is_active;
    new.deleted_at := old.deleted_at;
    new.email := old.email;
    new.status := old.status;
    new.blocked_until := old.blocked_until;
    new.status_reason := old.status_reason;
    new.last_login_at := old.last_login_at;

    -- Interdit de s'auto-imposer l'obligation, autorise à la retirer.
    if new.must_change_password and not old.must_change_password then
      new.must_change_password := old.must_change_password;
    end if;
  end if;
  return new;
end;
$$;
