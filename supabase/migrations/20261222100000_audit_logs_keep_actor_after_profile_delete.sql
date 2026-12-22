-- ---------------------------------------------------------------------------
-- Journaux d'audit immuables : l'acteur est conservé comme identifiant
-- historique même après la suppression de son profil. L'ancienne contrainte
-- ON DELETE SET NULL tentait de modifier les journaux (interdit par le trigger
-- d'immuabilité) et empêchait donc toute suppression de compte.
-- ---------------------------------------------------------------------------

alter table public.audit_logs
  drop constraint if exists audit_logs_actor_id_fkey;

comment on column public.audit_logs.actor_id is
  'Identifiant historique du profil auteur de l''action (peut ne plus exister après suppression du compte).';
