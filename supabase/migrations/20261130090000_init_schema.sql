-- ===========================================================================
-- 0001 — Schéma initial de la plateforme de gestion médicale
-- PostgreSQL / Supabase
-- ===========================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Séquences (numérotation lisible des documents)
-- ---------------------------------------------------------------------------
create sequence if not exists public.patient_number_seq start 1;
create sequence if not exists public.doctor_number_seq start 1;
create sequence if not exists public.invoice_number_seq start 1;
create sequence if not exists public.prescription_number_seq start 1;

-- ---------------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('patient', 'doctor', 'receptionist', 'admin');
create type public.sex_type as enum ('M', 'F', 'other', 'unknown');
create type public.appointment_status as enum (
  'pending', 'confirmed', 'checked_in', 'in_consultation', 'completed', 'cancelled', 'no_show'
);
create type public.leave_type as enum ('leave', 'absence', 'training');
create type public.leave_status as enum ('pending', 'approved', 'rejected');
create type public.consultation_status as enum ('draft', 'finalized', 'amended');
create type public.note_type as enum ('observation', 'follow_up', 'internal');
create type public.diagnosis_type as enum ('primary', 'secondary');
create type public.allergy_severity as enum ('mild', 'moderate', 'severe');
create type public.prescription_status as enum ('draft', 'issued', 'cancelled');
create type public.document_category as enum ('prescription', 'lab_result', 'report', 'imaging', 'admin');
create type public.invoice_status as enum ('unpaid', 'partially_paid', 'paid', 'cancelled', 'refunded');
create type public.payment_method as enum ('cash', 'wave', 'orange_money', 'other');
create type public.payment_status as enum ('pending', 'confirmed', 'failed', 'refunded');
create type public.outbox_status as enum ('queued', 'sent', 'failed');
create type public.content_status as enum ('draft', 'published', 'archived');
create type public.contact_status as enum ('new', 'read', 'replied', 'archived');

-- ---------------------------------------------------------------------------
-- Identité & accès
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  email citext not null unique,
  phone text,
  avatar_url text,
  locale text not null default 'fr',
  timezone text not null default 'Africa/Dakar',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index profiles_email_idx on public.profiles (email);
create index profiles_phone_idx on public.profiles (phone);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.user_role not null,
  is_active boolean not null default true,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create index user_roles_user_idx on public.user_roles (user_id);
create index user_roles_role_idx on public.user_roles (role);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  patient_number text not null unique
    default ('PAT-' || to_char(now(), 'YYYY') || '-' ||
             lpad(nextval('public.patient_number_seq')::text, 6, '0')),
  first_name text not null,
  last_name text not null,
  date_of_birth date,
  sex public.sex_type not null default 'unknown',
  phone text,
  email citext,
  address text,
  emergency_contact_name text,
  emergency_contact_phone text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index patients_number_idx on public.patients (patient_number);
create index patients_name_idx on public.patients (lower(last_name), lower(first_name));
create index patients_phone_idx on public.patients (phone);
create index patients_profile_idx on public.patients (profile_id);

create table public.medical_specialties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  icon text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  doctor_number text not null unique
    default ('MED-' || lpad(nextval('public.doctor_number_seq')::text, 6, '0')),
  primary_specialty_id uuid references public.medical_specialties (id) on delete set null,
  bio text,
  consultation_duration_minutes integer not null default 30
    check (consultation_duration_minutes between 5 and 240),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index doctors_specialty_idx on public.doctors (primary_specialty_id);
create index doctors_active_idx on public.doctors (is_active) where is_active;

