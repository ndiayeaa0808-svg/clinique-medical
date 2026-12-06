# PHASE 7 — Déploiement, sauvegardes et exploitation

> Guide d'exploitation pour la mise en production (Vercel + Supabase) et les
> opérations courantes : sauvegarde, restauration, audit, tâches planifiées.

---

## 1. Prérequis

- Node.js 20.19+ (testé avec Node 24), npm.
- Projet Supabase (Postgres + Auth + Storage).
- Compte Vercel (ou tout hébergeur Next.js 16 compatible).
- Client PostgreSQL (`pg_dump`, `pg_restore`) installé et dans le `PATH` pour les sauvegardes.
- Facultatif : Resend (emails), Cloudinary (médias publics).

---

## 2. Variables d'environnement

Configurer ces variables sur Vercel (Project Settings → Environment Variables).
Ne jamais committer `.env.local`.

| Variable                        | Portée  | Obligatoire | Rôle                                                        |
| ------------------------------- | ------- | ----------- | ----------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`           | Public  | Oui         | URL publique de production (ex. `https://clinique.example`) |
| `NEXT_PUBLIC_SUPABASE_URL`      | Public  | Oui         | URL du projet Supabase                                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public  | Oui         | Clé publishable/anon (exposée au navigateur)                |
| `SUPABASE_SERVICE_ROLE_KEY`     | Serveur | Oui         | Clé secrète — **jamais** `NEXT_PUBLIC_`                     |
| `DATABASE_URL`                  | Serveur | Scripts     | Session pooler port 5432 pour migrations/backups            |
| `RESEND_API_KEY`                | Serveur | Non         | Emails transactionnels (sinon mode console)                 |
| `RESEND_FROM_EMAIL`             | Serveur | Non         | Expéditeur vérifié                                          |
| `CLOUDINARY_CLOUD_NAME`         | Serveur | Non         | Médias publics                                              |
| `CLOUDINARY_API_KEY`            | Serveur | Non         | Médias publics                                              |
| `CLOUDINARY_API_SECRET`         | Serveur | Non         | Médias publics                                              |
| `CRON_SECRET`                   | Serveur | Recommandé  | Protection `/api/cron/reminders`                            |

> `DATABASE_URL` n'est utilisé que par les scripts `npm run db:*` ; il n'est pas requis
> par l'application Next.js déployée.

---

## 3. Base de données Supabase

### 3.1 Appliquer les migrations

Depuis un poste disposant de `DATABASE_URL` :

```bash
npm run db:apply     # applique les migrations manquantes (transaction par fichier)
npm run db:seed      # données de démonstration (idempotent, optionnel en prod)
npm run db:verify    # contrôle tables / RLS / fonctions / bucket
npm run db:audit     # audit sécurité & RLS (voir docs/PHASE-7-AUDIT-SECURITE.md)
```

`db:apply` suit les versions dans `supabase_migrations.schema_migrations` et recharge
le cache PostgREST. Les migrations sont appliquées dans l'ordre des timestamps.

### 3.2 Stockage

- Bucket **privé** `medical-documents` (documents médicaux, accès par URL signée).
- Aucun bucket public : les médias publics passent par Cloudinary.
- Vérifié automatiquement par `npm run db:audit`.

### 3.2.1 Médias publics (Cloudinary)

- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` côté serveur.
- L'administration dispose d'un champ d'upload (logo, image de service, couverture
  d'article) : le navigateur demande une **signature** à
  `POST /api/cloudinary/signature` (réservé aux administrateurs) puis envoie le
  fichier directement à Cloudinary, dans le dossier `clinique/media`.
- Aucun fichier ne transite par la fonction Vercel ; `res.cloudinary.com` est
  autorisé par la CSP et `next.config.ts` (`images.remotePatterns`).

### 3.3 Authentification

- Activer la connexion email/mot de passe et la vérification d'email.
- Configurer les URL de redirection autorisées :
  - `https://<domaine>/api/auth/callback`
  - `http://localhost:3000/api/auth/callback` (développement)
- Créer le premier administrateur puis exécuter `select public.assign_role(...)`.

### 3.4 Tâches planifiées

`vercel.json` déclare un cron quotidien (08:00 UTC), compatible avec l'offre
**Hobby** de Vercel qui n'autorise qu'un déclenchement par jour :

```json
{ "crons": [{ "path": "/api/cron/reminders", "schedule": "0 8 * * *" }] }
```

Pour un rappel horaire, passer sur un plan Pro (expression `0 * * * *`) ou
déclencher la route par un planificateur externe (GitHub Actions, cron-job.org).

La route exige `Authorization: Bearer <CRON_SECRET>` en production. Sans
`CRON_SECRET`, elle est refusée en production (autorisée hors production pour les tests).

