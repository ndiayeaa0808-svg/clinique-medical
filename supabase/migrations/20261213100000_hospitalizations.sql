-- Historique des hospitalisations rattaché au dossier patient.
-- Lecture : personnel autorisé à consulter le dossier médical.
-- Écriture : via la fonction `record_hospitalization` (médecin / administration),
-- avec traçage automatique dans le journal d'audit.

create table if not exists public.hospitalizations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  doctor_id uuid references public.doctors (id) on delete set null,
  admitted_at timestamptz not null default now(),
  discharged_at timestamptz,
  ward text,
  reason text not null,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hospitalizations_patient_idx
  on public.hospitalizations (patient_id, admitted_at desc);
create index if not exists hospitalizations_clinic_idx
  on public.hospitalizations (clinic_id, admitted_at desc);

alter table public.hospitalizations enable row level security;

drop policy if exists hospitalizations_staff_select on public.hospitalizations;
create policy hospitalizations_staff_select
  on public.hospitalizations for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('medical_records.view')
  );

grant select on public.hospitalizations to authenticated;

drop trigger if exists hospitalizations_set_updated_at on public.hospitalizations;
create trigger hospitalizations_set_updated_at
  before update on public.hospitalizations
  for each row execute function public.set_updated_at();

drop trigger if exists hospitalizations_audit on public.hospitalizations;
create trigger hospitalizations_audit
  after insert or update or delete on public.hospitalizations
  for each row execute function public.audit_row_change();

create or replace function public.record_hospitalization(
  p_patient_id uuid,
  p_admitted_at timestamptz,
  p_discharged_at timestamptz,
  p_ward text,
  p_reason text,
  p_notes text,
  p_doctor_id uuid default null
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.hospitalizations;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := nullif(trim(p_reason), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('patients.update')
  ) then
    raise exception 'Acces refuse : enregistrement d''hospitalisation non autorise.'
      using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if v_reason is null then
    raise exception 'Le motif d''hospitalisation est obligatoire.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.patients
    where id = p_patient_id
      and clinic_id = v_clinic
      and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_discharged_at is not null
     and p_admitted_at is not null
     and p_discharged_at < p_admitted_at then
    raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
  end if;

  perform set_config('app.audit_operation', 'hospitalization.create', true);

  insert into public.hospitalizations (
    clinic_id,
    patient_id,
    doctor_id,
    admitted_at,
    discharged_at,
    ward,
    reason,
    notes,
    created_by
  )
  values (
    v_clinic,
    p_patient_id,
    p_doctor_id,
    coalesce(p_admitted_at, now()),
    p_discharged_at,
    nullif(trim(p_ward), ''),
    v_reason,
    nullif(trim(p_notes), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) from public, anon;
grant execute on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) to authenticated;
