# PHASE 7 — Rapport de fin (déploiement, sauvegardes, documentation)

> Rapport de clôture de la Phase 7. Format conforme au §13 de
> `docs/PHASE-0-CONCEPTION.md`.

---

## 1. Phase terminée

**Phase 7 — Tests, audits sécurité/RLS/performance, déploiement, sauvegardes et
documentation finale.**

## 2. Livrables

- **Audit sécurité/RLS automatisé** : `scripts/audit-security.mjs` (`npm run db:audit`),
  24 contrôles (structure base + comportement RLS réel par rôle).
- **Sauvegarde & restauration** : `scripts/backup-db.mjs` (existant, désormais exposé),
  `scripts/restore-db.mjs` (nouveau, garde-fou `RESTORE_CONFIRM=yes`).
- **Scripts npm** : `db:audit`, `db:backup`, `db:restore`, `check:keys`, `smoke`.
- **CI GitHub Actions** : `.github/workflows/ci.yml` (lint, typecheck, tests, build).
- **Tests d'intégration** : `tests/integration/` (RLS réelle par rôle + schéma/migrations),
  `vitest.config.integration.mts`, script `npm run test:integration`.
- **Documentation d'exploitation** :
  - `docs/PHASE-7-DEPLOIEMENT.md` — déploiement Vercel/Supabase, variables,
    migrations, cron, sauvegardes/restauration, checklist de production.
  - `docs/PHASE-7-AUDIT-SECURITE.md` — résultats d'audit et décisions de sécurité.
  - `docs/PHASE-7-RAPPORT.md` — ce rapport.
- **Correction d'un bug bloquant de production** (voir §5).

## 3. Fichiers créés / modifiés

| Fichier                             | Nature                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `scripts/audit-security.mjs`        | Créé — audit sécurité/RLS                                                      |
| `scripts/restore-db.mjs`            | Créé — restauration PostgreSQL                                                 |
| `.github/workflows/ci.yml`          | Créé — intégration continue                                                    |
| `vitest.config.integration.mts`     | Créé — configuration des tests d'intégration                                   |
| `tests/integration/helpers.ts`      | Créé — helpers Supabase/Postgres                                               |
| `tests/integration/rls.test.ts`     | Créé — isolation RLS par rôle                                                  |
| `tests/integration/schema.test.ts`  | Créé — schéma, migrations, RLS, stockage                                       |
| `docs/PHASE-7-DEPLOIEMENT.md`       | Créé — guide de déploiement/exploitation                                       |
| `docs/PHASE-7-AUDIT-SECURITE.md`    | Créé — rapport d'audit                                                         |
| `docs/PHASE-7-RAPPORT.md`           | Créé — ce rapport                                                              |
| `package.json`                      | Modifié — scripts `db:audit`, `db:backup`, `db:restore`, `check:keys`, `smoke` |
| `.gitignore`                        | Modifié — ignore `/backups`                                                    |
| `lib/permissions/navigation.ts`     | Modifié — icônes sérialisables (correctif RSC)                                 |
| `components/shared/sidebar-nav.tsx` | Modifié — résolution locale des icônes (correctif RSC)                         |
| `README.md`                         | Modifié — statut Phase 7, scripts, documentation                               |

## 4. Tests et contrôles exécutés

| Commande                   | Résultat                                                   |
| -------------------------- | ---------------------------------------------------------- |
| `npm run lint`             | ✓ sans erreur                                              |
| `npm run typecheck`        | ✓ sans erreur                                              |
| `npm test`                 | ✓ 13 fichiers, 118 tests                                   |
| `npm run test:integration` | ✓ 2 fichiers, 23 tests (RLS + schéma)                      |
| `npm run build`            | ✓ build de production réussi                               |
| `npm run db:verify`        | ✓ 37 tables, RLS 37/37, 84 politiques, fonctions présentes |
| `npm run db:audit`         | ✓ 24/24 contrôles                                          |
| `npm run smoke`            | ✓ tous les contrôles HTTP (public, protections, 4 rôles)   |
| `npm run test:e2e`         | ✓ 70 réussis, 2 ignorés (chromium + mobile)                |

## 5. Décisions et incidents clés

### 5.1 Bug bloquant corrigé — frontière Server/Client Component

Les pages authentifiées (`/patient`, `/medecin`, `/reception`, `/admin`, `/notifications`)
renvoyaient **HTTP 500** en production avec l'erreur :

> Functions cannot be passed directly to Client Components unless you explicitly expose
> it by marking it with "use server".

**Cause** : `DashboardShell` (Server Component) transmettait `NAV_BY_ROLE` à `SidebarNav`
(Client Component) ; chaque `NavItem` contenait une référence à un composant lucide
(`icon: ComponentType`), non sérialisable à travers la frontière RSC.

**Correctif** : `NavItem.icon` est désormais un identifiant sérialisable (`NavIcon`),
résolu vers le composant lucide **dans** le Client Component (`ICONS`). Plus aucune
fonction ne traverse la frontière. Vérifié par `npm run build` + `npm run smoke`.

### 5.2 RLS et FORCE ROW LEVEL SECURITY

- RLS activée sur les 37 tables `public`, 84 politiques.
- `FORCE RLS` volontairement non activé pour préserver les helpers `SECURITY DEFINER`
  (décision documentée dans `PHASE-7-AUDIT-SECURITE.md`).
- `search_path` figé sur les 36 fonctions `SECURITY DEFINER`.

### 5.3 Sauvegardes

Sauvegarde `pg_dump` (format custom) et restauration `pg_restore` avec garde-fou.
Politique de rétention et procédure d'incident documentées.

## 6. Points nécessitant votre intervention

1. **Fournir l'identité de la clinique** : remplacer `[NOM_CLINIQUE]` / `[ADRESSE]`
   (visibles dans les en-têtes, le seed et les paramètres).
2. **Configurer les services externes** : Resend (emails réels), Cloudinary (médias),
   `CRON_SECRET` en production.
3. **Déployer** en suivant `docs/PHASE-7-DEPLOIEMENT.md`, puis exécuter
   `db:verify`, `db:audit` et `smoke` contre l'environnement de préproduction.
4. **Tester une restauration** sur un projet de préproduction avant la mise en production.
5. **Valider la conformité juridique** (loi SN 2008-12 / CDP) avec un professionnel ;
   le logiciel fournit les mécanismes (consentement, audit, minimisation), pas une
   certification.
6. **i18n** : application monolingue FR ; structure prête pour en/ar/wolof ultérieurs.

## 7. Statut

**Phase 7 terminée** pour le périmètre code, tests, audits, déploiement, sauvegardes et
documentation. L'application est **prête pour la production** sous réserve des points
d'intervention du §6 (identité, services externes, validation juridique).
