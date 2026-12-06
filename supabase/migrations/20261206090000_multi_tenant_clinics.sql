-- ===========================================================================
-- 0018 — Multi-cliniques : isolation des données par clinique
-- Migration additive : les données existantes sont rattachées à une
-- « Clinique principale » créée automatiquement.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Table des cliniques
-- ---------------------------------------------------------------------------
create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  legal_name text,
  city text not null default 'Dakar',
  country text not null default 'Sénégal',
  timezone text not null default 'Africa/Dakar',
  currency text not null default 'XOF',
  phone text,
  email citext,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Ajout de clinic_id sur les tables métier
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'user_roles', 'user_permissions', 'patients',
    'medical_specialties', 'doctors', 'receptionists', 'clinic_settings',
    'clinic_hours', 'services', 'doctor_services', 'doctor_schedules',
    'doctor_leaves', 'blocked_slots', 'appointments',
    'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages',
    'queue_tickets', 'queue_ticket_counters', 'cash_receipts', 'expenses'
  ];
begin
  foreach t in array tables loop
    execute format(
      'alter table public.%I add column if not exists clinic_id uuid references public.clinics (id)',
      t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clinique principale + rattachement des paramètres existants
-- ---------------------------------------------------------------------------
do $$
declare
  v_clinic_id uuid;
begin
  select id into v_clinic_id from public.clinics order by created_at asc limit 1;

  if v_clinic_id is null then
    insert into public.clinics (name, slug)
    values ('Clinique principale', 'clinique-principale')
    returning id into v_clinic_id;
  end if;

  update public.clinic_settings
  set clinic_id = v_clinic_id
  where clinic_id is null;
end;
$$;

-- Helper : clinique de l'utilisateur connecté (défini avant les politiques).
create or replace function public.current_clinic_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select clinic_id from public.profiles where id = auth.uid();
$$;

revoke all on function public.current_clinic_id() from public;
grant execute on function public.current_clinic_id() to anon, authenticated, service_role;

alter table public.clinics enable row level security;

drop policy if exists clinics_select_member on public.clinics;
create policy clinics_select_member
  on public.clinics for select to authenticated
  using (id = public.current_clinic_id());

drop policy if exists clinics_update_admin on public.clinics;
create policy clinics_update_admin
  on public.clinics for update to authenticated
  using (id = public.current_clinic_id() and public.is_admin())
  with check (id = public.current_clinic_id() and public.is_admin());

-- Rattachement des données existantes à la clinique principale.
do $$
declare
  t text;
  v_clinic_id uuid;
  tables text[] := array[
    'profiles', 'user_roles', 'user_permissions', 'patients',
    'medical_specialties', 'doctors', 'receptionists', 'clinic_settings',
    'clinic_hours', 'services', 'doctor_services', 'doctor_schedules',
    'doctor_leaves', 'blocked_slots', 'appointments',
    'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages',
    'queue_tickets', 'queue_ticket_counters', 'cash_receipts', 'expenses'
  ];
begin
  select id into v_clinic_id from public.clinics order by created_at asc limit 1;

  foreach t in array tables loop
    if t = 'audit_logs' then
      execute 'alter table public.audit_logs disable trigger audit_logs_immutable';
      execute format('update public.%I set clinic_id = $1 where clinic_id is null', t)
        using v_clinic_id;
      execute 'alter table public.audit_logs enable trigger audit_logs_immutable';
    else
      execute format('update public.%I set clinic_id = $1 where clinic_id is null', t)
        using v_clinic_id;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Contraintes d'unicité désormais portées par la clinique
-- ---------------------------------------------------------------------------
alter table public.clinic_hours
  drop constraint if exists clinic_hours_day_of_week_key;
alter table public.clinic_hours
  add constraint clinic_hours_clinic_day_key unique (clinic_id, day_of_week);

alter table public.medical_specialties
  drop constraint if exists medical_specialties_slug_key;
alter table public.medical_specialties
  add constraint medical_specialties_clinic_slug_key unique (clinic_id, slug);

alter table public.services
  drop constraint if exists services_slug_key;
alter table public.services
  add constraint services_clinic_slug_key unique (clinic_id, slug);

alter table public.blog_posts
  drop constraint if exists blog_posts_slug_key;
alter table public.blog_posts
  add constraint blog_posts_clinic_slug_key unique (clinic_id, slug);

alter table public.public_pages
  drop constraint if exists public_pages_slug_key;
alter table public.public_pages
  add constraint public_pages_clinic_slug_key unique (clinic_id, slug);

alter table public.queue_tickets
  drop constraint if exists queue_tickets_ticket_date_ticket_number_key;
alter table public.queue_tickets
  add constraint queue_tickets_clinic_date_number_key
  unique (clinic_id, ticket_date, ticket_number);

alter table public.queue_ticket_counters
  alter column clinic_id set not null;
alter table public.queue_ticket_counters
  drop constraint if exists queue_ticket_counters_pkey;
alter table public.queue_ticket_counters
  add constraint queue_ticket_counters_pkey primary key (clinic_id, ticket_date);

-- ---------------------------------------------------------------------------
-- Index de performance pour la RLS
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'user_roles', 'user_permissions', 'patients',
    'medical_specialties', 'doctors', 'receptionists', 'clinic_settings',
    'clinic_hours', 'services', 'doctor_services', 'doctor_schedules',
    'doctor_leaves', 'blocked_slots', 'appointments',
    'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages',
    'queue_tickets', 'queue_ticket_counters', 'cash_receipts', 'expenses'
  ];
