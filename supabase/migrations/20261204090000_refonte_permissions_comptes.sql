-- ===========================================================================
-- Refonte 0001 — Permissions granulaires & gestion des comptes
-- Migration additive : aucune donnée existante n'est supprimée.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Statut de compte
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'account_status') then
    create type public.account_status as enum ('active', 'disabled', 'blocked', 'suspended');
  end if;
end;
$$;

alter table public.profiles
  add column if not exists status public.account_status not null default 'active',
  add column if not exists blocked_until timestamptz,
  add column if not exists status_reason text,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists last_login_at timestamptz,
  add column if not exists last_seen_at timestamptz;

create index if not exists profiles_status_idx on public.profiles (status);

-- ---------------------------------------------------------------------------
-- Catalogue des permissions
-- ---------------------------------------------------------------------------
create table if not exists public.permissions (
  permission_key text primary key,
  label text not null,
  category text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.permissions (permission_key, label, category, description, sort_order)
values
  ('dashboard.view', 'Accéder au tableau de bord', 'dashboard', 'Consulter les indicateurs généraux.', 10),

  ('patients.view', 'Consulter les patients', 'patients', 'Rechercher et consulter les fiches administratives.', 20),
  ('patients.create', 'Enregistrer un patient', 'patients', 'Créer une nouvelle fiche patient.', 21),
  ('patients.update', 'Modifier un patient', 'patients', 'Mettre à jour les informations administratives.', 22),
  ('patients.delete', 'Supprimer un patient', 'patients', 'Suppression logique (archivage) d''une fiche.', 23),
  ('patients.export', 'Exporter les patients', 'patients', 'Exporter la liste des patients.', 24),

  ('medical_records.view', 'Consulter les dossiers médicaux', 'medical', 'Accéder aux données de santé.', 30),
  ('medical_records.update', 'Modifier les dossiers médicaux', 'medical', 'Mettre à jour antécédents, allergies, traitements.', 31),
  ('medical_records.export', 'Exporter les dossiers médicaux', 'medical', 'Exporter des données de santé.', 32),

  ('consultations.view', 'Consulter les consultations', 'consultations', 'Lire les consultations et observations.', 40),
  ('consultations.create', 'Créer une consultation', 'consultations', 'Démarrer une nouvelle consultation.', 41),
  ('consultations.update', 'Modifier une consultation', 'consultations', 'Modifier un brouillon de consultation.', 42),
  ('consultations.finalize', 'Finaliser une consultation', 'consultations', 'Valider définitivement une consultation.', 43),
  ('consultations.export', 'Exporter les consultations', 'consultations', 'Exporter le contenu des consultations.', 44),

  ('prescriptions.view', 'Consulter les ordonnances', 'prescriptions', 'Lire les ordonnances émises.', 50),
  ('prescriptions.create', 'Créer une ordonnance', 'prescriptions', 'Rédiger et valider une ordonnance.', 51),
  ('prescriptions.print', 'Imprimer une ordonnance', 'prescriptions', 'Imprimer ou générer le PDF d''une ordonnance.', 52),
  ('prescriptions.export', 'Exporter les ordonnances', 'prescriptions', 'Exporter les ordonnances.', 53),

  ('appointments.view', 'Consulter les rendez-vous', 'appointments', 'Voir le planning et les rendez-vous.', 60),
  ('appointments.create', 'Créer un rendez-vous', 'appointments', 'Planifier un nouveau rendez-vous.', 61),
  ('appointments.update', 'Modifier un rendez-vous', 'appointments', 'Reporter ou modifier un rendez-vous.', 62),
  ('appointments.delete', 'Annuler un rendez-vous', 'appointments', 'Annuler ou supprimer un rendez-vous.', 63),
  ('appointments.checkin', 'Signaler l''arrivée', 'appointments', 'Marquer un patient comme arrivé.', 64),
  ('appointments.export', 'Exporter les rendez-vous', 'appointments', 'Exporter le planning.', 65),

  ('queue.view', 'Consulter la file d''attente', 'queue', 'Voir les tickets d''accueil.', 70),
  ('queue.manage', 'Gérer la file d''attente', 'queue', 'Appeler, démarrer, terminer ou annuler un passage.', 71),
  ('queue.ticket.create', 'Générer un ticket d''accueil', 'queue', 'Émettre un numéro de passage.', 72),

  ('invoices.view', 'Consulter les factures', 'billing', 'Lire les factures et soldes.', 80),
  ('invoices.create', 'Créer une facture', 'billing', 'Établir une facture ou un ticket.', 81),
  ('invoices.update', 'Modifier une facture', 'billing', 'Ajuster une facture non réglée.', 82),
  ('invoices.cancel', 'Annuler une facture', 'billing', 'Annuler une facture de façon tracée.', 83),

  ('payments.view', 'Consulter les paiements', 'billing', 'Lire l''historique des encaissements.', 90),
  ('payments.create', 'Enregistrer un paiement', 'billing', 'Encaisser un paiement total ou partiel.', 91),
  ('payments.refund', 'Rembourser un paiement', 'billing', 'Enregistrer un remboursement.', 92),

  ('receipts.print', 'Imprimer un ticket de caisse', 'billing', 'Imprimer ou générer le PDF d''un ticket.', 100),
  ('receipts.export', 'Exporter les tickets', 'billing', 'Exporter l''historique des tickets.', 101),
  ('receipts.cancel', 'Annuler un ticket', 'billing', 'Annuler un ticket de caisse de façon tracée.', 102),

  ('revenue.view', 'Consulter les recettes', 'finance', 'Voir les recettes et encaissements.', 110),
  ('expenses.view', 'Consulter les dépenses', 'finance', 'Voir les dépenses enregistrées.', 111),
  ('expenses.manage', 'Gérer les dépenses', 'finance', 'Enregistrer et modifier les dépenses.', 112),

  ('statistics.view', 'Consulter les statistiques', 'statistics', 'Accéder aux rapports et graphiques.', 120),
  ('statistics.export', 'Exporter les statistiques', 'statistics', 'Exporter les rapports.', 121),

  ('archives.view', 'Consulter les archives', 'archives', 'Rechercher dans l''historique global.', 130),
  ('archives.export', 'Exporter les archives', 'archives', 'Télécharger des documents archivés.', 131),

  ('users.view', 'Consulter le personnel', 'users', 'Voir les comptes du personnel.', 140),
  ('users.create', 'Créer un utilisateur', 'users', 'Créer un compte et un mot de passe provisoire.', 141),
  ('users.update', 'Modifier un utilisateur', 'users', 'Modifier les informations d''un compte.', 142),
  ('users.delete', 'Supprimer un utilisateur', 'users', 'Désactiver ou supprimer un compte.', 143),
  ('users.permissions.manage', 'Gérer les permissions', 'users', 'Attribuer les droits d''accès.', 144),
  ('users.status.manage', 'Gérer le statut des comptes', 'users', 'Activer, bloquer, suspendre ou débloquer.', 145),
  ('users.audit.view', 'Consulter l''historique des actions', 'users', 'Voir le journal d''audit.', 146),

  ('settings.view', 'Consulter les paramètres', 'settings', 'Voir les paramètres de l''établissement.', 150),
  ('settings.update', 'Modifier les paramètres', 'settings', 'Modifier l''identité et la configuration.', 151),

  ('catalog.view', 'Consulter le catalogue', 'catalog', 'Voir services, spécialités et tarifs.', 160),
  ('catalog.manage', 'Gérer le catalogue', 'catalog', 'Créer et modifier services, spécialités et tarifs.', 161)
on conflict (permission_key) do update
  set label = excluded.label,
      category = excluded.category,
      description = excluded.description,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- Droits par défaut des rôles
-- ---------------------------------------------------------------------------
create table if not exists public.role_permissions (
  role public.user_role not null,
  permission_key text not null references public.permissions (permission_key) on delete cascade,
  allowed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (role, permission_key)
);

create table if not exists public.user_permissions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission_key text not null references public.permissions (permission_key) on delete cascade,
  allowed boolean not null,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);

