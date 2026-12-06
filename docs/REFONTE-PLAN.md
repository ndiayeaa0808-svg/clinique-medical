# Refonte — Logiciel privé de gestion médicale

Plan directeur de la refonte fonctionnelle, technique et structurelle. Ce document
est la référence de travail : il décrit l'audit, les décisions, les migrations et
l'ordre d'exécution. Aucune donnée médicale existante n'est supprimée.

## 1. Constat de l'audit

### Application actuelle

- Next.js 16 (App Router) + Supabase, français, fuseau `Africa/Dakar`, XOF.
- Quatre espaces : `patient` (`/patient`), `doctor` (`/medecin`), `reception`
  (`/reception`), `admin` (`/admin`), plus un site vitrine `(public)`.
- Autorisation actuelle par **rôle unique** (`patient|doctor|receptionist|admin`)
  appliquée en 5 couches : proxy (edge), layout, page, server action, RLS.
- Rôles multiples réduits à un rôle principal (`pickPrimaryRole`).
- 36+ tables, 84 politiques RLS, fonctions métier `SECURITY DEFINER`
  (`book_appointment`, `staff_book_appointment`, `staff_set_appointment_status`,
  `save_consultation_draft`, `finalize_consultation`, `create_prescription`,
  `staff_create_invoice`, `record_invoice_payment`, etc.).
- Audit générique `audit_row_change()` sur les tables sensibles, append-only.
- Facturation déjà solide : `invoices`, `invoice_items`, `payments`, `refunds`,
  `payment_transactions` (Wave/OM prêts pour un webhook).
- Dossier médical déjà solide : `patient_medical_records`, `medical_consultations`,
  `consultation_amendments`, `medical_notes`, `diagnoses`, `allergies`,
  `prescriptions`, `prescription_items`, `medical_documents`.
- Aucune notion de ticket d'accueil ni de ticket de caisse dédié.
- Aucune permission granulaire : tout est dérivé du rôle.

### Éléments à supprimer (site public + espace patient)

- `app/(public)/**` (accueil, services, spécialités, équipe, tarifs, blog, contact,
  FAQ, rendez-vous vitrine, pages légales), `app/sitemap.ts`, `app/robots.ts`.
- `components/public/**`, `lib/actions/contact.ts`, `lib/validations/contact.ts`.
- `app/(patient)/**`, `lib/services/patient.ts`, `lib/actions/appointments.ts`,
  `lib/actions/patient-profile.ts`, `lib/validations/patient.ts`,
  `components/patient/cancel-appointment-button.tsx`,
  `components/patient/patient-profile-form.tsx`.
- `app/(auth)/inscription`, `components/auth/sign-up-form.tsx`, `signUpAction`.
- Les exports publics de `lib/services/public.ts` inutilisés hors site public
  (`getClinicHours`, `getActiveSpecialties`, `getServiceBySlug`,
  `getPublishedBlogPosts`, `getBlogPostBySlug`, `getPublicPageBySlug`,
  `FALLBACK_CLINIC`). Conserver `getClinicSettings`, `getActiveServices`,
  `getPublicDoctors`, `getDoctorIdsForService` (réutilisés côté personnel).

### Éléments conservés et étendus

- Patients, rendez-vous, consultations, ordonnances, documents, factures,
  paiements, remboursements, notifications, audit, paramètres clinique.
- Tables de contenu public conservées en base (aucune suppression de données),
  mais plus exposées par l'application.

## 2. Décisions structurantes

1. **Permissions granulaires** remplacent la logique « rôle = accès ».
   - `permissions` (catalogue), `role_permissions` (droits par défaut),
     `user_permissions` (dérogations par utilisateur).
   - `has_permission(key)` et `current_permissions()` en `SECURITY DEFINER`.
   - Vérification serveur (session + actions) **et** RLS.
2. **Séparation administration / santé** : l'admin technique n'obtient pas par
   défaut `medical_records.view`, `consultations.view`, `prescriptions.view`.
   Ces droits doivent être accordés explicitement et sont audités.
3. **Comptes** : statut `active|disabled|blocked|suspended`, blocage temporaire,
   mot de passe provisoire, dernière connexion, historique d'actions.
   Création de comptes réservée à l'admin via service role (`auth.admin`).
4. **Patients occasionnels / permanents** : colonne `patient_type`, archivage
   (`is_archived`, `archived_at`), dates de première/dernière visite, champs
   complémentaires. Aucune suppression automatique d'une fiche médicale.
5. **Ticket d'accueil** distinct du **ticket de caisse** :
   - `queue_tickets` : numéro de passage quotidien, type de visite, statuts.
   - `cash_receipts` : reçu d'encaissement immuable, lié facture + paiement.
6. **Aucune donnée fictive** ; migrations additives d'abord, suppressions de
   routes ensuite, données historiques préservées.

