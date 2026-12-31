# Plateforme de gestion médicale

Application Next.js (App Router) + Supabase pour la gestion d'une clinique : site public,
espaces patient / médecin / réception / administration, rendez-vous, dossiers médicaux,
facturation et notifications.

> **Phases 0-7 terminées**, à l'exception de l'i18n (application actuellement monolingue FR).
> Phase 7 : audits sécurité/RLS/performance, CI, sauvegarde/restauration, déploiement
> Vercel/Supabase et documentation d'exploitation.
> Phase 6 : notifications in-app, file d'attente email (Resend), rappels de rendez-vous par
> tâche planifiée, mode sombre, manifest PWA, service worker et audit d'accessibilité
> automatisé (axe-core) terminés.
> Voir `docs/PHASE-0-CONCEPTION.md` pour l'architecture, `docs/PHASE-7-DEPLOIEMENT.md`
> pour la mise en production et `docs/PHASE-7-RAPPORT.md` pour le rapport final.

## Prérequis

- Node.js 20.19+ (testé avec Node 24)
- npm
- Un projet Supabase (cloud ou local via Supabase CLI)
- Facultatif : Supabase CLI, comptes Resend et Cloudinary

## Installation

```bash
npm install
cp .env.example .env.local   # Windows: Copy-Item .env.example .env.local
```

Renseignez ensuite `.env.local` :

| Variable                               | Rôle                                          |
| -------------------------------------- | --------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                  | URL publique de l'application                 |
| `NEXT_PUBLIC_SUPABASE_URL`             | URL du projet Supabase                        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`        | Clé anonyme (publique)                        |
| `SUPABASE_SERVICE_ROLE_KEY`            | Clé service_role — **jamais** côté navigateur |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Emails transactionnels (optionnel)            |
| `CLOUDINARY_*`                         | Médias publics (optionnel)                    |
| `CRON_SECRET`                          | Protection des tâches planifiées (optionnel)  |

## Base de données

Les migrations sont dans `supabase/migrations/` :

1. `20261130090000_init_schema.sql` — schéma, contraintes, index
2. `20261130090100_functions_triggers.sql` — helpers RLS, triggers, finances
3. `20261130090200_rls_policies.sql` — Row Level Security
4. `20261130090300_storage.sql` — bucket privé des documents médicaux
5. `20261130090400_public_views.sql` — vues publiques (équipe)
6. `20261130090500_patient_booking.sql` — créneaux, réservation et annulation
7. `20261130090600_doctor_workflow.sql` — espace médecin : planification, statuts RDV,
   consultations finalisées/amendements, ordonnances
8. `20261130090700_reception_workflow.sql` — réception : transitions de statut au comptoir
9. `20261130090800_reception_patients.sql` — réception : réservation au comptoir pour un patient
10. `20261130090900_reception_billing.sql` — facturation et encaissements au comptoir
11. `20261130091000_admin_doctors.sql` — administration : fiches médecins, disponibilités,
    décisions de congé
12. `20261130091100_admin_audit.sql` — journal d'audit automatique (triggers sur les tables
    sensibles, sans duplication des valeurs métier)
13. `20261130091200_patient_self_service.sql` — espace patient : mise à jour contrôlée des
    coordonnées (`patient_update_profile`, champs non sensibles uniquement)
14. `20261130091300_documents_upload.sql` — dépôt de documents médicaux : insertion élargie
    à l'administration et lecture des fichiers par l'administration

Application (Supabase local) :

```bash
supabase start
supabase db reset        # applique migrations + supabase/seed.sql
```

Ou via le tableau de bord / `psql` sur un projet cloud, dans l'ordre.

### Projet Supabase réel (sans Docker)

1. Créez un projet Supabase et activez l'authentification par email.
2. Renseignez `.env.local` :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DATABASE_URL` → **Session pooler** (port 5432), depuis
     _Project Settings → Database → Connection string_.
3. Appliquez les migrations et le seed :

```bash
npm run db:apply     # applique les migrations manquantes (transaction par fichier)
npm run db:seed      # ajoute les données de démonstration (idempotent)
npm run db:verify    # contrôle tables, RLS, politiques, fonctions, bucket
```

`db:apply` suit les migrations dans `supabase_migrations.schema_migrations` et recharge le
cache PostgREST. Ne committez jamais `.env.local`.

### Comptes et test de réservation

```bash
npm run db:demo
```

Crée (ou met à jour) quatre comptes de démonstration — patient, médecin, réception, admin —
avec le mot de passe `Demo1234!`, un planning médecin du lundi au vendredi, puis teste
réellement la réservation et l'annulation via les RPC Supabase.