create index if not exists user_permissions_user_idx on public.user_permissions (user_id);

insert into public.role_permissions (role, permission_key, allowed)
select 'doctor'::public.user_role, t.key, true
from unnest(array[
  'dashboard.view',
  'patients.view', 'patients.update',
  'medical_records.view', 'medical_records.update',
  'consultations.view', 'consultations.create', 'consultations.update',
  'consultations.finalize', 'consultations.export',
  'prescriptions.view', 'prescriptions.create', 'prescriptions.print', 'prescriptions.export',
  'appointments.view', 'appointments.update',
  'queue.view',
  'archives.view', 'archives.export',
  'catalog.view'
]) as t(key)
on conflict (role, permission_key) do nothing;

insert into public.role_permissions (role, permission_key, allowed)
select 'receptionist'::public.user_role, t.key, true
from unnest(array[
  'dashboard.view',
  'patients.view', 'patients.create', 'patients.update', 'patients.export',
  'appointments.view', 'appointments.create', 'appointments.update',
  'appointments.delete', 'appointments.checkin', 'appointments.export',
  'queue.view', 'queue.manage', 'queue.ticket.create',
  'invoices.view', 'invoices.create', 'invoices.update', 'invoices.cancel',
  'payments.view', 'payments.create',
  'receipts.print', 'receipts.export',
  'revenue.view',
  'statistics.view',
  'archives.view', 'archives.export',
  'catalog.view'
]) as t(key)
on conflict (role, permission_key) do nothing;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin'::public.user_role, t.key, true
from unnest(array[
  'dashboard.view',
  'patients.view', 'patients.create', 'patients.update', 'patients.delete', 'patients.export',
  'appointments.view', 'appointments.create', 'appointments.update',
  'appointments.delete', 'appointments.checkin', 'appointments.export',
  'queue.view', 'queue.manage', 'queue.ticket.create',
  'invoices.view', 'invoices.create', 'invoices.update', 'invoices.cancel',
  'payments.view', 'payments.create', 'payments.refund',
  'receipts.print', 'receipts.export', 'receipts.cancel',
  'revenue.view', 'expenses.view', 'expenses.manage',
  'statistics.view', 'statistics.export',
  'archives.view', 'archives.export',
  'users.view', 'users.create', 'users.update', 'users.delete',
  'users.permissions.manage', 'users.status.manage', 'users.audit.view',
  'settings.view', 'settings.update',
  'catalog.view', 'catalog.manage'
]) as t(key)
on conflict (role, permission_key) do nothing;

