import pg from "pg";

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
  application_name: "clinique-medicale-verify",
});

const REQUIRED_FUNCTIONS = [
  "assign_role",
  "book_appointment",
  "cancel_my_appointment",
  "ensure_patient_profile",
  "get_available_slots",
  "is_admin",
  "is_staff",
  "current_patient_id",
  "current_doctor_id",
];

async function main() {
  await client.connect();

  const tables = await client.query(`
    select count(*)::int as total
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  `);

  const rls = await client.query(`
    select
      count(*)::int as total,
      count(*) filter (where c.relrowsecurity)::int as enabled
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  `);

  const policies = await client.query(
    "select count(*)::int as total from pg_policies where schemaname = 'public'",
  );

  const functions = await client.query(
    "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
  );
  const functionNames = new Set(functions.rows.map((row) => row.proname));
  const missingFunctions = REQUIRED_FUNCTIONS.filter((name) => !functionNames.has(name));

  const view = await client.query(
    "select (to_regclass('public.v_public_doctors') is not null) as exists",
  );

  const bucket = await client.query(
    "select count(*)::int as total from storage.buckets where id = 'medical-documents'",
  );

  let migrations = "table absente";
  try {
    const result = await client.query(
      "select count(*)::int as total from supabase_migrations.schema_migrations",
    );
    migrations = `${result.rows[0].total} appliquée(s)`;
  } catch {
    migrations = "table absente";
  }

  console.log("Vérification de la base :");
  console.log(`- Tables public        : ${tables.rows[0].total}`);
  console.log(`- RLS activée          : ${rls.rows[0].enabled}/${rls.rows[0].total}`);
  console.log(`- Politiques RLS       : ${policies.rows[0].total}`);
  console.log(`- Vue publique équipe  : ${view.rows[0].exists ? "oui" : "non"}`);
  console.log(`- Bucket documents     : ${bucket.rows[0].total > 0 ? "oui" : "non"}`);
  console.log(`- Migrations suivies   : ${migrations}`);
  console.log(
    `- Fonctions clés       : ${missingFunctions.length === 0 ? "toutes présentes" : `manquantes → ${missingFunctions.join(", ")}`}`,
  );

  if (missingFunctions.length > 0) {
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error("Échec :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
