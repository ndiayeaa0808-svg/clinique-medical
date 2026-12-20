-- Index composites ciblés pour les écrans les plus consultés.
-- Les index mono-colonne clinic_id existants ne couvrent pas les filtres
-- combinés (clinique + date / statut / solde restant).

create index if not exists queue_tickets_clinic_date_idx
  on public.queue_tickets (clinic_id, ticket_date, issued_at);

create index if not exists invoices_clinic_pending_idx
  on public.invoices (clinic_id, issued_at desc)
  where balance_xof > 0;

create index if not exists invoices_clinic_status_issued_idx
  on public.invoices (clinic_id, status, issued_at desc);

create index if not exists appointments_clinic_starts_idx
  on public.appointments (clinic_id, starts_at)
  where deleted_at is null;

create index if not exists patients_clinic_created_idx
  on public.patients (clinic_id, created_at desc)
  where deleted_at is null and is_archived = false;

create index if not exists lab_requests_clinic_status_idx
  on public.lab_requests (clinic_id, status, requested_at desc);
