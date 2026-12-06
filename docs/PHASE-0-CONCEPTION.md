# PHASE 0 — ANALYSE ET CONCEPTION
## Plateforme de gestion médicale — Clinique (Sénégal)

> Document de conception. **Aucun code applicatif à ce stade.**
> À valider avant de démarrer la Phase 1.

---

## 0. Décisions issues des réponses

| Sujet | Décision |
|---|---|
| Identité clinique | Placeholders `[NOM_CLINIQUE]`, `[ADRESSE]` — à fournir avant Phase 2 |
| Ville / Pays | Dakar, Sénégal |
| Fuseau / Devise / Langue | `Africa/Dakar` / `XOF` (FCFA) / Français |
| Emplacement projet | `C:\Users\DELL\clinique-medicale` |
| Services externes | Aucun compte prêt → mode démo local + `.env.example` documenté |
| Paiements Wave / OM | Architecture prête, encaissement manuel d'abord, intégration réelle en phase dédiée |
| Données de démo | Oui, seed réaliste (médecins, services, créneaux, patients fictifs) |

### Hypothèses explicites (réversibles)

1. **H1** — Un seul établissement au lancement, mais modèle multi-tenant préparé via `clinic_id`/`clinic_settings` (extension future sans refonte).
2. **H2** — Un patient peut exister **sans compte** (créé à la réception) puis être rattaché à un compte plus tard via `patients.profile_id`.
3. **H3** — Les créneaux ne sont **pas matérialisés** en base : calcul dynamique + contrainte d'exclusion PostgreSQL pour la concurrence (voir §5).
4. **H4** — Le médecin ne voit que les dossiers des patients qui lui sont rattachés (rendez-vous ou consultation), pas l'intégralité de la base.
5. **H5** — L'administrateur gère la plateforme mais **n'a pas** d'accès médical complet automatique (moindre privilège).
6. **H6** — Emails transactionnels en mode `console/dev` tant que Resend n'est pas configuré ; aucune donnée médicale sensible dans les emails.
7. **H7** — Les montants sont stockés en **entiers XOF** (`bigint`, pas de décimales) pour éviter les erreurs d'arrondi.

---

## 1. Cahier des charges technique consolidé

### 1.1 Objectif
Un logiciel de gestion de clinique réellement opérationnel, couvrant le parcours complet :
site public → compte patient → rendez-vous → réception → consultation → ordonnance PDF → facture → paiement → documents → statistiques.

