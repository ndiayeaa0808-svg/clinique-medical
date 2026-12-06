import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("DATABASE_URL manquant. Renseignez-le dans .env.local ou l'environnement.");
  process.exit(1);
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const directory = resolve(process.cwd(), "backups");
mkdirSync(directory, { recursive: true });
const target = resolve(directory, `clinique-${timestamp}.dump`);

console.log(`Sauvegarde PostgreSQL vers ${target}`);

const result = spawnSync(
  "pg_dump",
  ["--dbname", databaseUrl, "--format=custom", "--no-owner", "--no-privileges", "--file", target],
  { stdio: "inherit" },
);

if (result.error) {
  console.error(
    "pg_dump est introuvable. Installez PostgreSQL (client) et ajoutez son dossier bin au PATH.",
  );
  console.error(result.error.message);
  process.exit(1);
}

if (result.status !== 0) {
  console.error(`pg_dump a échoué (code ${result.status ?? "inconnu"}).`);
  process.exit(result.status ?? 1);
}

console.log("Sauvegarde terminée.");