## 3. Modèle de permissions

Format `domaine.action`. Catalogue initial :

- Tableau de bord : `dashboard.view`
- Patients : `patients.view|create|update|delete|export`
- Dossier médical : `medical_records.view|update|export`
- Consultations : `consultations.view|create|update|finalize|export`
- Ordonnances : `prescriptions.view|create|print|export`
- Rendez-vous : `appointments.view|create|update|delete|checkin|export`
- Accueil : `queue.view|manage|ticket.create`
- Facturation : `invoices.view|create|update|cancel`
- Paiements : `payments.view|create|refund`
- Tickets de caisse : `receipts.print|export|cancel`
- Recettes/dépenses : `revenue.view`, `expenses.view|manage`
- Statistiques : `statistics.view|export`
- Archives : `archives.view|export`
- Personnel : `users.view|create|update|delete|permissions.manage|status.manage|audit.view`
- Paramètres : `settings.view|update`
- Catalogue : `catalog.view|manage`

Droits par défaut :

- `doctor` : dossier médical, consultations, ordonnances, patients (lecture/MAJ),
  agenda (lecture/MAJ), file d'attente (lecture), archives, catalogue (lecture).
- `receptionist` : patients, rendez-vous, accueil, facturation, paiements,
  reçus, recettes, statistiques (lecture), archives, catalogue (lecture).
  **Pas** de dossier médical par défaut.
- `admin` : administration, paramètres, catalogue, statistiques, archives,
  patients, rendez-vous, accueil, facturation. **Pas** de données médicales par
  défaut.
- `patient` : aucun droit (l'espace patient est supprimé).

## 4. Migrations de base de données

1. `20261204090000_refonte_permissions_comptes.sql`
   - Enum `account_status`, colonnes de compte sur `profiles`.
   - Tables `permissions`, `role_permissions`, `user_permissions`.
   - `has_permission`, `current_permissions`, `touch_last_login`.
   - Durcissement `current_user_is_active`, `has_role`, `guard_profile_self_update`.
   - RLS + triggers d'audit.
2. `20261204090100_refonte_accueil_caisse_patients.sql`
   - Enums `patient_type`, `visit_type`, `queue_ticket_status`, `receipt_status`.
   - Colonnes patients (type, visites, archivage) et dossier (traitements en cours).
   - `queue_tickets`, `queue_ticket_counters`, `cash_receipts`, `expenses`.
   - RPC : `issue_queue_ticket`, `set_queue_ticket_status`,
     `cancel_cash_receipt`, `record_invoice_payment` (émission du reçu),
     contrôles de permission sur les RPC existantes.
   - Triggers : synchronisation ticket → rendez-vous, dernière visite, audit.

Les migrations sont **additives** et jouées par `npm run db:apply`
(table `supabase_migrations.schema_migrations`).

## 5. Ordre d'exécution

| # | Étape | État |
|---|-------|------|
| 1 | Audit architecture | fait |
| 2 | Plan de migration | fait |
| 3 | Migration permissions + comptes | fait |
| 4 | Migration accueil + caisse + patients | fait |
| 5 | Suppression site public + espace patient + inscription | fait |
| 6 | Connexion privée racine + rejet des comptes patient | fait |
| 7 | Gestion utilisateurs admin + permissions UI | fait |
| 8 | Modules patients / dossier médical | partiel (patients réception enrichis) |
| 9 | Modules rendez-vous / accueil / caisse / ordonnances | partiel (accueil + caisse + wa.me) |
| 10 | Archives / tableau de bord / sécurité / tests | en cours |

### Journal d'avancement (2026-12-05)

- Étape A terminée : RPC `admin_set_account_status` / `admin_set_user_permission`,
  statuts de compte, permissions par utilisateur, création/reset de comptes,
  changement de mot de passe forcé, inactivité 30 min + heartbeat `touch_last_seen`,
  durcissement RLS `profiles`.
- Accueil : `queue_tickets` (ticket quotidien), génération et transitions de statut,
  ticket imprimable, tableau de bord réception branché sur la file.
- Caisse : `cash_receipts` listés, reçu A4 imprimable (PDF navigateur), annulation
  tracée par `receipts.cancel`.
- Patients : type permanent/occasionnel, contact d'urgence, informations
  complémentaires, dates de visite ; rappel WhatsApp `wa.me` depuis les rendez-vous.
- Vérifications : `typecheck`, `lint`, `test` (128), `build`, `db:apply`, `db:verify`,
  `db:audit` OK.

## 6. Garde-fous

- Migrations additives avant toute suppression de route.
- Aucun `DROP TABLE` sur les données médicales.
- `db:backup` à exécuter avant déploiement (si `pg_dump` disponible).
- Tests RLS et tests unitaires à relancer après chaque migration.
- Toute action sensible passe par une RPC `SECURITY DEFINER` + `has_permission`.