Test manuel :

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/cron/reminders
```

---

## 4. Déploiement Vercel

### 4.1 Déploiement continu (GitHub Actions)

Le workflow `.github/workflows/deploy.yml` déploie automatiquement en production
à chaque push sur `main` :

- secrets GitHub requis : `VERCEL_TOKEN` (Settings → Secrets → Actions) ;
- identifiants projet en clair dans le workflow : `VERCEL_ORG_ID` et
  `VERCEL_PROJECT_ID` (récupérables dans `.vercel/project.json` après `vercel link`).

Un déploiement manuel reste possible :

```bash
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
```

### 4.2 Import manuel (alternative)

1. Importer le dépôt dans Vercel.
2. Framework détecté : **Next.js** (build `npm run build`, start `next start`).
3. Renseigner les variables d'environnement du §2 (Production + Preview).
4. Déployer. Vérifier :
   - `/api/health` → 200 ;
   - pages publiques (`/`, `/services`, `/contact`) ;
   - connexion des 4 rôles et redirections correctes ;
   - `npm run smoke` contre un build local de préproduction.
5. Ajouter le domaine personnalisé et forcer HTTPS.
6. Configurer les URL de redirection Supabase sur le domaine final.

### 4.3 Vérification post-déploiement

```bash
npm run db:verify        # base accessible et conforme
npm run db:audit         # sécurité / RLS
npm run test:integration # RLS réelle + schéma (base configurée)
npm run smoke            # parcours HTTP publics + rôles (build local)
npm run test:e2e         # accessibilité + navigation (Playwright)
```

---

## 5. Sauvegardes

### 5.1 Sauvegarde manuelle

```bash
npm run db:backup
```

Crée `backups/clinique-<horodatage>.dump` (format custom `pg_dump`). Le dossier
`backups/` est ignoré par Git.

### 5.2 Restauration

```bash
# Dernière sauvegarde du dossier backups/
$env:RESTORE_CONFIRM = "yes"; npm run db:restore

# Fichier précis
$env:RESTORE_CONFIRM = "yes"; npm run db:restore -- backups/clinique-2026-01-01T00-00-00-000Z.dump
```

La restauration utilise `pg_restore --clean --if-exists --single-transaction` :
elle **écrase** les objets existants. Toujours tester une restauration sur un projet
Supabase de préproduction avant de l'exécuter en production.

### 5.3 Politique recommandée

| Élément                          | Fréquence          | Rétention     |
| -------------------------------- | ------------------ | ------------- |
| Sauvegarde complète `pg_dump`    | Quotidienne        | 30 jours      |
| Sauvegarde avant migration       | À chaque migration | 90 jours      |
| Snapshots Supabase (plan payant) | Selon l'offre      | Selon l'offre |
| Test de restauration             | Trimestriel        | —             |

Automatisation possible via GitHub Actions planifié (dépôt secret `DATABASE_URL`)
ou via le planificateur Supabase. Stocker les sauvegardes hors du dépôt, chiffrées.

### 5.4 Procédure d'incident

1. Identifier l'heure de l'incident.
2. Choisir la sauvegarde antérieure (dossier `backups/` ou snapshot Supabase).
3. Restaurer sur un projet de préproduction, vérifier l'intégrité (`db:verify`, `db:audit`).
4. Restaurer en production avec `RESTORE_CONFIRM=yes`.
5. Recharger PostgREST (`notify pgrst, 'reload schema';`) puis vérifier l'application.

---

## 6. Supervision

- **Santé** : `GET /api/health` (statut applicatif).
- **Emails** : file `notification_outbox` (statut `queued`/`sent`/`failed`, `attempts`).
- **Audit** : page `/admin/audit` (journal append-only).
- **Erreurs** : journaux Vercel (Runtime Logs) et Supabase (Logs → API/Postgres).
- **Cron** : vérifier les exécutions Vercel Cron et les journaux de `/api/cron/reminders`.

---

## 7. Checklist de mise en production

- [ ] Variables d'environnement renseignées (aucune clé secrète côté public).
- [ ] Migrations appliquées (`npm run db:apply`).
- [ ] `npm run db:verify` sans échec.
- [ ] `npm run db:audit` sans échec.
- [ ] Premier administrateur créé.
- [ ] URL de redirection Auth configurées.
- [ ] `CRON_SECRET` défini, cron actif.
- [ ] Bucket `medical-documents` privé confirmé.
- [ ] `npm run build` réussi.
- [ ] `npm run test:e2e` réussi (accessibilité + navigation).
- [ ] Sauvegarde initiale réalisée et restauration testée.
- [ ] Domaine + HTTPS configurés.
- [ ] Surveillance et alertes en place.