### 1.2 Portée fonctionnelle (modules)
1. Site public administrable (SEO, contenu, blog).
2. Authentification & utilisateurs (4 rôles, permissions serveur).
3. Espace patient (RDV, documents, factures, historique autorisé).
4. Espace médecin (agenda, dossier, consultation, ordonnance PDF).
5. Espace réception (planning, patients, file d'attente, encaissement).
6. Moteur de rendez-vous (disponibilités, anti-double-réservation).
7. Facturation & finances (paiements partiels, historique).
8. Administration (utilisateurs, services, tarifs, stats, audit).
9. Stockage documents privés + médias publics.
10. Notifications (in-app + email) et rappels planifiés.
11. PWA installable + mode sombre + accessibilité WCAG 2.2 AA.
12. i18n préparée (fr principal ; en/ar/wolof ultérieurs).

### 1.3 Contraintes non négociables
- TypeScript strict, **aucun `any`**, aucun TODO livré, aucun bouton mort.
- Validation **client ET serveur** (Zod partagé).
- Aucun secret exposé côté navigateur ; `service_role` uniquement serveur.
- RLS activée sur **toutes** les tables exposées.
- Aucune opération métier (paiement, rôle, statut) validée côté client seul.
- Performance mobile-first, connexion lente tolérée (pagination serveur, skeletons, états vides/erreur).

### 1.4 Versions cibles
> À figer exactement en Phase 1 après vérification des registres (npm) et compatibilité mutuelle. Cible de départ :

| Couche | Techno |
|---|---|
| Framework | Next.js 15.x (App Router, Server Components par défaut) |
| UI | React 19.x, Tailwind CSS, shadcn/ui, lucide-react |
| Langage | TypeScript 5.x strict |
| Formulaires | React Hook Form + Zod (résolveur) |
| Data client | TanStack Query (uniquement sync/cache ciblé) |
| Backend/DB | Supabase (Postgres, Auth, RLS, Realtime, Storage) |
| Emails | Resend |
| Médias publics | Cloudinary (uploads signés) |
| PDF | Bibliothèque serveur validée en Phase 4 (candidat : `@react-pdf/renderer`) |
| Tests | Vitest, Playwright |
| Qualité | ESLint (flat config), Prettier, `tsc --noEmit` |

---

## 2. Architecture générale

### 2.1 Style
Architecture **modulaire en couches**, orientée domaine, adaptée à Next.js App Router :

```
Presentation  →  Application  →  Domaine  →  Données
(routes/UI)      (actions/        (types,       (Supabase +
                  services)        schémas,      Storage)
                                   permissions)
```

- **Presentation** : route groups par rôle, Server Components par défaut, Client Components isolés.
- **Application** : Server Actions + Route Handlers → appellent des *services* (`lib/services/*`). Aucun accès direct Supabase depuis les composants.
- **Domaine** : types, schémas Zod, matrice de permissions, règles métier pures (testables).
- **Données** : client Supabase serveur (`@supabase/ssr`), RLS + fonctions SQL comme dernier rempart.

### 2.2 Choix techniques structurants

| Décision | Justification |
|---|---|
| Server Actions pour mutations internes | Moins de surface API, validation serveur naturelle |
| Route Handlers pour webhooks, uploads signés, cron | Nécessitent des endpoints bruts / publics |
| Service layer (`lib/services`) | Réutilisable, testable, sort la logique des composants |
| RLS + helpers `security definer` | Défense en profondeur, indépendante de l'UI |
| Contrainte d'exclusion Postgres sur RDV | Garantit l'anti-double-réservation au niveau DB |
| Créneaux calculés (non stockés) | Pas de données périmées ; source de vérité unique |
| `patients` séparé des `profiles` | Patient sans compte possible ; identité médicale persistante |
| Montants en entiers XOF | Pas d'arrondi flottant, audit financier fiable |
| Audit append-only | Traçabilité médicale/légale, anti-falsification |
| Cloudinary public vs Supabase Storage privé | Séparation stricte médias publics / documents médicaux |

### 2.3 Règle de séparation clé
**Le client ne décide jamais d'une autorisation ni d'un statut métier.**
Tout contrôle de rôle/permission/état est re-vérifié dans le service serveur **et** par RLS.

---

## 3. Diagramme d'architecture

```
                         ┌──────────────────────────────────────────┐
                         │              Navigateur / PWA             │
                         │  Public · Patient · Médecin · Réception   │
                         │              · Admin                      │
                         └───────────────┬──────────────────────────┘
                                         │ HTTPS
                         ┌───────────────▼──────────────────────────┐
                         │           Next.js (Vercel)                │
                         │  ┌────────────────────────────────────┐   │
                         │  │ App Router (route groups par rôle)  │   │
                         │  │  Server Components / Server Actions │   │
                         │  └───────────────┬────────────────────┘   │
                         │                  │                        │
                         │  ┌───────────────▼────────────────────┐   │
                         │  │ Middleware: session + rôle + headers│   │
                         │  └───────────────┬────────────────────┘   │
                         │                  │                        │
                         │  ┌───────────────▼────────────────────┐   │
                         │  │ Service layer (lib/services)        │   │
                         │  │  domaine + validations Zod          │   │
                         │  └───┬───────────┬───────────┬────────┘   │
                         └──────┼───────────┼───────────┼────────────┘
                                │           │           │
                  ┌─────────────▼──┐  ┌─────▼──────┐  ┌─▼───────────────┐
                  │  Supabase      │  │  Resend    │  │  Cloudinary     │
                  │  Postgres+RLS  │  │  (emails)  │  │  (médias publics)│
                  │  Auth          │  └────────────┘  └─────────────────┘
                  │  Storage privé │
                  │  Realtime      │        ┌──────────────────────┐
                  │  Cron/Edge fn  │───────▶│ Wave / Orange Money  │
                  └────────────────┘        │ (phase ultérieure)   │
                                            └──────────────────────┘
```

Flux serveur unique : **Composant → Server Action → Service → Supabase(RLS)**.
Aucun composant client ne parle directement à Postgres.

---

## 4. Modèle de données complet

> Conventions globales :
> - PK `id uuid default gen_random_uuid()`.
> - `created_at timestamptz default now()`, `updated_at timestamptz` (trigger).
> - Suppression logique `deleted_at timestamptz` pour entités métier sensibles.
> - FK avec `ON DELETE RESTRICT` par défaut (protéger l'historique), `ON DELETE CASCADE` uniquement pour tables filles sans valeur légale propre (items, préférences).
> - Enums PostgreSQL dédiés.
> - Montants : `bigint` en XOF entiers.
> - Dates techniques : `timestamptz` (UTC stocké), conversion `Africa/Dakar` à l'affichage.

### 4.1 Identité & accès

**profiles** — compte applicatif (lié à `auth.users`)
- `id uuid PK` (= auth.users.id)
- `first_name`, `last_name` (text, not null)
- `email citext unique`, `phone text` (format +221)
- `avatar_url text`, `locale text default 'fr'`, `timezone default 'Africa/Dakar'`
- `is_active boolean default true`
- `created_at`, `updated_at`, `deleted_at`
- Index : `email`, `phone`

**user_roles** — attribution des rôles (jamais auto-attribuable)
- `id uuid PK`, `user_id uuid FK profiles`
- `role user_role_enum('patient','doctor','receptionist','admin')`
- `is_active boolean default true`, `granted_by uuid FK profiles`, `created_at`
- `UNIQUE(user_id, role)`
- RLS : lecture propre rôle ; écriture admin uniquement (via RPC serveur)

**patients** — identité administrative/médicale
- `id uuid PK`, `profile_id uuid FK profiles UNIQUE NULL` (compte optionnel)
- `patient_number text UNIQUE NOT NULL` (généré, ex. `PAT-2026-000123`)
- `first_name`, `last_name`, `date_of_birth date`, `sex sex_enum('M','F','other','unknown')`
- `phone`, `email`, `address`
- `emergency_contact_name`, `emergency_contact_phone`
- `created_by uuid FK profiles`, `created_at`, `updated_at`, `deleted_at`
- Index : `patient_number`, `lower(last_name)`, `phone`

**doctors**
- `id uuid PK`, `profile_id uuid FK profiles UNIQUE NOT NULL`
- `doctor_number text UNIQUE NOT NULL`
- `primary_specialty_id uuid FK medical_specialties`
- `bio text`, `consultation_duration_minutes int default 30`
- `is_active bool default true`, `created_at`, `updated_at`

**receptionists**
- `id uuid PK`, `profile_id uuid FK profiles UNIQUE NOT NULL`
- `employee_number text UNIQUE`, `is_active bool default true`, `created_at`, `updated_at`

> Justification : `receptionists` porte des métadonnées RH ; l'autorisation réelle reste `user_roles`.

### 4.2 Clinique & offres

**clinic_settings** (singleton)
- `id uuid PK`, `name`, `legal_name`, `address`, `city`, `country default 'SN'`
- `phone`, `email`, `timezone default 'Africa/Dakar'`, `currency default 'XOF'`
- `logo_url`, `primary_color`, `updated_at`

**clinic_hours**
- `id uuid PK`, `day_of_week smallint 0..6`, `open_time time`, `close_time time`
- `is_closed bool default false`, `UNIQUE(day_of_week)`
- `CHECK (open_time < close_time)`

**medical_specialties**
- `id, name, slug UNIQUE, description, icon, is_active, sort_order`

**services**
- `id, name, slug UNIQUE, description, specialty_id FK NULL`
- `price_xof bigint NOT NULL CHECK (>=0)`, `duration_minutes int CHECK(>0)`
- `image_url`, `is_active`, `sort_order`, `created_at`, `updated_at`

**doctor_services** (N-N)
- `doctor_id FK`, `service_id FK`, PK composite

### 4.3 Planification

**doctor_schedules**
- `id, doctor_id FK`, `day_of_week smallint 0..6`
- `start_time`, `end_time`, `break_start NULL`, `break_end NULL`
- `slot_minutes int default 30`
- `effective_from date`, `effective_to date NULL`, `is_active bool`
- `CHECK (start_time < end_time)`

**doctor_leaves**
- `id, doctor_id FK`, `type leave_enum('leave','absence','training')`
- `start_date date`, `end_date date`, `reason`, `status leave_status_enum('pending','approved','rejected')`
- `CHECK (start_date <= end_date)`

**blocked_slots**
- `id, doctor_id FK`, `start_at timestamptz`, `end_at timestamptz`, `reason`
- `created_by FK profiles`, `created_at`, `CHECK (start_at < end_at)`

> Pas de table `appointment_slots` : les créneaux sont calculés (H3).

### 4.4 Rendez-vous

**appointments**
- `id uuid PK`
- `patient_id FK patients`, `doctor_id FK doctors`, `service_id FK services NULL`
- `starts_at timestamptz`, `ends_at timestamptz`
- `status appointment_status_enum('pending','confirmed','checked_in','in_consultation','completed','cancelled','no_show')`
- `reason text` (motif), `notes_admin text`
- `cancelled_reason`, `cancelled_by`, `created_by`
- `created_at`, `updated_at`, `deleted_at`
- `CHECK (starts_at < ends_at)`
- **Index** : `(doctor_id, starts_at)`, `(patient_id, starts_at)`, `status`
- **Contrainte d'exclusion (anti-chevauchement)** :
  ```sql
  ALTER TABLE appointments ADD CONSTRAINT no_overlap_per_doctor
    EXCLUDE USING gist (
      doctor_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    ) WHERE (status NOT IN ('cancelled','no_show'));
  ```
- ID de créneau\_courant : statuts `pending` bloquent aussi le créneau (pas de double réservation en attente).

**appointment_status_history**
- `id, appointment_id FK ON DELETE CASCADE`, `from_status`, `to_status`
- `changed_by FK profiles`, `reason`, `created_at`

### 4.5 Dossier médical

**patient_medical_records** (fiche maîtresse, 1–1)
- `id, patient_id UNIQUE FK`, `blood_type`, `chronic_conditions text`
- `surgical_history`, `family_history`, `notes text`
- `updated_by`, `created_at`, `updated_at`

**medical_consultations**
- `id, patient_id FK`, `doctor_id FK`, `appointment_id FK NULL UNIQUE`
- `consultation_date timestamptz default now()`
- `chief_complaint`, `symptoms`, `observations`
- `vital_signs jsonb` (TA, temp, poids, taille, pouls…)
- `diagnosis_summary`, `treatment_plan`, `recommendations`
- `follow_up_date date NULL`
- `status consultation_status_enum('draft','finalized','amended')`
- `finalized_at`, `finalized_by`, `created_at`, `updated_at`
- Règle : une consultation `finalized` n'est modifiable que via **amendement tracé** (voir `consultation_amendments`).

**consultation_amendments**
- `id, consultation_id FK`, `changed_by FK`, `reason text NOT NULL`
- `previous_snapshot jsonb`, `new_snapshot jsonb`, `created_at`

**medical_notes**
- `id, consultation_id FK`, `patient_id FK`, `author_id FK profiles`
- `type note_enum('observation','follow_up','internal')`, `content text`, `is_private bool`
- `created_at`, `updated_at`

**diagnoses**
- `id, consultation_id FK`, `patient_id FK`, `icd10_code NULL`, `label`, `description`
- `type diag_enum('primary','secondary')`, `created_at`

**allergies**
- `id, patient_id FK`, `allergen`, `reaction`, `severity allergy_severity_enum('mild','moderate','severe')`
- `noted_by`, `is_active bool`, `created_at`

**prescriptions**
- `id, consultation_id FK`, `patient_id FK`, `doctor_id FK`
- `prescription_number UNIQUE`, `issued_at timestamptz`, `status rx_status_enum('draft','issued','cancelled')`
- `pdf_path text` (bucket privé), `created_at`
- Règle : génération possible seulement après consultation `finalized`, par le médecin auteur (ou admin habilité), jamais auto.

**prescription_items**
- `id, prescription_id FK ON DELETE CASCADE`, `medication_name`, `dosage`, `frequency`, `duration`, `instructions`, `sort_order`

### 4.6 Documents

**medical_documents**
- `id, patient_id FK`, `consultation_id FK NULL`, `uploaded_by FK`
- `category doc_enum('prescription','lab_result','report','imaging','admin')`
- `file_path text` (bucket **privé**), `mime_type`, `size_bytes bigint`, `original_name`, `sha256`
- `is_confidential bool default true`, `created_at`, `deleted_at`
- Accès uniquement via **URL signée** courte durée + vérif RLS.

### 4.7 Finance

**invoices**
- `id, invoice_number UNIQUE`, `patient_id FK`, `doctor_id FK NULL`, `consultation_id FK NULL`
- `status invoice_status_enum('unpaid','partially_paid','paid','cancelled','refunded')`
- `subtotal_xof bigint`, `discount_xof bigint default 0`, `total_xof bigint`
- `amount_paid_xof bigint default 0`
- `balance_xof bigint GENERATED ALWAYS AS (total_xof - amount_paid_xof) STORED`
- `issued_at`, `due_at NULL`, `created_by`, `created_at`, `updated_at`
- `CHECK (total_xof >= 0 AND amount_paid_xof >= 0)`

**invoice_items**
- `id, invoice_id FK ON DELETE CASCADE`, `service_id FK NULL`
- `description`, `quantity int`, `unit_price_xof bigint`
- `line_total_xof bigint GENERATED ALWAYS AS (quantity * unit_price_xof) STORED`

**payments**
- `id, invoice_id FK`, `patient_id FK`, `amount_xof bigint CHECK(>0)`
- `method payment_method_enum('cash','wave','orange_money','other')`
- `status payment_status_enum('pending','confirmed','failed','refunded')`
- `reference`, `paid_at`, `recorded_by`, `notes`, `created_at`

**payment_transactions** (événements passerelle — phase paiement)
- `id, payment_id FK`, `provider text`, `provider_ref text`, `amount_xof`
- `status text`, `signature_verified bool default false`, `raw_payload jsonb`, `created_at`
- `UNIQUE(provider, provider_ref)` (anti-doublon)

**refunds**
- `id, payment_id FK`, `invoice_id FK`, `amount_xof`, `reason`, `processed_by`, `created_at`

> Cohérence finance : `invoices.amount_paid_xof` recalculé par trigger à partir des `payments` **confirmés** ; jamais par le client.

### 4.8 Communication & audit

**notifications**
- `id, user_id FK profiles`, `type`, `title`, `body`, `link`
- `is_read bool default false`, `read_at`, `created_at`
- Index `(user_id, is_read, created_at desc)`

**notification_preferences**
- `id, user_id FK UNIQUE`, `email_enabled bool`, `inapp_enabled bool`
- `reminder_hours_before int default 24`, `created_at`, `updated_at`

**notification_outbox** (fiabilité/retries emails)
- `id, channel`, `to_address`, `template`, `payload jsonb`
- `status outbox_status_enum('queued','sent','failed')`, `attempts int default 0`
- `last_error`, `scheduled_for`, `sent_at`, `created_at`

**audit_logs** (append-only, pas d'UPDATE/DELETE)
- `id, actor_id FK profiles NULL`, `actor_role text`
- `action text`, `entity_type text`, `entity_id uuid`
- `ip inet`, `user_agent text`, `metadata jsonb`, `created_at`
- Index `(entity_type, entity_id)`, `(actor_id, created_at desc)`

**consent_records**
- `id, patient_id FK`, `consent_type`, `version`, `granted bool`
- `granted_at`, `revoked_at`, `ip`, `created_at`

### 4.9 Contenu public

**public_pages** — `id, slug UNIQUE, title, content jsonb, seo_title, seo_description, og_image, status, updated_by, updated_at`
**blog_posts** — `id, slug UNIQUE, title, excerpt, content, cover_url, author_id, status, published_at, seo_*`
**contact_messages** — `id, name, email, phone, subject, message, status, created_at`

### 4.10 Index & contraintes transverses (résumé)
- Toutes les FK indexées.
- Index composites sur les requêtes chaudes : agenda `(doctor_id, starts_at)`, file d'attente `(status, starts_at)`, factures `(patient_id, status)`, documents `(patient_id, category)`.
- `citext` pour emails.
- `btree_gist` + `EXCLUDE` pour les rendez-vous.
- Triggers : `updated_at`, recalcul `amount_paid_xof`, génération `patient_number`/`invoice_number`/`prescription_number` (séquences annuelles), audit de changements sensibles.

---

## 5. Diagramme ER (Mermaid)

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    profiles ||--o| patients : "compte patient"
    profiles ||--o| doctors : "compte médecin"
    profiles ||--o| receptionists : "compte réception"

    medical_specialties ||--o{ doctors : "spécialité"
    medical_specialties ||--o{ services : regroupe

    doctors ||--o{ doctor_services : propose
    services ||--o{ doctor_services : "offert par"
    services ||--o{ invoice_items : facture
    services ||--o{ appointments : concerne

    doctors ||--o{ doctor_schedules : planifie
    doctors ||--o{ doctor_leaves : absences
    doctors ||--o{ blocked_slots : bloque
    doctors ||--o{ appointments : recoit
    doctors ||--o{ medical_consultations : mene

    patients ||--o| patient_medical_records : fiche
    patients ||--o{ appointments : prend
    patients ||--o{ medical_consultations : concerne
    patients ||--o{ allergens_note : ""
    patients ||--o{ allergies : a
    patients ||--o{ medical_documents : possede
    patients ||--o{ prescriptions : recoit
    patients ||--o{ invoices : doit
    patients ||--o{ payments : paie
    patients ||--o{ consent_records : consent

    appointments ||--o{ appointment_status_history : historise
    appointments ||--o| medical_consultations : genere

    medical_consultations ||--o{ medical_notes : contient
    medical_consultations ||--o{ diagnoses : etablit
    medical_consultations ||--o{ consultation_amendments : corrige
    medical_consultations ||--o{ prescriptions : produit
    medical_consultations ||--o{ medical_documents : joint

    prescriptions ||--o{ prescription_items : compose

    invoices ||--o{ invoice_items : detaille
    invoices ||--o{ payments : regle
    payments ||--o{ payment_transactions : trace
    payments ||--o{ refunds : rembourse

    profiles ||--o{ notifications : recoit
    profiles ||--o| notification_preferences : configure
    profiles ||--o{ audit_logs : "agit"
```

> `allergens_note` est un artefact de lisibilité du diagramme ; la relation réelle est `patients → allergies`.

---

## 6. Matrice rôles / permissions

Légende : **O** = oui (dans son périmètre) · **N** = non · **P** = partiel/conditionnel.

| Capacité | Patient | Médecin | Réception | Admin |
|---|---|---|---|---|
| Voir ses propres RDV | O | N | O (tous) | O |
| Créer un RDV | O (demande) | P (ses patients) | O | O |
| Confirmer/annuler RDV | P (annuler selon règle) | P (siens) | O | O |
| Voir file d'attente | N | O (ses patients) | O | O |
| Lire dossier médical | P (autorisé) | P (ses patients) | N | N (sauf habilitation) |
| Écrire consultation | N | O (auteur) | N | N |
| Finaliser consultation | N | O | N | N |
| Amender consultation finalisée | N | O (tracé) | N | N |
| Créer ordonnance | N | O | N | N |
| Télécharger document patient | P (les siens) | P (ses patients) | P (admin only) | P (admin only) |
| Uploader document médical | N | O | P (catégorie admin) | P |
| Créer facture | N | N | O | O |
| Enregistrer paiement | N | N | O | O |
| Voir statistiques financières | N | P (son activité) | P (jour) | O |
| Gérer utilisateurs/rôles | N | N | N | O |
| Gérer services/tarifs/horaires | N | N | N | O |
| Gérer contenu public | N | N | N | O |
| Consulter audit logs | N | N | N | O |
| Désactiver un compte | N | N | N | O |

**Règles absolues**
1. Aucun utilisateur ne s'attribue un rôle : attribution via RPC serveur `assign_role` réservée admin.
2. Le rôle transmis par le client n'est jamais une preuve : vérification côté serveur + RLS.
3. Un patient ne lit que `patient_id = current_patient_id()`.
4. Un médecin ne lit que les patients ayant une relation (RDV/consultation) avec lui.
5. La réception n'a **jamais** accès aux notes médicales/diagnostics.

---

## 7. Stratégie de sécurité et RLS

### 7.1 Authentification
- Supabase Auth (email + mot de passe), vérification email obligatoire, reset mot de passe.
- Sessions gérées par `@supabase/ssr` (cookies httpOnly), rafraîchies côté serveur.
- Compte désactivé (`profiles.is_active = false`) → refus à chaque requête (helper + middleware).
- Rate limiting sur login/reset/inscription (compteur DB ou Upstash si dispo).

### 7.2 Fonctions d'aide RLS (`security definer`, `search_path` figé)
```sql
public.has_role(role text) returns boolean
public.is_active_user() returns boolean
public.current_patient_id() returns uuid
public.current_doctor_id() returns uuid
public.can_access_patient(patient_id uuid) returns boolean
public.is_staff() returns boolean
```
Toutes vérifient `is_active` et s'appuient sur `auth.uid()`.

### 7.3 Politiques RLS (résumé par table)

| Table | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| `profiles` | soi-même ; staff selon besoin ; admin | soi-même (champs limités) ; admin |
| `user_roles` | soi (lecture) ; admin | admin via RPC uniquement |
| `patients` | patient soi ; médecin si `can_access_patient` ; réception/admin (admin seulement) | réception+ ; médecin (champs médicaux via tables dédiées) |
| `doctors`/`receptionists` | staff + public (champs publics des médecins via vue) | admin |
| `services`/`specialties`/`clinic_*` | public (actifs) + staff | admin |
| `doctor_schedules/leaves/blocked_slots` | médecin soi ; réception/admin | médecin soi ; admin |
| `appointments` | patient soi ; médecin siens ; réception/admin | patient (création/annulation règles) ; médecin siens ; réception/admin |
| `appointment_status_history` | comme `appointments` | insertion via trigger/service uniquement |
| `patient_medical_records/consultations/notes/diagnoses/allergies/prescriptions` | médecin si `can_access_patient` ; patient (sous-ensemble autorisé) | médecin auteur ; jamais patient ; réception = N |
| `medical_documents` | médecin si `can_access_patient` ; patient si sien + non confidentiel bloqué côté serveur | médecin ; réception (catégorie admin) |
| `invoices/invoice_items/payments/refunds` | patient soi (lecture) ; réception/admin | réception/admin (service) |
| `payment_transactions` | serveur/admin | service (webhook) seulement |
| `notifications` | soi | soi (marquer lu) ; service |
| `audit_logs` | admin | insertion service ; **jamais** update/delete |
| `consent_records` | patient soi ; staff | patient ; service |
| `public_pages/blog_posts/contact_messages` | public (publiés) ; admin (tous) | admin (contenu) ; public (contact insert) |

Toutes les tables listées ont `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` **et** `FORCE ROW LEVEL SECURITY` sur les tables sensibles.

### 7.4 Stockage
- Bucket **privé** `medical-documents` (ordonnances, analyses, comptes rendus).
- Accès exclusivement par **URL signée** générée côté serveur après vérif `can_access_patient` + `is_confidential`.
- Validation MIME + taille (ex. 20 Mo) + extension, nom de fichier régénéré (UUID), hash SHA-256.
- Bucket public : aucun document médical. Médias publics via Cloudinary signé serveur (`f_auto`, `q_auto`).

### 7.5 Journal d'audit
Événements tracés : connexion/déconnexion, accès dossier, création/modif dossier & consultation, création/modif ordonnance, téléchargement document, création/modif/annulation RDV, paiement/remboursement, changement de rôle/permission.
→ `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `ip`, `user_agent`, `metadata`, `created_at`.
Protection : append-only (pas de policy UPDATE/DELETE), données médicales non dupliquées dans `metadata`.

### 7.6 Protections applicatives
- Validation Zod serveur systématique (mêmes schémas que client).
- En-têtes : CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (via `next.config` + middleware).
- Anti-XSS : React échappe ; contenu riche du site public assaini (sanitizer serveur).
- CSRF : protections natives des Server Actions + vérification d'origine sur Route Handlers sensibles.
- Messages d'erreur génériques côté UI ; détails uniquement en logs serveur.
- Secrets : uniquement `NEXT_PUBLIC_*` pour le public ; `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `CLOUDINARY_SECRET` strictement serveur.

### 7.7 Conformité (loi SN 2008-12 / CDP)
- Registre des finalités, information des personnes, consentement tracé (`consent_records`).
- Droit d'accès/rectification via procédure admin (export/édition).
- Conservation & traçabilité (audit), minimisation des données.
- **Avertissement** : conformité juridique réelle à valider par un professionnel ; le logiciel fournit les mécanismes, pas une certification.

---

## 8. Arborescence complète du projet

```
clinique-medicale/
├─ app/
│  ├─ (public)/
│  │  ├─ page.tsx
│  │  ├─ services/page.tsx
│  │  ├─ services/[slug]/page.tsx
│  │  ├─ specialites/page.tsx
│  │  ├─ equipe/page.tsx
│  │  ├─ tarifs/page.tsx
│  │  ├─ contact/page.tsx
│  │  ├─ faq/page.tsx
│  │  ├─ blog/page.tsx
│  │  ├─ blog/[slug]/page.tsx
│  │  ├─ rendez-vous/page.tsx
│  │  ├─ mentions-legales/page.tsx
│  │  ├─ confidentialite/page.tsx
│  │  ├─ cgu/page.tsx
│  │  └─ layout.tsx
│  ├─ (auth)/
│  │  ├─ connexion/page.tsx
│  │  ├─ inscription/page.tsx
│  │  ├─ mot-de-passe-oublie/page.tsx
│  │  ├─ reinitialiser-mot-de-passe/page.tsx
│  │  ├─ verifier-email/page.tsx
│  │  └─ layout.tsx
│  ├─ (patient)/
│  │  ├─ patient/
│  │  │  ├─ page.tsx
│  │  │  ├─ rendez-vous/page.tsx
│  │  │  ├─ rendez-vous/nouveau/page.tsx
│  │  │  ├─ documents/page.tsx
│  │  │  ├─ factures/page.tsx
│  │  │  ├─ historique/page.tsx
│  │  │  └─ profil/page.tsx
│  │  └─ layout.tsx
│  ├─ (doctor)/
│  │  ├─ medecin/
│  │  │  ├─ page.tsx
│  │  │  ├─ agenda/page.tsx
│  │  │  ├─ rendez-vous/[id]/page.tsx
│  │  │  ├─ patients/page.tsx
│  │  │  ├─ patients/[id]/page.tsx
│  │  │  ├─ consultations/[id]/page.tsx
│  │  │  ├─ ordonnances/[id]/page.tsx
│  │  │  ├─ disponibilites/page.tsx
│  │  │  └─ conges/page.tsx
│  │  └─ layout.tsx
│  ├─ (reception)/
│  │  ├─ reception/
│  │  │  ├─ page.tsx
│  │  │  ├─ planning/page.tsx
│  │  │  ├─ patients/page.tsx
│  │  │  ├─ patients/nouveau/page.tsx
│  │  │  ├─ patients/[id]/page.tsx
│  │  │  ├─ rendez-vous/nouveau/page.tsx
│  │  │  ├─ file-attente/page.tsx
│  │  │  ├─ facturation/page.tsx
│  │  │  └─ paiements/page.tsx
│  │  └─ layout.tsx
│  ├─ (admin)/
│  │  ├─ admin/
│  │  │  ├─ page.tsx
│  │  │  ├─ utilisateurs/page.tsx
│  │  │  ├─ medecins/page.tsx
│  │  │  ├─ services/page.tsx
│  │  │  ├─ specialites/page.tsx
│  │  │  ├─ tarifs/page.tsx
│  │  │  ├─ horaires/page.tsx
│  │  │  ├─ conges/page.tsx
│  │  │  ├─ salles/page.tsx
│  │  │  ├─ rendez-vous/page.tsx
│  │  │  ├─ factures/page.tsx
│  │  │  ├─ paiements/page.tsx
│  │  │  ├─ notifications/page.tsx
│  │  │  ├─ contenu/page.tsx
│  │  │  ├─ statistiques/page.tsx
│  │  │  ├─ audit/page.tsx
│  │  │  └─ parametres/page.tsx
│  │  └─ layout.tsx
│  ├─ api/
│  │  ├─ auth/callback/route.ts
│  │  ├─ health/route.ts
│  │  ├─ uploads/sign/route.ts
│  │  ├─ payments/webhook/route.ts
│  │  └─ cron/reminders/route.ts
│  ├─ globals.css
│  ├─ layout.tsx
│  ├─ not-found.tsx
│  ├─ error.tsx
│  └─ loading.tsx
├─ components/
│  ├─ ui/                 # shadcn/ui
│  ├─ shared/             # skeletons, empty-state, error-state, pagination
│  ├─ layout/             # sidebars, topbar, nav par rôle
│  ├─ forms/
│  ├─ dashboard/
│  ├─ appointments/
│  ├─ patients/
│  ├─ medical/
│  ├─ billing/
│  └─ notifications/
├─ lib/
│  ├─ supabase/           # client server/browser/admin
│  ├─ auth/               # session, guards
│  ├─ security/           # rate-limit, headers, audit helpers
│  ├─ validations/        # (ou schemas/)
│  ├─ services/           # logique métier serveur
│  ├─ permissions/        # matrice + guards
│  ├─ utils/              # dates, XOF, téléphone
│  ├─ email/
│  └─ cloudinary/
├─ hooks/
├─ types/
│  └─ supabase.ts         # généré depuis le schéma réel
├─ schemas/               # Zod partagés
├─ supabase/
│  ├─ migrations/
│  ├─ seed.sql
│  └─ config.toml
├─ public/
│  ├─ icons/
│  └─ images/
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ e2e/
├─ docs/
│  └─ PHASE-0-CONCEPTION.md
├─ package.json
├─ tsconfig.json
├─ next.config.ts
├─ eslint.config.mjs
├─ .prettierrc
├─ .env.example
├─ README.md
└─ vercel.json
```

---

## 9. Cartographie des routes

| Groupe | Route | Accès |
|---|---|---|
| Public | `/`, `/services`, `/services/[slug]`, `/specialites`, `/equipe`, `/tarifs`, `/contact`, `/faq`, `/blog`, `/blog/[slug]`, `/mentions-legales`, `/confidentialite`, `/cgu` | Anonyme |
| Public | `/rendez-vous` | Anonyme (redirige vers connexion pour finaliser) |
| Auth | `/connexion`, `/inscription`, `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe`, `/verifier-email` | Anonyme |
| Patient | `/patient`, `/patient/rendez-vous`, `/patient/rendez-vous/nouveau`, `/patient/documents`, `/patient/factures`, `/patient/historique`, `/patient/profil` | `patient` |
| Médecin | `/medecin`, `/medecin/agenda`, `/medecin/rendez-vous/[id]`, `/medecin/patients`, `/medecin/patients/[id]`, `/medecin/consultations/[id]`, `/medecin/ordonnances/[id]`, `/medecin/disponibilites`, `/medecin/conges` | `doctor` |
| Réception | `/reception`, `/reception/planning`, `/reception/patients`, `/reception/patients/nouveau`, `/reception/patients/[id]`, `/reception/rendez-vous/nouveau`, `/reception/file-attente`, `/reception/facturation`, `/reception/paiements` | `receptionist` |
| Admin | `/admin`, `/admin/utilisateurs`, `/admin/medecins`, `/admin/services`, `/admin/specialites`, `/admin/tarifs`, `/admin/horaires`, `/admin/conges`, `/admin/salles`, `/admin/rendez-vous`, `/admin/factures`, `/admin/paiements`, `/admin/notifications`, `/admin/contenu`, `/admin/statistiques`, `/admin/audit`, `/admin/parametres` | `admin` |
| API | `/api/auth/callback`, `/api/health`, `/api/uploads/sign`, `/api/payments/webhook`, `/api/cron/reminders` | Public/signé/service |

**Protection** : middleware par préfixe de groupe + re-validation du rôle dans chaque layout serveur + RLS en dernier ressort. Un accès direct par URL ou UUID ne contourne jamais les permissions.

---

## 10. Plan de développement par phases

| Phase | Contenu | Sortie |
|---|---|---|
| **0** | Analyse, architecture, modèle de données, RLS, routes, risques, checklist | Ce document — **validation requise** |
| **1** | Init projet, Next/TS/Tailwind/shadcn, Supabase, migrations complètes, RLS, auth, rôles, middleware, layout global, erreurs | Fondations sécurisées + build OK |
| **2** | Site public complet (pages, contenu admin, SEO, Cloudinary, responsive) | Site public opérationnel |
| **3** | Rendez-vous + espace patient (disponibilités, anti-double, documents, notifications) | Parcours patient fonctionnel |
| **4** | Espace médecin (agenda, dossier, consultations, diagnostics, ordonnances PDF, audit accès) | Parcours consultation opérationnel |
| **5** | Réception + facturation + admin (planning, file d'attente, paiements, stats, exports, audit) | Parcours clinique complet |
| **6** | PWA, service worker, emails Resend, rappels cron, Realtime, mode sombre, WCAG, i18n | Expérience production-like |
| **7** | Tests unitaires/intégration/E2E, audits sécurité/RLS/perf, déploiement Vercel/Supabase, backups, docs | Prêt production (sous réserve des validations) |

Chaque phase se termine par un **rapport** (cf. §12) et **attend « CONTINUE »**.

---

## 11. Risques techniques et solutions

| Risque | Impact | Solution |
|---|---|---|
| Double réservation concurrente | Critique | `EXCLUDE USING gist` sur `appointments` + transaction serveur |
| Fuite de données médicales (RLS mal écrite) | Critique | Helpers testés, tests RLS dédiés, revue policy par table |
| `service_role` exposé au client | Critique | Import serveur uniquement, lint/CI interdisant le client admin, `.env` server-only |
| Divergence types TS ↔ schéma DB | Élevé | Génération `types/supabase.ts` après migrations |
| Incohérence financière (montants) | Élevé | Entiers XOF, recalcul `amount_paid` par trigger, transactions |
| Documents privés exposés | Critique | Bucket privé, URLs signées, jamais de bucket public médical |
| Versions incompatibles (Next/Tailwind/shadcn) | Moyen | Vérification registre + `npm ls` en Phase 1, versions figées |
| Performance mobile lent | Moyen | Pagination serveur, index, skeletons, cache contrôlé, pas de N+1 |
| Emails en échec silencieux | Moyen | `notification_outbox` + retries + logs |
| Génération PDF bloquante | Moyen | Rendu serveur + stockage privé + lien signé |
| Cron non fiable | Moyen | Endpoint protégé déclenché par Vercel Cron, idempotent |
| Conformité CDP incomplète | Élevé (juridique) | Traçabilité + procédures + validation juridique externe |
| Médecin accède à trop de dossiers | Élevé | `can_access_patient` strict (relation RDV/consultation) |
| Conflit de fuseau horaire | Moyen | `timestamptz` UTC + conversion unique à l'affichage |
| Dépendances inventées | Moyen | Vérification doc officielle avant installation |

---

## 12. Checklist de validation

### Phase 0 (à valider maintenant)
- [ ] Cahier des charges consolidé approuvé
- [ ] Architecture et séparation des couches approuvées
- [ ] Choix « créneaux calculés + EXCLUDE » approuvé
- [ ] Séparation `profiles` / `patients` approuvée
- [ ] Matrice rôles/permissions approuvée
- [ ] Stratégie RLS et stockage approuvée
- [ ] Arborescence et routes approuvées
- [ ] Hypothèses H1–H7 acceptées
- [ ] Nom/adresse de la clinique à fournir avant Phase 2

### Critères par phase (rappel, à chaque rapport)
- [ ] Build Next.js réussi · [ ] `tsc --noEmit` sans erreur · [ ] ESLint sans erreur bloquante
- [ ] RLS vérifiée · [ ] Aucun secret exposé · [ ] États chargement/erreur/vide présents
- [ ] Responsive vérifié · [ ] Formulaires validés serveur · [ ] Tests réels exécutés

---

## 13. Rapport de fin de Phase 0 (format)

1. **Phase terminée** : analyse & conception.
2. **Livrables** : ce document.
3. **Fichiers créés** : `docs/PHASE-0-CONCEPTION.md`.
4. **Tests exécutés** : aucun (phase de conception, pas de code).
5. **Décisions clés** : voir §0, §2.2, §5.
6. **Points nécessitant votre intervention** :
   - Valider ce document (« CONTINUE » pour Phase 1).
   - Fournir `[NOM_CLINIQUE]` et `[ADRESSE]` (sinon placeholders en Phase 1, à remplacer avant Phase 2).
   - Confirmer les hypothèses H1–H7.
7. **Statut** : conception **terminée**, code **non commencé**, **bloqué en attente de votre validation**.

> Arrêt Phase 0. Aucune ligne de code applicatif ne sera écrite avant votre « CONTINUE ».
