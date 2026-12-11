-- ---------------------------------------------------------------------------
-- Demandes d'analyses médicales (module dédié)
-- ---------------------------------------------------------------------------
-- Le médecin émet une demande d'examens imprimable (A4 / PDF). Le secrétariat
-- peut la consulter et l'imprimer pour le patient.

insert into public.permissions (permission_key, label, category, description, sort_order)
values
  ('lab_requests.view', 'Consulter les demandes d''analyses', 'medical',
   'Voir les demandes d''examens et analyses médicales.', 71),
  ('lab_requests.create', 'Créer une demande d''analyses', 'medical',
   'Émettre une demande d''examens depuis une consultation.', 72),
  ('lab_requests.print', 'Imprimer une demande d''analyses', 'medical',
   'Imprimer ou générer le PDF d''une demande d''analyses.', 73)
on conflict (permission_key) do nothing;

insert into public.role_permissions (role, permission_key, allowed)
select 'doctor'::public.user_role, t.key, true
from unnest(array[
  'lab_requests.view', 'lab_requests.create', 'lab_requests.print'
]) as t(key)
on conflict (role, permission_key) do nothing;

insert into public.role_permissions (role, permission_key, allowed)
select 'receptionist'::public.user_role, t.key, true
from unnest(array[
  'lab_requests.view', 'lab_requests.print'
]) as t(key)
on conflict (role, permission_key) do nothing;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin'::public.user_role, t.key, true
from unnest(array[
  'lab_requests.view', 'lab_requests.create', 'lab_requests.print'
]) as t(key)
on conflict (role, permission_key) do nothing;

create sequence if not exists public.lab_request_number_seq start 1;

create table if not exists public.lab_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  request_number text not null unique
    default ('LAB-' || lpad(nextval('public.lab_request_number_seq')::text, 6, '0')),
  patient_id uuid not null references public.patients (id) on delete cascade,
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  consultation_id uuid references public.medical_consultations (id) on delete set null,
  status text not null default 'requested'
    check (status in ('requested', 'completed', 'cancelled')),
  priority text not null default 'normal'
    check (priority in ('normal', 'urgent')),
  clinical_notes text,
  exams jsonb not null default '[]'::jsonb,
  requested_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lab_requests_patient_idx
  on public.lab_requests (patient_id, requested_at desc);
create index if not exists lab_requests_doctor_idx
  on public.lab_requests (doctor_id, requested_at desc);
create index if not exists lab_requests_clinic_idx
  on public.lab_requests (clinic_id, requested_at desc);

alter table public.lab_requests enable row level security;

drop policy if exists "lab_requests_select" on public.lab_requests;
create policy "lab_requests_select"
on public.lab_requests for select to authenticated
using (
  clinic_id = public.current_clinic_id()
  and public.has_permission('lab_requests.view')
);

drop policy if exists "lab_requests_insert" on public.lab_requests;
create policy "lab_requests_insert"
on public.lab_requests for insert to authenticated
with check (
  clinic_id = public.current_clinic_id()
  and public.has_permission('lab_requests.create')
  and doctor_id = public.current_doctor_id()
);

revoke all on public.lab_requests from anon;
grant select, insert on public.lab_requests to authenticated;