create table public.receptionists (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  employee_number text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clinique & offres
-- ---------------------------------------------------------------------------
create table public.clinic_settings (
  id uuid primary key default gen_random_uuid(),
  name text not null default '[NOM_CLINIQUE]',
  legal_name text,
  address text default '[ADRESSE]',
  city text not null default 'Dakar',
  country text not null default 'SN',
  phone text,
  email citext,
  timezone text not null default 'Africa/Dakar',
  currency text not null default 'XOF',
  logo_url text,
  primary_color text,
  updated_at timestamptz not null default now()
);

create table public.clinic_hours (
  id uuid primary key default gen_random_uuid(),
  day_of_week smallint not null check (day_of_week between 0 and 6),
  open_time time not null,
  close_time time not null,
  is_closed boolean not null default false,
  unique (day_of_week),
  check (open_time < close_time)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  specialty_id uuid references public.medical_specialties (id) on delete set null,
  price_xof bigint not null check (price_xof >= 0),
  duration_minutes integer not null check (duration_minutes > 0),
  image_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index services_specialty_idx on public.services (specialty_id);
create index services_active_idx on public.services (is_active) where is_active;

create table public.doctor_services (
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (doctor_id, service_id)
);

-- ---------------------------------------------------------------------------
-- Planification
-- ---------------------------------------------------------------------------
create table public.doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  break_start time,
  break_end time,
  slot_minutes integer not null default 30 check (slot_minutes between 5 and 240),
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_time < end_time),
  check (
    (break_start is null and break_end is null)
    or (break_start is not null and break_end is not null and break_start < break_end)
  ),
  check (effective_to is null or effective_to >= effective_from)
);

create index doctor_schedules_doctor_idx on public.doctor_schedules (doctor_id, day_of_week);

create table public.doctor_leaves (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  type public.leave_type not null default 'leave',
  start_date date not null,
  end_date date not null,
  reason text,
  status public.leave_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date <= end_date)
);

create index doctor_leaves_doctor_idx on public.doctor_leaves (doctor_id, start_date, end_date);

create table public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null,
  reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (start_at < end_at)
);

create index blocked_slots_doctor_idx on public.blocked_slots (doctor_id, start_at);

-- ---------------------------------------------------------------------------
-- Rendez-vous
-- ---------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete restrict,
  doctor_id uuid not null references public.doctors (id) on delete restrict,
  service_id uuid references public.services (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'pending',
  reason text,
  notes_admin text,
  cancelled_reason text,
  cancelled_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (starts_at < ends_at)
);

create index appointments_doctor_idx on public.appointments (doctor_id, starts_at);
create index appointments_patient_idx on public.appointments (patient_id, starts_at);
create index appointments_status_idx on public.appointments (status);

-- Anti-chevauchement au niveau base de données (source de vérité).
alter table public.appointments
  add constraint appointments_no_overlap_per_doctor
  exclude using gist (
    doctor_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status not in ('cancelled', 'no_show') and deleted_at is null);

