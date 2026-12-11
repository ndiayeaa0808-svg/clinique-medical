-- ---------------------------------------------------------------------------
-- Journal des rappels de rendez-vous (appel / WhatsApp)
-- ---------------------------------------------------------------------------
-- Chaque rappel effectué par le secrétariat est tracé afin de savoir qui a
-- été contacté, par quel canal et avec quel résultat.

create table if not exists public.appointment_reminders (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  channel text not null check (channel in ('call', 'whatsapp')),
  outcome text not null default 'sent'
    check (outcome in ('sent', 'reached', 'no_answer', 'callback')),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists appointment_reminders_appointment_idx
  on public.appointment_reminders (appointment_id, created_at desc);

create index if not exists appointment_reminders_clinic_idx
  on public.appointment_reminders (clinic_id, created_at desc);

alter table public.appointment_reminders enable row level security;

drop policy if exists "appointment_reminders_select" on public.appointment_reminders;
create policy "appointment_reminders_select"
on public.appointment_reminders for select to authenticated
using (
  clinic_id = public.current_clinic_id()
  and public.has_permission('appointments.view')
);

drop policy if exists "appointment_reminders_insert" on public.appointment_reminders;
create policy "appointment_reminders_insert"
on public.appointment_reminders for insert to authenticated
with check (
  clinic_id = public.current_clinic_id()
  and public.has_permission('appointments.update')
);

revoke all on public.appointment_reminders from anon;
grant select, insert on public.appointment_reminders to authenticated;