## Créer le premier administrateur

1. Créez un compte via `/inscription` (ou le tableau de bord Supabase).
2. Attribuez le rôle (SQL, exécuté côté serveur) :

```sql
select public.assign_role(
  (select id from public.profiles where email = 'admin@exemple.com'),
  'admin'
);
```

L'attribution des rôles privilégiés n'est possible que via cette fonction (ou côté serveur),
jamais depuis le navigateur.

## Activer la prise de rendez-vous

Après avoir créé un compte médecin, ajouté son rôle `doctor` et sa ligne dans `public.doctors`,
définissez ses horaires :

```sql
insert into public.doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
select d.id, jour, '08:00', '17:00', 30
from public.doctors d
cross join generate_series(1, 5) as jour
where d.profile_id = (select id from public.profiles where email = 'medecin@exemple.com');
```

- Les prestations de la spécialité du praticien sont associées automatiquement
  (`doctor_services`).
- Les créneaux sont calculés côté serveur par `public.get_available_slots(...)`.
- La réservation et l'annulation passent par `public.book_appointment(...)` et
  `public.cancel_my_appointment(...)` : validation des horaires, pauses, congés, créneaux
  bloqués, + contrainte anti-chevauchement en base.
- Le dossier `patients` est créé automatiquement dès l'attribution du rôle `patient`.

## Espace patient

Un compte avec le rôle `patient` accède à :

- **Tableau de bord** (`/patient`) : prochain rendez-vous, compteurs et accès rapides.
- **Rendez-vous** (`/patient/rendez-vous`) : réservation en ligne et annulation.
- **Documents** (`/patient/documents`) : documents médicaux non confidentiels partagés par
  l'équipe soignante ; téléchargement par URL signée à courte durée de vie. Les documents
  marqués confidentiels restent réservés au personnel.
- **Factures** (`/patient/factures`) : factures, prestations, montants réglés, solde et
  paiements enregistrés au comptoir.
- **Historique médical** (`/patient/historique`) : consultations finalisées et ordonnances
  émises, avec leur détail.