create table public.appointment_status_history (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  from_status public.appointment_status,
  to_status public.appointment_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create index appointment_status_history_idx on public.appointment_status_history (appointment_id, created_at);

-- ---------------------------------------------------------------------------
-- Dossier médical
-- ---------------------------------------------------------------------------
create table public.patient_medical_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null unique references public.patients (id) on delete cascade,
  blood_type text,
  chronic_conditions text,
  surgical_history text,
  family_history text,
  notes text,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.medical_consultations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete restrict,
  doctor_id uuid not null references public.doctors (id) on delete restrict,
  appointment_id uuid unique references public.appointments (id) on delete set null,
  consultation_date timestamptz not null default now(),
  chief_complaint text,
  symptoms text,
  observations text,
  vital_signs jsonb,
  diagnosis_summary text,
  treatment_plan text,
  recommendations text,
  follow_up_date date,
  status public.consultation_status not null default 'draft',
  finalized_at timestamptz,
  finalized_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index medical_consultations_patient_idx on public.medical_consultations (patient_id, consultation_date desc);
create index medical_consultations_doctor_idx on public.medical_consultations (doctor_id, consultation_date desc);

create table public.consultation_amendments (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.medical_consultations (id) on delete cascade,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  reason text not null,
  previous_snapshot jsonb,
  new_snapshot jsonb,
  created_at timestamptz not null default now()
);

create table public.medical_notes (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.medical_consultations (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete restrict,
  type public.note_type not null default 'observation',
  content text not null,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.medical_consultations (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete restrict,
  icd10_code text,
  label text not null,
  description text,
  type public.diagnosis_type not null default 'primary',
  created_at timestamptz not null default now()
);

create index diagnoses_consultation_idx on public.diagnoses (consultation_id);

create table public.allergies (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  allergen text not null,
  reaction text,
  severity public.allergy_severity not null default 'mild',
  noted_by uuid references public.profiles (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.medical_consultations (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete restrict,
  doctor_id uuid not null references public.doctors (id) on delete restrict,
  prescription_number text not null unique
    default ('ORD-' || to_char(now(), 'YYYY') || '-' ||
             lpad(nextval('public.prescription_number_seq')::text, 6, '0')),
  issued_at timestamptz not null default now(),
  status public.prescription_status not null default 'draft',
  pdf_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  medication_name text not null,
  dosage text not null,
  frequency text not null,
  duration text not null,
  instructions text,
  sort_order integer not null default 0
);

create index prescription_items_rx_idx on public.prescription_items (prescription_id);

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
create table public.medical_documents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete restrict,
  consultation_id uuid references public.medical_consultations (id) on delete set null,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  category public.document_category not null,
  file_path text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  original_name text not null,
  sha256 text,
  is_confidential boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index medical_documents_patient_idx on public.medical_documents (patient_id, category);
create index medical_documents_consultation_idx on public.medical_documents (consultation_id);

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique
    default ('FAC-' || to_char(now(), 'YYYY') || '-' ||
             lpad(nextval('public.invoice_number_seq')::text, 6, '0')),
  patient_id uuid not null references public.patients (id) on delete restrict,
  doctor_id uuid references public.doctors (id) on delete set null,
  consultation_id uuid references public.medical_consultations (id) on delete set null,
  status public.invoice_status not null default 'unpaid',
  subtotal_xof bigint not null default 0 check (subtotal_xof >= 0),
  discount_xof bigint not null default 0 check (discount_xof >= 0),
  total_xof bigint not null default 0 check (total_xof >= 0),
  amount_paid_xof bigint not null default 0 check (amount_paid_xof >= 0),
  balance_xof bigint generated always as (total_xof - amount_paid_xof) stored,
  issued_at timestamptz not null default now(),
  due_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index invoices_patient_idx on public.invoices (patient_id, status);
create index invoices_status_idx on public.invoices (status, issued_at);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  description text not null,
  quantity integer not null default 1 check (quantity > 0),
  unit_price_xof bigint not null check (unit_price_xof >= 0),
  line_total_xof bigint generated always as (quantity * unit_price_xof) stored
);

create index invoice_items_invoice_idx on public.invoice_items (invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  patient_id uuid not null references public.patients (id) on delete restrict,
  amount_xof bigint not null check (amount_xof > 0),
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  reference text,
  paid_at timestamptz not null default now(),
  recorded_by uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create index payments_invoice_idx on public.payments (invoice_id, status);
create index payments_patient_idx on public.payments (patient_id, paid_at desc);

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  provider text not null,
  provider_ref text not null,
  amount_xof bigint not null check (amount_xof > 0),
  status text not null,
  signature_verified boolean not null default false,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  amount_xof bigint not null check (amount_xof > 0),
  reason text,
  processed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Communication & audit
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  email_enabled boolean not null default true,
  inapp_enabled boolean not null default true,
  reminder_hours_before integer not null default 24 check (reminder_hours_before between 0 and 168),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'email',
  to_address text not null,
  template text not null,
  payload jsonb not null default '{}'::jsonb,
  status public.outbox_status not null default 'queued',
  attempts integer not null default 0,
  last_error text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index notification_outbox_status_idx on public.notification_outbox (status, scheduled_for);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  ip inet,
  user_agent text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  consent_type text not null,
  version text not null,
  granted boolean not null,
  granted_at timestamptz,
  revoked_at timestamptz,
  ip inet,
  created_at timestamptz not null default now()
);

create index consent_records_patient_idx on public.consent_records (patient_id, consent_type);

-- ---------------------------------------------------------------------------
-- Contenu public
-- ---------------------------------------------------------------------------
create table public.public_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  content jsonb not null default '{}'::jsonb,
  seo_title text,
  seo_description text,
  og_image text,
  status public.content_status not null default 'draft',
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text,
  content text not null,
  cover_url text,
  author_id uuid references public.profiles (id) on delete set null,
  status public.content_status not null default 'draft',
  published_at timestamptz,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blog_posts_status_idx on public.blog_posts (status, published_at desc);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email citext not null,
  phone text,
  subject text not null,
  message text not null,
  status public.contact_status not null default 'new',
  created_at timestamptz not null default now()
);

create index contact_messages_status_idx on public.contact_messages (status, created_at desc);
