-- ===========================================================================
-- Refonte 0002 — Accueil (tickets de passage), caisse (tickets de caisse),
-- patients occasionnels/permanents et dépenses.
-- Migration additive : aucune donnée existante n'est supprimée.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.patient_type as enum ('permanent', 'occasional');
create type public.visit_type as enum ('with_appointment', 'walk_in');
create type public.queue_ticket_status as enum (
  'waiting', 'called', 'in_consultation', 'completed', 'cancelled', 'no_show'
);
create type public.receipt_status as enum ('issued', 'cancelled');

-- ---------------------------------------------------------------------------
-- Patients : type, visites, archivage
-- ---------------------------------------------------------------------------
alter table public.patients
  add column if not exists patient_type public.patient_type not null default 'permanent',
  add column if not exists first_visit_at timestamptz,
  add column if not exists last_visit_at timestamptz,
  add column if not exists additional_info text,
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz;

create index if not exists patients_type_idx on public.patients (patient_type);
create index if not exists patients_last_visit_idx on public.patients (last_visit_at desc);
create index if not exists patients_archive_idx on public.patients (is_archived);

alter table public.patient_medical_records
  add column if not exists current_treatments text;

-- ---------------------------------------------------------------------------
-- Séquences & compteurs
-- ---------------------------------------------------------------------------
create sequence if not exists public.receipt_number_seq start 1;

create table if not exists public.queue_ticket_counters (
  ticket_date date primary key,
  last_number integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Ticket d'accueil (file d'attente)
-- ---------------------------------------------------------------------------
create table if not exists public.queue_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null,
  ticket_date date not null default ((now() at time zone 'Africa/Dakar')::date),
  patient_id uuid not null references public.patients (id) on delete restrict,
  doctor_id uuid references public.doctors (id) on delete set null,
  service_id uuid references public.services (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  visit_type public.visit_type not null default 'walk_in',
  status public.queue_ticket_status not null default 'waiting',
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz not null default now(),
  called_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ticket_date, ticket_number)
);

create index if not exists queue_tickets_date_status_idx
  on public.queue_tickets (ticket_date, status, issued_at);
create index if not exists queue_tickets_patient_idx
  on public.queue_tickets (patient_id, issued_at desc);

