import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

import pg from "pg";

const MIGRATIONS_DIR = path.resolve("supabase/migrations");
const SEED_FILE = path.resolve("supabase/seed.sql");
const SEED_ENABLED = process.argv.includes("--seed");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "DATABASE_URL manquant. Renseignez la chaîne Session pooler (port 5432) dans .env.local.",
  );
  process.exit(1);
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  application_name: "clinique-medicale-migrate",
});

async function main() {
  await client.connect();

  await client.query(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key,
      statements text[],
      name text
    );
  `);

  const appliedResult = await client.query(
    "select version from supabase_migrations.schema_migrations",
  );
  const applied = new Set(appliedResult.rows.map((row) => row.version));

  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith(".sql")).sort();

  for (const file of files) {
    const version = file.split("_")[0];

    if (!/^\d{14}$/.test(version)) {
      throw new Error(`Nom de migration invalide (timestamp attendu) : ${file}`);
    }

    if (applied.has(version)) {
      console.log(`= ${file} (déjà appliquée)`);
      continue;
    }

    const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    console.log(`+ ${file}`);

    await client.query("begin");
    try {
      await client.query(sql);
      await client.query(
        "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, '{}'::text[])",
        [version, file.replace(/^\d+_/, "").replace(/\.sql$/, "")],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`${file} : ${error.message}`);
    }
  }

  if (SEED_ENABLED) {
    const seedSql = await readFile(SEED_FILE, "utf8");
    console.log("+ seed.sql");
    await client.query("begin");
    try {
      await client.query(seedSql);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`seed.sql : ${error.message}`);
    }
  }

  await client.query("notify pgrst, 'reload schema'");
  console.log("Migrations appliquées. Cache PostgREST rechargé.");
}

try {
  await main();
} catch (error) {
  console.error("Échec :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