- **Profil** (`/patient/profil`) : coordonnées et contact d'urgence via la fonction
  `public.patient_update_profile(...)` (nom, téléphone, adresse, date de naissance, sexe,
  contact d'urgence). Le numéro de dossier, le rattachement et l'email de connexion ne sont
  pas modifiables par ce biais.

## Espace médecin

Un compte avec le rôle `doctor` et une ligne active dans `public.doctors` accède à :

- **Agenda** (`/medecin/agenda`) : rendez-vous du jour, transitions de statut contrôlées
  (confirmer, arrivée, consultation, terminé, absent, annulation).
- **Consultations** (`/medecin/consultations/[id]`) : compte rendu en brouillon, signes vitaux,
  diagnostics, finalisation et amendements motivés (historique conservé).
- **Ordonnances** (`/medecin/ordonnances/[id]`) : émises uniquement après finalisation,
  page imprimable / PDF via l'impression navigateur.
- **Patients** (`/medecin/patients`) : uniquement les patients rattachés au praticien
  (rendez-vous ou consultation), avec dossier médical, allergies, historique et documents.
- **Documents médicaux** (fiche patient) : dépôt de PDF/images (10 Mo max) avec catégorie et
  indicateur de confidentialité. Le fichier est stocké dans le bucket privé
  `medical-documents` ; la ligne est créée avec la session du praticien (RLS), l'upload du
  fichier passe par le client serveur à privilèges élevés. Téléchargement par URL signée
  expirant après 60 secondes.
- **Disponibilités** (`/medecin/disponibilites`) et **congés** (`/medecin/conges`) : horaires
  personnels, créneaux bloqués et demandes de congé (validation admin).

Les règles métier (transitions de statut, finalisation, amendement, ordonnance) sont
garanties par des fonctions `security definer` et la RLS, pas seulement par l'interface.

## Espace réception

Un compte avec le rôle `receptionist` accède à :

- **Accueil & guichet** (`/reception`) : point d'entrée unique. Enregistrement d'un arrivant
  (identité + prestation prévue, doublons détectés) avec facture et ticket d'attente créés
  immédiatement, encaissement immédiat ou différé ; recherche d'un patient déjà enregistré
  pour encaisser, prendre un rendez-vous ou générer un ticket ; liste des dossiers en attente
  d'encaissement avec règlement en un clic, avant ou après la consultation. Les anciennes
  routes `/reception/accueil` et `/reception/guichet` redirigent vers cet écran.
- **Tableau de bord réception** (`/reception/tableau-de-bord`) : indicateurs du jour et salle
  d'attente.
- **Planning** (`/reception/planning`) : tous les rendez-vous du jour (tous praticiens),
  avec navigation par date, confirmation, arrivée, absence et annulation.
- **File d'attente** (`/reception/file-attente`) : patients arrivés ou en consultation,
  avec temps d'attente et gestion des statuts.
- **Patients** (`/reception/patients`) : recherche par nom/téléphone/numéro, création d'un
  dossier pour un patient sans compte, historique des rendez-vous et prise de rendez-vous
  au comptoir (confirmée immédiatement).

Les transitions autorisées au comptoir (confirmer, arrivée, absent, annulation) sont
contrôlées par `public.staff_set_appointment_status(...)` : la réception ne peut ni démarrer
ni clôturer une consultation. La réservation au comptoir passe par
`public.staff_book_appointment(...)`, qui applique les mêmes contrôles que la réservation
en ligne (horaires, pauses, congés, créneaux bloqués, anti-chevauchement).

## Espace administrateur

Un compte avec le rôle `admin` accède à :

- **Tableau de bord** (`/admin`) : nombre de comptes, comptes actifs, fiches médecins actives,
  congés en attente, services actifs et répartition des rôles actifs.
- **Rendez-vous** (`/admin/rendez-vous`) : planning global par date et statut, tous praticiens
  confondus, avec les mêmes transitions de statut que la réception (confirmer, arrivée, annuler,
  absent).
- **Utilisateurs** (`/admin/utilisateurs`) : recherche par nom, email ou téléphone, filtres
  par rôle et par statut, liste des 100 comptes les plus récents.
- **Fiche utilisateur** (`/admin/utilisateurs/[id]`) : coordonnées, état du compte,
  attribution/retrait des rôles et vue des dossiers liés (médecin, réception, patient).
- **Médecins** (`/admin/medecins`) : recherche et filtres par spécialité/statut, création
  d'une fiche depuis un compte ayant déjà le rôle `doctor`.
- **Fiche médecin** (`/admin/medecins/[id]`) : spécialité, durée de consultation, présentation,
  statut, prestations associées, plages horaires, créneaux bloqués et historique des congés.
- **Congés** (`/admin/conges`) : demandes filtrées par médecin et statut, approbation ou refus
  avec note de décision.
- **Services** (`/admin/services`) : recherche et filtres, création et modification des
  prestations (tarif, durée, spécialité, description, image, ordre, statut).
- **Spécialités** (`/admin/specialites`) : création et modification, ordre d'affichage,
  services et médecins rattachés.
- **Tarifs** (`/admin/tarifs`) : grille tarifaire avec modification directe du prix et de la
  durée de chaque service, filtres par spécialité et statut.
- **Contenu** (`/admin/contenu`) : pages institutionnelles (contenu JSON, SEO, statut) et
  articles de blog (texte, accroche, couverture, SEO, publication).
- **Messages** (`/admin/messages`) : boîte de réception du formulaire de contact, recherche
  et suivi des statuts (nouveau, lu, répondu, archivé).
- **Paramètres** (`/admin/parametres`) : nom, raison sociale, coordonnées, fuseau, devise,
  logo et couleur principale de la clinique.
- **Horaires** (`/admin/horaires`) : ouverture/fermeture par jour de la semaine, avec option
  « fermé ».
- **Statistiques** (`/admin/statistiques`) : patients, rendez-vous du jour et du mois,
  consultations finalisées, encaissements des six derniers mois, solde à recouvrer, moyens de
  paiement, activité par médecin et services les plus demandés.
- **Factures** (`/admin/factures`) : supervision de toutes les factures, filtres par statut et
  fiche détaillée en lecture seule (paiements associés).
- **Paiements** (`/admin/paiements`) : journal des encaissements, filtres par statut et moyen de
  paiement, accès direct à la facture.
- **Journal d'audit** (`/admin/audit`) : créations, modifications et suppressions sur les
  données sensibles, avec acteur, entité, horodatage et noms des champs modifiés (aucune valeur
  métier n'est dupliquée). Alimenté par les triggers de `20261130091100_admin_audit.sql`.

Les rôles sont modifiés via `public.assign_role(...)`, qui vérifie que l'appelant est
administrateur et interdit de modifier ses propres rôles. La désactivation d'un compte passe
par `profiles.is_active` (RLS admin) et coupe immédiatement l'accès ; un administrateur ne peut
pas désactiver son propre compte.

Les fiches médecins sont créées et modifiées via `public.admin_create_doctor(...)` et
`public.admin_update_doctor(...)`. Les décisions de congé passent par
`public.admin_set_leave_status(...)`, qui enregistre l'auteur (`decided_by`), la date
(`decided_at`) et la note éventuelle. Un congé approuvé bloque immédiatement les créneaux
correspondants.

Le catalogue (`medical_specialties`, `services`) est modifié directement par
l'administration ; les politiques RLS `*_admin_write` et les triggers d'audit s'appliquent.
Les identifiants URL sont générés depuis le nom (accents supprimés) et restent uniques. La
désactivation d'une spécialité ou d'un service le retire immédiatement du site public.

Les paramètres et horaires de la clinique (`clinic_settings`, `clinic_hours`) sont également
modifiés directement par l'administration. Toute modification est revalidée sur les pages
publiques concernées (accueil, contact, rendez-vous).

Les pages publiques et les articles (`public_pages`, `blog_posts`) sont gérés via RLS admin.
Un article publié reçoit une date de publication automatiquement et apparaît sur `/blog`.
Les messages de contact sont consultables et leur statut de suivi est modifiable.

## Notifications et rappels

- **In-app** : cloche avec compteur dans l'en-tête des espaces connectés et page
  `/notifications` (marquage lu / tout marquer lu). RLS : chaque utilisateur ne voit que ses
  propres notifications.
- **Emails** : file `notification_outbox` traitée par `processEmailOutbox()`. Sans
  `RESEND_API_KEY`, les emails sont journalisés en console (mode démo) puis marqués comme
  envoyés avec la mention correspondante. Aucune donnée médicale sensible n'est envoyée.
- **Rappels** : `GET /api/cron/reminders` parcourt les rendez-vous `pending`/`confirmed` des
  prochaines 24 h, crée les notifications in-app des patients ayant un compte et met en file
  les emails (si adresse disponible). L'exécution est idempotente sur 24 h.

Protection par `CRON_SECRET` (en-tête `Authorization: Bearer <secret>`). Sans secret, la route
n'est accessible qu'hors production (pratique pour les tests locaux) :

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders
```

Déclenchez cette route par un planificateur (Vercel Cron, GitHub Actions, cron système), par
exemple toutes les heures.

## PWA, thème et accessibilité

- `app/manifest.ts` : manifeste PWA complet (`standalone`, icônes 192/512 `any` et `maskable`,
  raccourcis). Icônes et écrans de lancement iOS générés dans `public/icons/` et
  `public/icons/splash/` (métadonnées Apple dans `app/layout.tsx`).
- `public/sw.js` (v12) : service worker hors ligne. Il met en cache les ressources statiques,
  les pages déjà consultées et, après connexion, les écrans de la navigation des trois espaces
  (réception, médecin, administration) et les liens visibles de la page (HTML + assets) pour un
  usage sans réseau, préchauffés par lots. Le cache des pages authentifiées est effacé dès
  qu'une page d'authentification est consultée (déconnexion / changement de compte). Enregistré
  en production via `ServiceWorkerRegister`, mises à jour proposées par notification sans
  désinstallation.
- Mode hors ligne : `experimental.useOffline` (Next.js 16) complète la file locale pour les
  navigations et préchargements. `components/shared/offline-support.tsx` force une navigation
  complète vers les pages en cache hors ligne, empêche la déconnexion hors ligne, purge les
  données locales sur les pages d'authentification et protège les actions en attente.
  `components/shared/offline-indicator.tsx` affiche l'état hors ligne, le nombre d'actions et
  fichiers en attente, la synchronisation en cours ou l'erreur de synchronisation.
- Stockage local chiffré : la file d'actions (`lib/offline/queue.ts`), les fichiers en attente
  (`lib/offline/files.ts` : comptes rendus d'analyses et documents patients) et les clés
  AES-GCM 256 non extractibles (`lib/offline/crypto.ts`) sont stockés dans IndexedDB
  (`lib/offline/idb.ts`, base `clinique-medicale-offline`). Repli `localStorage` pour les
  environnements sans IndexedDB (tests). Le périmètre session (utilisateur + clinique,
  `lib/offline/scope.ts`) est poussé par `components/shared/offline-session-bridge.tsx` ; en
  cas de changement de compte, les données du précédent utilisateur sont purgées
  (`lib/offline/purge.ts`). Journal de synchronisation persisté : `lib/offline/journal.ts`.
- File locale étendue : les formulaires enveloppés dans
  `components/shared/offline-form.tsx` (réception, médecin/consultation/dossier/rendez-vous,
  ordonnances/analyses avec `data-offline-op` pour les boutons brouillon/émission, catalogues,
  dépenses, paramètres, horaires, services, spécialités, médecins, congés, utilisateurs)
  enregistrent immédiatement leur soumission puis tentent la synchronisation via
  `POST /api/offline/reception`. L'action survit au rechargement/fermeture de l'onglet et est
  rejouée au retour d'Internet, au prochain affichage puis toutes les 15 secondes
  (`components/shared/offline-queue-sync.tsx`). Le serveur exécute les Server Actions
  correspondantes (`lib/offline/server-execute.ts`, catalogue `lib/offline/operations.ts`) avec
  un journal d'idempotence (`public.offline_sync_requests`). Les opérations nécessitant le
  réseau en direct (code PIN clinique, création/réinitialisation de mot de passe, publication
  de contenu, recherche globale, temps réel, PDF/téléchargements) restent en ligne.
- `components/shared/install-app-button.tsx` : bouton « Installer l'application » — déclenche
  l'installation native sur Android/Chrome/Edge, affiche un guide illustré sur iPhone/iPad
  (Safari : Partager → Sur l'écran d'accueil → Ajouter) et disparaît une fois l'application
  installée.
- Installation : Android via Chrome/Edge (menu ⋮ → Installer l'application) ; iPhone/iPad via
  Safari (Partager → Sur l'écran d'accueil → Ajouter). HTTPS obligatoire (assuré par Vercel).
- Mode sombre via `next-themes`, bascule dans l'en-tête public et les espaces connectés.
- Lien d'évitement « Aller au contenu principal », libellés ARIA sur les actions importantes.
- Titres `h1` sur les pages publiques et d'authentification, hiérarchie de titres cohérente.
- Erreurs de formulaire reliées aux champs via `aria-invalid` + `aria-describedby`.
- Navigation principale, mobile et de pied de page identifiée par `aria-label`.
- Audit automatisé `tests/e2e/accessibility.spec.ts` (axe-core, WCAG 2.1 A/AA) sur les pages
  publiques et d'authentification, exécuté avec `npm run test:e2e`.

## Scripts

```bash
npm run dev          # développement
npm run build        # build de production
npm run start        # serveur de production
npm run lint         # ESLint
npm run typecheck    # TypeScript (tsc --noEmit)
npm run format       # Prettier
npm test             # Vitest (unitaire)
npm run test:integration  # Vitest (intégration RLS + schéma, base réelle)
npm run test:e2e     # Playwright (E2E, accessibilité)
```

Exploitation et base de données :

```bash
npm run db:apply     # applique les migrations manquantes
npm run db:seed      # données de démonstration (idempotent)
npm run db:verify    # contrôle tables, RLS, fonctions, bucket
npm run db:audit     # audit sécurité & RLS (structure + comportement par rôle)
npm run db:backup    # sauvegarde pg_dump dans backups/
npm run db:restore   # restauration (RESTORE_CONFIRM=yes requis)
npm run check:keys   # vérifie les clés Supabase (anon / service_role)
npm run smoke        # parcours HTTP public + rôles sur un build local
```

## Documentation

- `docs/PHASE-0-CONCEPTION.md` — architecture, modèle de données, RLS, plan par phases.
- `docs/PHASE-7-DEPLOIEMENT.md` — déploiement Vercel/Supabase, cron, sauvegardes/restauration.
- `docs/PHASE-7-AUDIT-SECURITE.md` — résultats d'audit sécurité, RLS et performance.
- `docs/PHASE-7-RAPPORT.md` — rapport final de la Phase 7.

## Sécurité

- RLS activée sur toutes les tables exposées ; helpers `security definer` dans `public`.
- `service_role` utilisé uniquement côté serveur (`lib/supabase/admin.ts`).
- Documents médicaux dans un bucket privé, accès par URL signée.
- Rôles non auto-attribuables ; `profiles.is_active` non modifiable par l'utilisateur.
- En-têtes de sécurité et CSP configurés dans `next.config.ts`.
- Protection des routes via `proxy.ts` + vérification serveur dans les layouts + RLS.

## Structure

```
app/                 routes (public, auth, patient, médecin, réception, admin, api)
components/          UI shadcn, formulaires, layouts
lib/                 env, supabase, auth, permissions, validations, utils
supabase/            migrations, seed, config, templates email
types/               types TypeScript de la base
tests/               tests unitaires, intégration (Vitest) et E2E (Playwright)
docs/                conception (Phase 0)
```
