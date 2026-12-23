create table if not exists public.offline_sync_requests (
  id text primary key,
  operation text not null,
  status text not null default 'processing' check (status in ('processing', 'completed')),
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists offline_sync_requests_created_at_idx
  on public.offline_sync_requests (created_at);

alter table public.offline_sync_requests enable row level security;

revoke all on table public.offline_sync_requests from public, anon, authenticated;
grant all on table public.offline_sync_requests to service_role;

comment on table public.offline_sync_requests is
  'Journal technique d''idempotence pour la synchronisation des actions de réception enregistrées hors connexion.';