-- ---------------------------------------------------------------------------
-- Helpers de sécurité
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
      and p.status = 'active'
      and (p.blocked_until is null or p.blocked_until <= now())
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
      and p.status = 'active'
      and (p.blocked_until is null or p.blocked_until <= now())
  );
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_is_active()
    and coalesce(
      (
        select up.allowed
        from public.user_permissions up
        where up.user_id = auth.uid()
          and up.permission_key = p_permission
      ),
      exists (
        select 1
        from public.user_roles ur
        join public.role_permissions rp on rp.role = ur.role
        where ur.user_id = auth.uid()
          and ur.is_active
          and rp.permission_key = p_permission
          and rp.allowed
      )
    );
$$;

create or replace function public.current_permissions()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(p.permission_key order by p.permission_key), '{}'::text[])
  from public.permissions p
  where public.has_permission(p.permission_key);
$$;

create or replace function public.touch_last_login()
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
  set last_login_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function public.has_permission(text) from public, anon;
grant execute on function public.has_permission(text) to authenticated;

revoke all on function public.current_permissions() from public, anon;
grant execute on function public.current_permissions() to authenticated;

revoke all on function public.touch_last_login() from public, anon;
grant execute on function public.touch_last_login() to authenticated;

-- Un utilisateur ne peut pas modifier lui-même son statut de compte.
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
    new.must_change_password := old.must_change_password;
    new.last_login_at := old.last_login_at;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_permissions enable row level security;

drop policy if exists permissions_select_authenticated on public.permissions;
create policy permissions_select_authenticated
  on public.permissions for select to authenticated
  using (true);

drop policy if exists role_permissions_select_authenticated on public.role_permissions;
create policy role_permissions_select_authenticated
  on public.role_permissions for select to authenticated
  using (true);

drop policy if exists role_permissions_admin_write on public.role_permissions;
create policy role_permissions_admin_write
  on public.role_permissions for all to authenticated
  using (public.has_permission('users.permissions.manage'))
  with check (public.has_permission('users.permissions.manage'));

drop policy if exists user_permissions_select_self_or_admin on public.user_permissions;
create policy user_permissions_select_self_or_admin
  on public.user_permissions for select to authenticated
  using (user_id = auth.uid() or public.has_permission('users.permissions.manage'));

drop policy if exists user_permissions_admin_write on public.user_permissions;
create policy user_permissions_admin_write
  on public.user_permissions for all to authenticated
  using (public.has_permission('users.permissions.manage'))
  with check (public.has_permission('users.permissions.manage'));

grant select on public.permissions to authenticated;
grant select on public.role_permissions to authenticated;
grant select, insert, update, delete on public.user_permissions to authenticated;

-- ---------------------------------------------------------------------------
-- Audit des changements de permissions
-- ---------------------------------------------------------------------------
drop trigger if exists audit_role_permissions on public.role_permissions;
create trigger audit_role_permissions
  after insert or update or delete on public.role_permissions
  for each row execute function public.audit_row_change();

drop trigger if exists audit_user_permissions on public.user_permissions;
create trigger audit_user_permissions
  after insert or update or delete on public.user_permissions
  for each row execute function public.audit_row_change();
