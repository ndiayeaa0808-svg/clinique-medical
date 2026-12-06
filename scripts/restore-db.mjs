// Restauration d'une sauvegarde PostgreSQL (format custom produit par
// scripts/backup-db.mjs). Opération destructrice : exige RESTORE_CONFIRM=yes.
//
//   npm run db:restore -- backups/clinique-2026-....dump
//   $env:RESTORE_CONFIRM = "yes"; npm run db:restore -- <fichier>
//
// Sans argument, restaure la sauvegarde la plus récente du dossier backups/.

import { readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("DATABASE_URL manquant. Renseignez-le dans .env.local ou l'environnement.");
  process.exit(1);
}

if (process.env.RESTORE_CONFIRM !== "yes") {
  console.error(
    "Restauration bloquée : définissez RESTORE_CONFIRM=yes pour confirmer l'écrasement des données.",
  );
  process.exit(1);
}

const directory = resolve(process.cwd(), "backups");
const argument = process.argv[2];

let target;
if (argument) {
  target = resolve(process.cwd(), argument);
} else {
  let files;
  try {
    files = readdirSync(directory)
      .filter((file) => file.endsWith(".dump"))
      .map((file) => resolve(directory, file));
  } catch {
    console.error("Aucun dossier backups/. Lancez d'abord `npm run db:backup`.");
    process.exit(1);
  }
  if (files.length === 0) {
    console.error("Aucune sauvegarde .dump trouvée dans backups/.");
    process.exit(1);
  }
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  target = files[0];
}

console.log(`Restauration de ${target}`);
console.log("Les objets existants seront supprimés puis recréés (--clean --if-exists).");

const result = spawnSync(
  "pg_restore",
  [
    "--dbname",
    databaseUrl,
    "--clean",
    "--if-exists",
    "--no-owner",
    "--no-privileges",
    "--single-transaction",
    target,
  ],
  { stdio: "inherit" },
);

if (result.error) {
  console.error(
    "pg_restore est introuvable. Installez PostgreSQL (client) et ajoutez son dossier bin au PATH.",
  );
  console.error(result.error.message);
  process.exit(1);
}

if (result.status !== 0) {
  console.error(`pg_restore a échoué (code ${result.status ?? "inconnu"}).`);
  process.exit(result.status ?? 1);
}

console.log(
  "Restauration terminée. Rechargez le cache PostgREST si nécessaire : notify pgrst, 'reload schema';",
);