begin
  foreach t in array tables loop
    execute format('create index if not exists %I on public.%I (clinic_id)', t || '_clinic_idx', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dérivation automatique du clinic_id (insert) + verrouillage (update/delete)
-- ---------------------------------------------------------------------------
create table if not exists public._clinic_scope (
  child_table text primary key,
  parent_table text not null,
  fk_column text not null
);

alter table public._clinic_scope enable row level security;
revoke all on public._clinic_scope from public, anon, authenticated;

insert into public._clinic_scope (child_table, parent_table, fk_column) values
  ('user_roles', 'profiles', 'user_id'),
  ('user_permissions', 'profiles', 'user_id'),
  ('doctors', 'profiles', 'profile_id'),
  ('receptionists', 'profiles', 'profile_id'),
  ('patients', 'profiles', 'profile_id'),
  ('services', 'medical_specialties', 'specialty_id'),
  ('doctor_services', 'doctors', 'doctor_id'),
  ('doctor_schedules', 'doctors', 'doctor_id'),
  ('doctor_leaves', 'doctors', 'doctor_id'),
  ('blocked_slots', 'doctors', 'doctor_id'),
  ('appointments', 'doctors', 'doctor_id'),
  ('appointment_status_history', 'appointments', 'appointment_id'),
  ('medical_consultations', 'patients', 'patient_id'),
  ('consultation_amendments', 'medical_consultations', 'consultation_id'),
  ('medical_notes', 'patients', 'patient_id'),
  ('diagnoses', 'medical_consultations', 'consultation_id'),
  ('allergies', 'patients', 'patient_id'),
  ('patient_medical_records', 'patients', 'patient_id'),
  ('prescriptions', 'medical_consultations', 'consultation_id'),
  ('prescription_items', 'prescriptions', 'prescription_id'),
  ('medical_documents', 'patients', 'patient_id'),
  ('invoices', 'patients', 'patient_id'),
  ('invoice_items', 'invoices', 'invoice_id'),
  ('payments', 'invoices', 'invoice_id'),
  ('payment_transactions', 'payments', 'payment_id'),
  ('refunds', 'payments', 'payment_id'),
  ('cash_receipts', 'invoices', 'invoice_id'),
  ('consent_records', 'patients', 'patient_id'),
  ('notifications', 'profiles', 'user_id'),
  ('notification_preferences', 'profiles', 'user_id'),
  ('blog_posts', 'profiles', 'author_id'),
  ('public_pages', 'profiles', 'updated_by'),
  ('audit_logs', 'profiles', 'actor_id'),
  ('queue_tickets', 'patients', 'patient_id')
on conflict (child_table) do update
  set parent_table = excluded.parent_table,
      fk_column = excluded.fk_column;

create or replace function public.enforce_clinic_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent text;
  v_fk text;
  v_fk_value uuid;
  v_clinic uuid;
  v_current uuid;
  v_existing uuid;
begin
  v_current := public.current_clinic_id();

  if tg_op = 'DELETE' then
    if auth.uid() is not null
       and v_current is not null
       and old.clinic_id is not null
       and old.clinic_id <> v_current then
      raise exception 'Accès interdit : donnée d''une autre clinique.' using errcode = '42501';
    end if;
    return old;
  end if;

  v_existing := nullif(to_jsonb(new) ->> 'clinic_id', '')::uuid;

  if tg_op = 'UPDATE' and old.clinic_id is not null then
    if auth.uid() is not null
       and v_current is not null
       and old.clinic_id <> v_current then
      raise exception 'Accès interdit : donnée d''une autre clinique.' using errcode = '42501';
    end if;
    new.clinic_id := old.clinic_id;
    return new;
  end if;

  if v_existing is not null then
    v_clinic := v_existing;
  else
    select parent_table, fk_column into v_parent, v_fk
    from public._clinic_scope
    where child_table = tg_table_name;

    if v_parent is not null then
      v_fk_value := nullif(to_jsonb(new) ->> v_fk, '')::uuid;
      if v_fk_value is not null then
        execute format('select clinic_id from public.%I where id = $1', v_parent)
          into v_clinic using v_fk_value;
      end if;
    end if;

    if v_clinic is null then
      v_clinic := v_current;
    end if;
  end if;

  if auth.uid() is not null
     and v_current is not null
     and v_clinic is not null
     and v_clinic <> v_current then
    raise exception 'Accès interdit : donnée d''une autre clinique.' using errcode = '42501';
  end if;

  new.clinic_id := v_clinic;
  return new;
end;
$$;

revoke all on function public.enforce_clinic_id() from public;

do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'user_roles', 'user_permissions', 'patients',
    'medical_specialties', 'doctors', 'receptionists', 'clinic_settings',
    'clinic_hours', 'services', 'doctor_services', 'doctor_schedules',
    'doctor_leaves', 'blocked_slots', 'appointments',
    'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages',
    'queue_tickets', 'queue_ticket_counters', 'cash_receipts', 'expenses'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists %I_enforce_clinic on public.%I', t, t);
    execute format(
      'create trigger %I_enforce_clinic before insert or update or delete on public.%I
         for each row execute function public.enforce_clinic_id()',
      t, t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Politiques restrictives d'isolation (cumulées aux politiques existantes)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'user_roles', 'user_permissions', 'patients',
    'medical_specialties', 'doctors', 'receptionists', 'clinic_settings',
    'clinic_hours', 'services', 'doctor_services', 'doctor_schedules',
    'doctor_leaves', 'blocked_slots', 'appointments',
    'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages',
    'queue_tickets', 'queue_ticket_counters', 'cash_receipts', 'expenses'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format(
      'create policy tenant_isolation on public.%I as restrictive for all to authenticated
         using (clinic_id = public.current_clinic_id())
         with check (clinic_id = public.current_clinic_id())',
      t
    );
  end loop;
end;
$$;

-- Le profil et les rôles restent lisibles par leur propriétaire, même avant
-- rattachement à une clinique (inscription en cours).
drop policy if exists tenant_isolation on public.profiles;
create policy tenant_isolation on public.profiles as restrictive for all to authenticated
  using (id = auth.uid() or clinic_id = public.current_clinic_id())
  with check (id = auth.uid() or clinic_id = public.current_clinic_id());

drop policy if exists tenant_isolation on public.user_roles;
create policy tenant_isolation on public.user_roles as restrictive for all to authenticated
  using (user_id = auth.uid() or clinic_id = public.current_clinic_id())
  with check (user_id = auth.uid() or clinic_id = public.current_clinic_id());

drop policy if exists tenant_isolation on public.notifications;
create policy tenant_isolation on public.notifications as restrictive for all to authenticated
  using (user_id = auth.uid() or clinic_id = public.current_clinic_id())
  with check (user_id = auth.uid() or clinic_id = public.current_clinic_id());

drop policy if exists tenant_isolation on public.notification_preferences;
create policy tenant_isolation on public.notification_preferences as restrictive for all to authenticated
  using (user_id = auth.uid() or clinic_id = public.current_clinic_id())
  with check (user_id = auth.uid() or clinic_id = public.current_clinic_id());

-- ---------------------------------------------------------------------------
-- Inscription d'une clinique (appelée par le service_role après création du
-- compte auth). Crée la clinique, ses paramètres, ses horaires et promeut
-- l'utilisateur administrateur de sa propre clinique.
-- ---------------------------------------------------------------------------
create or replace function public.provision_clinic(
  p_user_id uuid,
  p_clinic_name text,
  p_slug text default null,
  p_first_name text default null,
  p_last_name text default null,
  p_phone text default null,
  p_city text default 'Dakar',
  p_country text default 'Sénégal',
  p_timezone text default 'Africa/Dakar'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic_id uuid;
  v_slug text;
  v_base text;
  v_i integer := 1;
  v_profile public.profiles;
  v_day integer;
begin
  if p_clinic_name is null or length(trim(p_clinic_name)) < 2 then
    raise exception 'Le nom de la clinique est requis.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'P0002';
  end if;

  if v_profile.clinic_id is not null then
    raise exception 'Ce compte est déjà rattaché à une clinique.' using errcode = 'P0001';
  end if;

  v_base := lower(regexp_replace(
    coalesce(nullif(trim(p_slug), ''), p_clinic_name),
    '[^a-zA-Z0-9]+', '-', 'g'
  ));
  v_base := trim(both '-' from v_base);
  if v_base = '' then
    v_base := 'clinique';
  end if;
  v_slug := v_base;
  while exists (select 1 from public.clinics where slug = v_slug) loop
    v_i := v_i + 1;
    v_slug := v_base || '-' || v_i;
  end loop;

  insert into public.clinics (name, slug, city, country, timezone, phone, email)
  values (
    trim(p_clinic_name),
    v_slug,
    coalesce(nullif(trim(p_city), ''), 'Dakar'),
    coalesce(nullif(trim(p_country), ''), 'Sénégal'),
    coalesce(nullif(trim(p_timezone), ''), 'Africa/Dakar'),
    nullif(trim(p_phone), ''),
    v_profile.email
  )
  returning id into v_clinic_id;

  insert into public.clinic_settings (
    clinic_id, name, city, country, timezone, currency, phone, email
  )
  values (
    v_clinic_id,
    trim(p_clinic_name),
    coalesce(nullif(trim(p_city), ''), 'Dakar'),
    coalesce(nullif(trim(p_country), ''), 'Sénégal'),
    coalesce(nullif(trim(p_timezone), ''), 'Africa/Dakar'),
    'XOF',
    nullif(trim(p_phone), ''),
    v_profile.email
  );

  for v_day in 0..6 loop
    insert into public.clinic_hours (clinic_id, day_of_week, open_time, close_time, is_closed)
    values (
      v_clinic_id,
      v_day,
      '08:00'::time,
      case when v_day = 6 then '13:00'::time else '17:00'::time end,
      v_day = 0
    );
  end loop;

  update public.profiles
  set clinic_id = v_clinic_id,
      first_name = coalesce(nullif(trim(p_first_name), ''), first_name),
      last_name = coalesce(nullif(trim(p_last_name), ''), last_name),
      phone = coalesce(nullif(trim(p_phone), ''), phone),
      status = 'active',
      is_active = true,
      must_change_password = false,
      updated_at = now()
  where id = p_user_id;

  delete from public.patients
  where profile_id = p_user_id and clinic_id is null;

  update public.user_roles
  set is_active = false
  where user_id = p_user_id and role = 'patient';

  insert into public.user_roles (user_id, role, is_active, granted_by)
  values (p_user_id, 'admin', true, p_user_id)
  on conflict (user_id, role) do update
    set is_active = true,
        granted_by = excluded.granted_by;

  insert into public.notification_preferences (user_id, clinic_id)
  values (p_user_id, v_clinic_id)
  on conflict (user_id) do update
    set clinic_id = excluded.clinic_id;

  return v_clinic_id;
end;
$$;

revoke all on function public.provision_clinic(uuid, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.provision_clinic(uuid, text, text, text, text, text, text, text, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- Attribution de rôle : limitée à la clinique de l'administrateur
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
declare
  v_clinic uuid;
begin
  if not public.has_role('admin') then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Un utilisateur ne peut pas modifier ses propres rôles'
      using errcode = 'insufficient_privilege';
  end if;

  v_clinic := public.current_clinic_id();

  if v_clinic is null or not exists (
    select 1 from public.profiles
    where id = p_user_id and clinic_id = v_clinic
  ) then
    raise exception 'Utilisateur introuvable dans votre clinique.'
      using errcode = 'P0002';
  end if;

  insert into public.user_roles (user_id, role, is_active, granted_by)
  values (p_user_id, p_role, p_is_active, auth.uid())
  on conflict (user_id, role) do update
    set is_active = excluded.is_active,
        granted_by = excluded.granted_by;
end;
$$;

-- ---------------------------------------------------------------------------
-- Statut de compte : comptage des administrateurs limité à la clinique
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
  v_clinic uuid;
begin
  if not public.has_permission('users.status.manage') then
    raise exception 'Permission insuffisante pour gérer le statut des comptes.'
      using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas modifier votre propre statut de compte.'
      using errcode = 'P0001';
  end if;

  v_clinic := public.current_clinic_id();

  if v_clinic is null or not exists (
    select 1 from public.profiles
    where id = p_user_id and clinic_id = v_clinic
  ) then
    raise exception 'Utilisateur introuvable dans votre clinique.' using errcode = 'P0002';
  end if;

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
      and p.clinic_id = v_clinic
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
-- Dérogations de permissions : limitées à la clinique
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
declare
  v_clinic uuid;
begin
  if not public.has_permission('users.permissions.manage') then
    raise exception 'Permission insuffisante pour gérer les permissions.'
      using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas modifier vos propres permissions.'
      using errcode = 'P0001';
  end if;

  v_clinic := public.current_clinic_id();

  if v_clinic is null or not exists (
    select 1 from public.profiles
    where id = p_user_id and clinic_id = v_clinic
  ) then
    raise exception 'Utilisateur introuvable dans votre clinique.' using errcode = 'P0002';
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
-- Numérotation et tickets d'accueil par clinique
-- ---------------------------------------------------------------------------
drop function if exists public.next_queue_ticket_number(date);

create or replace function public.next_queue_ticket_number(p_date date, p_clinic_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_number integer;
begin
  insert into public.queue_ticket_counters (clinic_id, ticket_date, last_number)
  values (p_clinic_id, p_date, 1)
  on conflict (clinic_id, ticket_date) do update
    set last_number = public.queue_ticket_counters.last_number + 1
  returning last_number into v_number;

  return 'A-' || lpad(v_number::text, 3, '0');
end;
$$;

revoke all on function public.next_queue_ticket_number(date, uuid) from public, anon;

create or replace function public.issue_queue_ticket(
  p_patient_id uuid,
  p_doctor_id uuid default null,
  p_service_id uuid default null,
  p_appointment_id uuid default null,
  p_visit_type public.visit_type default 'walk_in',
  p_notes text default null
)
returns public.queue_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.queue_tickets;
  v_date date := (now() at time zone 'Africa/Dakar')::date;
  v_clinic uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('queue.ticket.create') then
    raise exception 'Accès refusé : génération de ticket non autorisée.' using errcode = '42501';
  end if;

  v_clinic := public.current_clinic_id();

  if v_clinic is null or not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null and clinic_id = v_clinic
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_doctor_id is not null and not exists (
    select 1 from public.doctors
    where id = p_doctor_id and is_active and clinic_id = v_clinic
  ) then
    raise exception 'Praticien introuvable ou inactif.' using errcode = 'P0001';
  end if;

  if p_appointment_id is not null then
    update public.appointments
    set status = 'checked_in', updated_at = now()
    where id = p_appointment_id
      and status = 'confirmed'
      and deleted_at is null;
  end if;

  update public.patients
  set first_visit_at = coalesce(first_visit_at, now()),
      last_visit_at = now(),
      updated_at = now()
  where id = p_patient_id;

  insert into public.queue_tickets (
    clinic_id, ticket_number, ticket_date, patient_id, doctor_id, service_id,
    appointment_id, visit_type, status, issued_by, notes
  )
  values (
    v_clinic, public.next_queue_ticket_number(v_date, v_clinic), v_date,
    p_patient_id, p_doctor_id, p_service_id, p_appointment_id, p_visit_type,
    'waiting', auth.uid(), nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.issue_queue_ticket(uuid, uuid, uuid, uuid, public.visit_type, text)
  from public, anon;
grant execute on function public.issue_queue_ticket(uuid, uuid, uuid, uuid, public.visit_type, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Créneaux et réservation : fuseau horaire de la clinique du praticien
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

  select coalesce(cs.timezone, 'Africa/Dakar') into v_timezone
  from public.doctors d
  left join public.clinic_settings cs on cs.clinic_id = d.clinic_id
  where d.id = p_doctor_id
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
  v_clinic uuid;
  v_patient_clinic uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  select clinic_id into v_clinic
  from public.doctors
  where id = p_doctor_id and is_active;

  if v_clinic is null then
    raise exception 'Ce praticien n''est pas disponible.' using errcode = 'P0001';
  end if;

  v_patient_id := public.ensure_patient_profile();

  select clinic_id into v_patient_clinic from public.patients where id = v_patient_id;

  if v_patient_clinic is null then
    update public.patients set clinic_id = v_clinic where id = v_patient_id;
  elsif v_patient_clinic <> v_clinic then
    raise exception 'Ce compte patient est rattaché à une autre clinique.'
      using errcode = 'P0001';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active and clinic_id = v_clinic;

  if not found then
    raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.doctor_services
    where doctor_id = p_doctor_id and service_id = p_service_id
  ) then
    raise exception 'Cette prestation n''est pas proposée par ce praticien.' using errcode = 'P0001';
  end if;

  select coalesce(cs.timezone, 'Africa/Dakar') into v_timezone
  from public.clinic_settings cs
  where cs.clinic_id = v_clinic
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
    clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, reason, created_by
  )
  values (
    v_clinic, v_patient_id, p_doctor_id, p_service_id, p_starts_at, v_ends_at, 'pending',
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
-- Facturation : cohérence de clinique patient / prestation
-- ---------------------------------------------------------------------------
create or replace function public.staff_create_invoice(
  p_patient_id uuid,
  p_service_id uuid,
  p_quantity integer default 1,
  p_discount_xof bigint default 0,
  p_due_days integer default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_service public.services;
  v_invoice public.invoices;
  v_unit bigint;
  v_max_discount bigint;
  v_clinic uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.create') then
    raise exception 'Accès refusé : création de facture non autorisée.' using errcode = '42501';
  end if;

  v_clinic := public.current_clinic_id();

  if v_clinic is null or not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null and clinic_id = v_clinic
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 50 then
    raise exception 'Quantité invalide.' using errcode = 'P0001';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active and clinic_id = v_clinic;

  if not found then
    raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
  end if;

  v_unit := v_service.price_xof;
  v_max_discount := v_unit * p_quantity;

  if p_discount_xof is null or p_discount_xof < 0 or p_discount_xof > v_max_discount then
    raise exception 'Remise invalide.' using errcode = 'P0001';
  end if;

  insert into public.invoices (
    clinic_id, patient_id, status, discount_xof, due_at, created_by
  )
  values (
    v_clinic,
    p_patient_id,
    'unpaid',
    p_discount_xof,
    now() + make_interval(days => greatest(coalesce(p_due_days, 0), 0)),
    auth.uid()
  )
  returning * into v_invoice;

  insert into public.invoice_items (
    clinic_id, invoice_id, service_id, description, quantity, unit_price_xof
  )
  values (
    v_clinic, v_invoice.id, p_service_id, v_service.name, p_quantity, v_unit
  );

  select * into v_invoice from public.invoices where id = v_invoice.id;

  return v_invoice;
end;
$$;

revoke all on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  from public, anon;
grant execute on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Vue publique des praticiens : filtrée par la clinique du lecteur
-- (les visiteurs anonymes voient toutes les cliniques actives)
-- ---------------------------------------------------------------------------
drop view if exists public.v_public_doctors;

create view public.v_public_doctors as
select
  d.id,
  p.first_name,
  p.last_name,
  p.avatar_url,
  d.bio,
  d.consultation_duration_minutes,
  s.name as specialty_name,
  s.slug as specialty_slug,
  d.clinic_id
from public.doctors d
join public.profiles p on p.id = d.profile_id
left join public.medical_specialties s on s.id = d.primary_specialty_id
where d.is_active
  and p.is_active
  and p.deleted_at is null
  and (
    public.current_clinic_id() is null
    or d.clinic_id = public.current_clinic_id()
  );

revoke all on public.v_public_doctors from public;
grant select on public.v_public_doctors to anon, authenticated;
