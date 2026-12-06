-- ===========================================================================
-- 0002 — Fonctions, triggers et helpers de sécurité
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Horodatage automatique
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Création automatique du profil + rôle patient à l'inscription
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email citext;
begin
  v_email := coalesce(new.email::citext, (new.id::text || '@no-email.local')::citext);

  insert into public.profiles (id, first_name, last_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    v_email
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'patient')
  on conflict (user_id, role) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Helpers RLS (security definer : contourne la RLS pour éviter la récursion)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.deleted_at is null
  );
$$;

create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid()
      and ur.role::text = p_role
      and ur.is_active
      and p.is_active
      and p.deleted_at is null
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('admin');
$$;

create or replace function public.is_doctor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('doctor');
$$;

create or replace function public.is_receptionist()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('receptionist');
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('doctor')
      or public.has_role('receptionist')
      or public.has_role('admin');
$$;

create or replace function public.current_patient_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from public.patients p
  where p.profile_id = auth.uid()
    and p.deleted_at is null
  limit 1;
$$;

create or replace function public.current_doctor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select d.id
  from public.doctors d
  where d.profile_id = auth.uid()
    and d.is_active
  limit 1;
$$;

-- Un médecin ne peut accéder qu'aux patients avec lesquels il a une relation
-- (rendez-vous ou consultation).
create or replace function public.can_access_patient(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public.appointments a
      join public.doctors d on d.id = a.doctor_id
      where a.patient_id = p_patient_id
        and d.profile_id = auth.uid()
        and a.deleted_at is null
    )
    or exists (
      select 1
      from public.medical_consultations c
      join public.doctors d on d.id = c.doctor_id
      where c.patient_id = p_patient_id
        and d.profile_id = auth.uid()
    );
$$;

-- ---------------------------------------------------------------------------
-- Attribution des rôles (RPC réservée aux administrateurs)
-- ---------------------------------------------------------------------------
create or replace function public.assign_role(
  p_user_id uuid,
  p_role public.user_role,
  p_is_active boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Un utilisateur ne peut pas modifier ses propres rôles'
      using errcode = 'insufficient_privilege';
  end if;

  insert into public.user_roles (user_id, role, is_active, granted_by)
  values (p_user_id, p_role, p_is_active, auth.uid())
  on conflict (user_id, role) do update
    set is_active = excluded.is_active,
        granted_by = excluded.granted_by;
end;
$$;

-- ---------------------------------------------------------------------------
-- Garde-fou : un utilisateur ne peut pas réactiver son compte ni changer son email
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
  end if;
  return new;
end;
$$;

create trigger profiles_guard_self
  before update on public.profiles
  for each row execute function public.guard_profile_self_update();

-- ---------------------------------------------------------------------------
-- Calculs financiers
-- ---------------------------------------------------------------------------
create or replace function public.set_invoice_total()
returns trigger
language plpgsql
as $$
begin
  new.total_xof := greatest(new.subtotal_xof - new.discount_xof, 0);
  return new;
end;
$$;

create trigger invoices_set_total
  before insert or update on public.invoices
  for each row execute function public.set_invoice_total();

create or replace function public.recalc_invoice_subtotal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice uuid;
begin
  v_invoice := coalesce(new.invoice_id, old.invoice_id);

  update public.invoices i
  set subtotal_xof = coalesce(
        (select sum(ii.line_total_xof) from public.invoice_items ii where ii.invoice_id = v_invoice),
        0
      ),
      updated_at = now()
  where i.id = v_invoice;

  return null;
end;
$$;

create trigger invoice_items_recalc_subtotal
  after insert or update or delete on public.invoice_items
  for each row execute function public.recalc_invoice_subtotal();

create or replace function public.recalc_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice uuid;
  v_paid bigint;
begin
  v_invoice := coalesce(new.invoice_id, old.invoice_id);

  select coalesce(sum(p.amount_xof), 0)
  into v_paid
  from public.payments p
  where p.invoice_id = v_invoice
    and p.status = 'confirmed';

  update public.invoices i
  set amount_paid_xof = v_paid,
      status = case
        when i.status in ('cancelled', 'refunded') then i.status
        when v_paid <= 0 then 'unpaid'::public.invoice_status
        when v_paid >= i.total_xof then 'paid'::public.invoice_status
        else 'partially_paid'::public.invoice_status
      end,
      updated_at = now()
  where i.id = v_invoice;

  return null;
end;
$$;

create trigger payments_recalc_invoice
  after insert or update or delete on public.payments
  for each row execute function public.recalc_invoice_paid();

-- ---------------------------------------------------------------------------
-- Journal d'audit immuable
-- ---------------------------------------------------------------------------
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Les journaux d''audit sont immuables';
end;
$$;

create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_mutation();

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'medical_specialties',
    'doctors',
    'receptionists',
    'clinic_settings',
    'services',
    'doctor_schedules',
    'doctor_leaves',
    'appointments',
    'patient_medical_records',
    'medical_consultations',
    'medical_notes',
    'allergies',
    'prescriptions',
    'invoices',
    'notification_preferences',
    'public_pages',
    'blog_posts'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at();',
      t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------------
revoke all on function public.assign_role(uuid, public.user_role, boolean) from public;
grant execute on function public.assign_role(uuid, public.user_role, boolean) to authenticated;

grant execute on function public.current_user_is_active() to anon, authenticated;
grant execute on function public.has_role(text) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_doctor() to anon, authenticated;
grant execute on function public.is_receptionist() to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.current_patient_id() to anon, authenticated;
grant execute on function public.current_doctor_id() to anon, authenticated;
grant execute on function public.can_access_patient(uuid) to anon, authenticated;