-- ---------------------------------------------------------------------------
-- Ticket de caisse (reçu d'encaissement immuable)
-- ---------------------------------------------------------------------------
create table if not exists public.cash_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique
    default ('TCK-' || to_char(now(), 'YYYY') || '-' ||
             lpad(nextval('public.receipt_number_seq')::text, 6, '0')),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete set null,
  patient_id uuid not null references public.patients (id) on delete restrict,
  amount_xof bigint not null check (amount_xof > 0),
  method public.payment_method not null,
  balance_xof bigint not null default 0 check (balance_xof >= 0),
  status public.receipt_status not null default 'issued',
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz not null default now(),
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cash_receipts_invoice_idx on public.cash_receipts (invoice_id);
create index if not exists cash_receipts_patient_idx on public.cash_receipts (patient_id, issued_at desc);
create index if not exists cash_receipts_status_idx on public.cash_receipts (status, issued_at desc);

-- ---------------------------------------------------------------------------
-- Dépenses (recettes/dépenses)
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  category text,
  amount_xof bigint not null check (amount_xof > 0),
  spent_at date not null default current_date,
  recorded_by uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_date_idx on public.expenses (spent_at desc);

-- ---------------------------------------------------------------------------
-- Fonctions : numérotation et tickets d'accueil
-- ---------------------------------------------------------------------------
create or replace function public.next_queue_ticket_number(p_date date)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_number integer;
begin
  insert into public.queue_ticket_counters (ticket_date, last_number)
  values (p_date, 1)
  on conflict (ticket_date) do update
    set last_number = public.queue_ticket_counters.last_number + 1
  returning last_number into v_number;

  return 'A-' || lpad(v_number::text, 3, '0');
end;
$$;

revoke all on function public.next_queue_ticket_number(date) from public, anon;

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
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('queue.ticket.create') then
    raise exception 'Accès refusé : génération de ticket non autorisée.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_doctor_id is not null and not exists (
    select 1 from public.doctors where id = p_doctor_id and is_active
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
    ticket_number, ticket_date, patient_id, doctor_id, service_id,
    appointment_id, visit_type, status, issued_by, notes
  )
  values (
    public.next_queue_ticket_number(v_date), v_date, p_patient_id, p_doctor_id,
    p_service_id, p_appointment_id, p_visit_type, 'waiting', auth.uid(),
    nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.issue_queue_ticket(uuid, uuid, uuid, uuid, public.visit_type, text)
  from public, anon;
grant execute on function public.issue_queue_ticket(uuid, uuid, uuid, uuid, public.visit_type, text)
  to authenticated;

create or replace function public.set_queue_ticket_status(
  p_ticket_id uuid,
  p_status public.queue_ticket_status
)
returns public.queue_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.queue_tickets;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('queue.manage') then
    raise exception 'Accès refusé : gestion de la file non autorisée.' using errcode = '42501';
  end if;

  select * into v_ticket
  from public.queue_tickets
  where id = p_ticket_id
  for update;

  if not found then
    raise exception 'Ticket introuvable.' using errcode = 'P0001';
  end if;

  if p_status = v_ticket.status then
    return v_ticket;
  end if;

  v_allowed :=
    (v_ticket.status = 'waiting' and p_status in ('called', 'cancelled', 'no_show'))
    or (v_ticket.status = 'called' and p_status in ('in_consultation', 'cancelled', 'no_show'))
    or (v_ticket.status = 'in_consultation' and p_status in ('completed', 'cancelled'));

  if not v_allowed then
    raise exception 'Ce changement de statut n''est pas autorisé.' using errcode = 'P0001';
  end if;

  update public.queue_tickets
  set status = p_status,
      called_at = case when p_status = 'called' then coalesce(called_at, now()) else called_at end,
      started_at = case when p_status = 'in_consultation' then coalesce(started_at, now()) else started_at end,
      completed_at = case when p_status = 'completed' then now() else completed_at end,
      cancelled_at = case when p_status in ('cancelled', 'no_show') then now() else cancelled_at end,
      updated_at = now()
  where id = p_ticket_id
  returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.set_queue_ticket_status(uuid, public.queue_ticket_status)
  from public, anon;
grant execute on function public.set_queue_ticket_status(uuid, public.queue_ticket_status)
  to authenticated;

-- Synchronise le rendez-vous lié au ticket d'accueil.
create or replace function public.sync_queue_ticket_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.appointment_id is null or new.status = old.status then
    return new;
  end if;

  if new.status = 'in_consultation' then
    update public.appointments
    set status = 'in_consultation', updated_at = now()
    where id = new.appointment_id;
  elsif new.status = 'completed' then
    update public.appointments
    set status = 'completed', updated_at = now()
    where id = new.appointment_id;
  elsif new.status = 'cancelled' then
    update public.appointments
    set status = 'cancelled', cancelled_by = auth.uid(), updated_at = now()
    where id = new.appointment_id;
  elsif new.status = 'no_show' then
    update public.appointments
    set status = 'no_show', updated_at = now()
    where id = new.appointment_id;
  end if;

  return new;
end;
$$;

drop trigger if exists queue_tickets_sync_appointment on public.queue_tickets;
create trigger queue_tickets_sync_appointment
  after update of status on public.queue_tickets
  for each row execute function public.sync_queue_ticket_appointment();

-- Met à jour les dates de visite du patient.
create or replace function public.touch_patient_visit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('in_consultation', 'completed')
     and new.status is distinct from old.status then
    update public.patients
    set first_visit_at = coalesce(first_visit_at, now()),
        last_visit_at = now(),
        updated_at = now()
    where id = new.patient_id;
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_touch_patient_visit on public.appointments;
create trigger appointments_touch_patient_visit
  after update of status on public.appointments
  for each row execute function public.touch_patient_visit();

-- ---------------------------------------------------------------------------
-- Annulation contrôlée d'un ticket de caisse
-- ---------------------------------------------------------------------------
create or replace function public.cancel_cash_receipt(
  p_receipt_id uuid,
  p_reason text
)
returns public.cash_receipts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_receipt public.cash_receipts;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('receipts.cancel') then
    raise exception 'Accès refusé : annulation de ticket non autorisée.' using errcode = '42501';
  end if;

  select * into v_receipt
  from public.cash_receipts
  where id = p_receipt_id
  for update;

  if not found then
    raise exception 'Ticket de caisse introuvable.' using errcode = 'P0001';
  end if;

  if v_receipt.status = 'cancelled' then
    return v_receipt;
  end if;

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Un motif d''annulation est requis.' using errcode = 'P0001';
  end if;

  update public.cash_receipts
  set status = 'cancelled',
      cancelled_by = auth.uid(),
      cancelled_at = now(),
      cancelled_reason = trim(p_reason),
      updated_at = now()
  where id = p_receipt_id
  returning * into v_receipt;

  return v_receipt;
end;
$$;

revoke all on function public.cancel_cash_receipt(uuid, text) from public, anon;
grant execute on function public.cancel_cash_receipt(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Facturation : contrôles par permission + émission du ticket de caisse
-- ---------------------------------------------------------------------------
create or replace function public.staff_set_appointment_status(
  p_appointment_id uuid,
  p_status public.appointment_status,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment public.appointments;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (public.has_permission('appointments.update') or public.has_permission('appointments.checkin')) then
    raise exception 'Accès refusé : gestion des rendez-vous non autorisée.' using errcode = '42501';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if p_status = v_appointment.status then
    return v_appointment;
  end if;

  v_allowed :=
    (v_appointment.status = 'pending' and p_status in ('confirmed', 'cancelled', 'no_show'))
    or (v_appointment.status = 'confirmed' and p_status in ('checked_in', 'cancelled', 'no_show'))
    or (v_appointment.status = 'checked_in' and p_status in ('cancelled', 'no_show'));

  if not v_allowed then
    raise exception 'Ce changement de statut n''est pas autorisé au comptoir.' using errcode = 'P0001';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_reason = case
        when p_status = 'cancelled' then nullif(trim(p_reason), '')
        else cancelled_reason
      end,
      cancelled_by = case
        when p_status = 'cancelled' then auth.uid()
        else cancelled_by
      end,
      updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

revoke all on function public.staff_set_appointment_status(uuid, public.appointment_status, text)
  from public, anon;
grant execute on function public.staff_set_appointment_status(uuid, public.appointment_status, text)
  to authenticated;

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
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.create') then
    raise exception 'Accès refusé : création de facture non autorisée.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 50 then
    raise exception 'Quantité invalide.' using errcode = 'P0001';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active;

  if not found then
    raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
  end if;

  v_unit := v_service.price_xof;
  v_max_discount := v_unit * p_quantity;

  if p_discount_xof is null or p_discount_xof < 0 or p_discount_xof > v_max_discount then
    raise exception 'Remise invalide.' using errcode = 'P0001';
  end if;

  insert into public.invoices (
    patient_id, status, discount_xof, due_at, created_by
  )
  values (
    p_patient_id,
    'unpaid',
    p_discount_xof,
    now() + make_interval(days => greatest(coalesce(p_due_days, 0), 0)),
    auth.uid()
  )
  returning * into v_invoice;

  insert into public.invoice_items (
    invoice_id, service_id, description, quantity, unit_price_xof
  )
  values (
    v_invoice.id, p_service_id, v_service.name, p_quantity, v_unit
  );

  select * into v_invoice from public.invoices where id = v_invoice.id;

  return v_invoice;
end;
$$;

revoke all on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  from public, anon;
grant execute on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  to authenticated;

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount_xof bigint,
  p_method public.payment_method,
  p_reference text default null,
  p_notes text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices;
  v_balance bigint;
  v_payment public.payments;
  v_balance_after bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('payments.create') then
    raise exception 'Accès refusé : encaissement non autorisé.' using errcode = '42501';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Facture introuvable.' using errcode = 'P0001';
  end if;

  if v_invoice.status in ('cancelled', 'refunded') then
    raise exception 'Cette facture ne peut plus recevoir de paiement.' using errcode = 'P0001';
  end if;

  v_balance := v_invoice.total_xof - v_invoice.amount_paid_xof;

  if p_amount_xof is null or p_amount_xof <= 0 then
    raise exception 'Montant invalide.' using errcode = 'P0001';
  end if;

  if p_amount_xof > v_balance then
    raise exception 'Le montant dépasse le solde restant (% XOF).', v_balance using errcode = 'P0001';
  end if;

  insert into public.payments (
    invoice_id, patient_id, amount_xof, method, status, reference, notes, recorded_by
  )
  values (
    p_invoice_id,
    v_invoice.patient_id,
    p_amount_xof,
    p_method,
    'confirmed',
    nullif(trim(p_reference), ''),
    nullif(trim(p_notes), ''),
    auth.uid()
  )
  returning * into v_payment;

  select * into v_invoice from public.invoices where id = p_invoice_id;
  v_balance_after := greatest(v_invoice.total_xof - v_invoice.amount_paid_xof, 0);

  insert into public.cash_receipts (
    invoice_id, payment_id, patient_id, amount_xof, method, balance_xof,
    status, issued_by, notes
  )
  values (
    p_invoice_id, v_payment.id, v_invoice.patient_id, p_amount_xof, p_method,
    v_balance_after, 'issued', auth.uid(), nullif(trim(p_notes), '')
  );

  return v_payment;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, bigint, public.payment_method, text, text)
  from public, anon;
grant execute on function public.record_invoice_payment(uuid, bigint, public.payment_method, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.queue_ticket_counters enable row level security;

alter table public.queue_tickets enable row level security;

drop policy if exists queue_tickets_select on public.queue_tickets;
create policy queue_tickets_select
  on public.queue_tickets for select to authenticated
  using (public.has_permission('queue.view'));

drop policy if exists queue_tickets_insert on public.queue_tickets;
create policy queue_tickets_insert
  on public.queue_tickets for insert to authenticated
  with check (public.has_permission('queue.ticket.create'));

drop policy if exists queue_tickets_update on public.queue_tickets;
create policy queue_tickets_update
  on public.queue_tickets for update to authenticated
  using (public.has_permission('queue.manage'))
  with check (public.has_permission('queue.manage'));

alter table public.cash_receipts enable row level security;

drop policy if exists cash_receipts_select on public.cash_receipts;
create policy cash_receipts_select
  on public.cash_receipts for select to authenticated
  using (
    public.has_permission('invoices.view')
    or public.has_permission('payments.view')
    or public.has_permission('revenue.view')
  );

alter table public.expenses enable row level security;

drop policy if exists expenses_select on public.expenses;
create policy expenses_select
  on public.expenses for select to authenticated
  using (public.has_permission('expenses.view'));

drop policy if exists expenses_write on public.expenses;
create policy expenses_write
  on public.expenses for all to authenticated
  using (public.has_permission('expenses.manage'))
  with check (public.has_permission('expenses.manage'));

grant select, insert, update on public.queue_tickets to authenticated;
grant select on public.cash_receipts to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers updated_at & audit
-- ---------------------------------------------------------------------------
drop trigger if exists queue_tickets_set_updated_at on public.queue_tickets;
create trigger queue_tickets_set_updated_at
  before update on public.queue_tickets
  for each row execute function public.set_updated_at();

drop trigger if exists cash_receipts_set_updated_at on public.cash_receipts;
create trigger cash_receipts_set_updated_at
  before update on public.cash_receipts
  for each row execute function public.set_updated_at();

drop trigger if exists expenses_set_updated_at on public.expenses;
create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array[
    'queue_tickets',
    'cash_receipts',
    'expenses',
    'patient_medical_records',
    'allergies',
    'diagnoses',
    'prescription_items',
    'invoice_items',
    'consent_records'
  ]
  loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s;', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change();',
      t
    );
  end loop;
end;
$$;
