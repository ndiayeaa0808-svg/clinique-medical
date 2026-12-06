# PHASE 7 — Audit sécurité, RLS et performance

> Résultats des contrôles automatisés et revue des points sensibles.
> Reproductible via `npm run db:audit`, `npm run db:verify` et `npm test`.

---

## 1. Périmètre

- **Structurel (base)** : RLS, politiques, immutabilité de l'audit, `search_path`
  des fonctions `SECURITY DEFINER`, stockage privé.
- **Applicatif (RLS réelle)** : connexion des comptes de démonstration et vérification
  que les données retournées respectent le périmètre de chaque rôle.
- **Qualité** : `tsc --noEmit`, ESLint, tests unitaires Vitest, build Next.js.
- **Performance** : revue des index, requêtes chaudes et bonnes pratiques Next.js.

---

## 2. Résultats de l'audit automatisé

Exécution : `npm run db:audit` (lecture seule).

### 2.1 Contrôles base de données

| Contrôle                                                | Résultat              |
| ------------------------------------------------------- | --------------------- |
| RLS activée sur toutes les tables `public`              | ✓ 37/37               |
| Politiques RLS sur les tables sensibles                 | ✓ 20 tables couvertes |
| Journal d'audit append-only (trigger d'immutabilité)    | ✓ présent             |
| Aucune politique `UPDATE`/`DELETE` sur `audit_logs`     | ✓ 0                   |
| `search_path` figé sur les fonctions `SECURITY DEFINER` | ✓ 36 fonctions        |
| Bucket documents médicaux privé                         | ✓ privé               |
| Aucun bucket public                                     | ✓ aucun               |

### 2.2 Contrôles RLS applicatifs (comptes de démonstration)

| Contrôle                                                                   | Résultat         |
| -------------------------------------------------------------------------- | ---------------- |
| Anonyme : aucun profil / patient / consultation / audit / paiement lisible | ✓                |
| Patient : ne lit que son profil et son dossier patient                     | ✓ 1 ligne chacun |
| Patient : consultations limitées aux siennes et finalisées/amendées        | ✓                |
| Patient : paiements limités aux siens                                      | ✓                |
| Patient : aucun accès à l'audit ni à la file d'emails                      | ✓                |
| Réception : aucun accès aux consultations, notes et diagnostics            | ✓                |
| Réception : aucun accès au journal d'audit                                 | ✓                |
| Médecin : aucun accès au journal d'audit                                   | ✓                |
| Admin : accès au journal d'audit                                           | ✓                |

**Total : 24/24 contrôles réussis.**

---

## 3. Décisions de sécurité notables

### 3.1 FORCE ROW LEVEL SECURITY

`FORCE ROW LEVEL SECURITY` n'est **pas** activé (0/37). C'est volontaire : les helpers
RLS (`has_role`, `can_access_patient`, `current_patient_id`, etc.) sont des fonctions
`SECURITY DEFINER` appartenant au propriétaire des tables ; `FORCE` soumettrait aussi le
propriétaire à la RLS et pourrait casser ces helpers (récursion / résultats vides).
La RLS reste effective pour tous les rôles applicatifs (`anon`, `authenticated`) et
`service_role` conserve son attribut `BYPASSRLS` côté Supabase. Décision documentée et
contrôlée par l'audit (informationnel).

### 3.2 Clés et secrets

- Seule la clé publishable/anon est exposée au navigateur.
- `SUPABASE_SERVICE_ROLE_KEY` n'est utilisée que côté serveur (`lib/supabase/admin.ts`).
- Validation des variables serveur via Zod (`lib/env.ts`), à l'exécution et non au build.

### 3.3 Stockage

- Bucket `medical-documents` privé, accès par URL signée à courte durée de vie.
- Aucun bucket public ; médias publics via Cloudinary (upload signé serveur).

### 3.4 En-têtes HTTP

Configurés dans `next.config.ts` : CSP, HSTS, `X-Frame-Options: DENY`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.

### 3.5 Journal d'audit

- Append-only via trigger `audit_logs_immutable` (UPDATE/DELETE refusés).
- Aucune valeur métier dupliquée ; seuls les noms de champs modifiés sont tracés.
- Lecture réservée à l'administrateur.

---

## 4. Audit de performance

### 4.1 Index

Les index clés sont présents (migration `20261130090000_init_schema.sql`) :

- `appointments (doctor_id, starts_at)` et `(patient_id, starts_at)` pour l'agenda.
- `(status, starts_at)` pour la file d'attente et les rappels.
- `invoices (patient_id, status)`, `medical_documents (patient_id, category)`.
- Index `audit_logs` par entité, acteur et date.
- Contrainte d'exclusion `btree_gist` sur les rendez-vous (anti-chevauchement).

### 4.2 Requêtes

- Pagination serveur sur les listes d'administration et de recherche.
- Pas de N+1 : les vues agrégées et jointures sont faites côté serveur.
- Créneaux calculés à la demande (`get_available_slots`), pas de matérialisation.

### 4.3 Frontend

- Server Components par défaut, Client Components isolés.
- Skeletons et états vides/erreur présents sur les écrans de données.
- Service worker conservateur : cache uniquement `/_next/static/*` et l'icône,
  jamais les données médicales.
- Images distantes limitées à Cloudinary (`next.config.ts`).

### 4.4 Recommandations

- Surveiller les requêtes lentes via Supabase (Logs → Postgres) et ajouter un index
  ciblé si une requête chaude dépasse le seuil acceptable.
- Activer la mise en cache Next.js sur les pages publiques peu changeantes si le trafic
  augmente.
- Mettre en place un monitoring de latence sur `/api/health` et `/api/cron/reminders`.

---

## 5. Risques résiduels

| Risque                                | Niveau | Mitigation                                                                                       |
| ------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Conformité CDP/juridique (Sénégal)    | Élevé  | Mécanismes fournis (consentement, audit, minimisation) ; validation par un professionnel requise |
| i18n non livrée (monolingue FR)       | Moyen  | Structure prête ; traduction ultérieure                                                          |
| Cron dépendant de l'hébergeur         | Moyen  | Route idempotente + exécution horaire + supervision                                              |
| Restauration non testée en production | Moyen  | Test trimestriel sur préproduction (voir `PHASE-7-DEPLOIEMENT.md`)                               |
| `FORCE RLS` non activé                | Faible | Décision documentée ; RLS effective pour `anon`/`authenticated`                                  |

---

## 6. Reproduire l'audit

```bash
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run db:verify
npm run db:audit
npm run build
```

Les tests d'intégration (`tests/integration/`) rejouent l'isolation RLS par rôle et les
contrôles de schéma contre le projet Supabase réel ; ils se désactivent automatiquement
si `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` ou `DATABASE_URL` sont absents.
