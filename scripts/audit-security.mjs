// Audit sécurité / RLS de la plateforme.
// 1. Contrôles structurels en base (RLS, politiques, immutabilité de l'audit,
//    search_path des fonctions SECURITY DEFINER, stockage privé).
// 2. Contrôles applicatifs : connexion des comptes de démonstration et
//    vérification que la RLS renvoie bien uniquement le périmètre autorisé.
// Lecture seule. Sortie non nulle si une vérification critique échoue.

import pg from "pg";

const connectionString = process.env.DATABASE_URL;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!connectionString) {
  console.error("DATABASE_URL manquant (Session pooler, port 5432) dans .env.local.");
  process.exit(1);
}

const SENSITIVE_TABLES = [
  "profiles",
  "user_roles",
  "patients",
  "patient_medical_records",
  "medical_consultations",
  "consultation_amendments",
  "medical_notes",
  "diagnoses",
  "allergies",
  "prescriptions",
  "prescription_items",
  "medical_documents",
  "invoices",
  "invoice_items",
  "payments",
  "payment_transactions",
  "refunds",
  "audit_logs",
  "consent_records",
  "notification_outbox",
];

const results = [];

function check(label, ok, detail = "") {
  results.push({ label, ok, detail });
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function info(label, detail) {
  console.log(`· ${label}${detail ? ` — ${detail}` : ""}`);
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  application_name: "clinique-medicale-audit",
});

async function databaseChecks() {
  console.log("— Contrôles base de données —");

  const tables = await client.query(`
    select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `);
  const tableRows = tables.rows;
  const withoutRls = tableRows.filter((row) => !row.rls).map((row) => row.name);
  check(
    "RLS activée sur toutes les tables public",
    withoutRls.length === 0,
    withoutRls.length === 0
      ? `${tableRows.length}/${tableRows.length}`
      : `manquante → ${withoutRls.join(", ")}`,
  );

  const policies = await client.query(`
    select tablename, cmd, count(*)::int as total
    from pg_policies
    where schemaname = 'public'
    group by tablename, cmd
  `);
  const tablesWithPolicy = new Set(policies.rows.map((row) => row.tablename));
  const missingPolicies = tableRows
    .map((row) => row.name)
    .filter((name) => !tablesWithPolicy.has(name));
  const sensitiveMissing = missingPolicies.filter((name) => SENSITIVE_TABLES.includes(name));
  check(
    "Politiques RLS sur les tables sensibles",
    sensitiveMissing.length === 0,
    sensitiveMissing.length === 0
      ? `${SENSITIVE_TABLES.length} tables couvertes`
      : `sans politique → ${sensitiveMissing.join(", ")}`,
  );
  if (missingPolicies.length > 0) {
    info("Tables sans politique (accès service_role uniquement)", missingPolicies.join(", "));
  }

  const forceCount = tableRows.filter((row) => row.force_rls).length;
  info(
    "FORCE ROW LEVEL SECURITY (informationnel)",
    `${forceCount}/${tableRows.length} — volontairement non systématique pour préserver les helpers SECURITY DEFINER`,
  );

  const immutable = await client.query(`
    select count(*)::int as total
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'audit_logs'
      and t.tgname = 'audit_logs_immutable' and not t.tgisinternal
  `);
  check(
    "Journal d'audit append-only (trigger d'immutabilité)",
    immutable.rows[0].total > 0,
    immutable.rows[0].total > 0 ? "trigger présent" : "trigger absent",
  );

  const auditWrites = await client.query(`
    select count(*)::int as total
    from pg_policies
    where schemaname = 'public' and tablename = 'audit_logs'
      and cmd in ('UPDATE', 'DELETE')
  `);
  check(
    "Aucune politique UPDATE/DELETE sur audit_logs",
    auditWrites.rows[0].total === 0,
    `${auditWrites.rows[0].total} politique(s) d'écriture`,
  );

  const definer = await client.query(`
    select p.proname as name, p.proconfig as config
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef = true
  `);
  const missingSearchPath = definer.rows
    .filter((row) => !(row.config ?? []).some((entry) => entry.startsWith("search_path=")))
    .map((row) => row.name);
  check(
    "search_path figé sur les fonctions SECURITY DEFINER",
    missingSearchPath.length === 0,
    missingSearchPath.length === 0
      ? `${definer.rows.length} fonctions`
      : `à corriger → ${missingSearchPath.join(", ")}`,
  );

  const bucket = await client.query(
    "select public from storage.buckets where id = 'medical-documents'",
  );
  check(
    "Bucket documents médicaux privé",
    bucket.rows.length === 1 && bucket.rows[0].public === false,
    bucket.rows.length === 1 ? (bucket.rows[0].public ? "public (dangereux)" : "privé") : "absent",
  );

  const publicBuckets = await client.query("select id from storage.buckets where public = true");
  check(
    "Aucun bucket public (médias publics via Cloudinary)",
    publicBuckets.rows.length === 0,
    publicBuckets.rows.length === 0 ? "aucun" : publicBuckets.rows.map((row) => row.id).join(", "),
  );
}

async function signIn(email, password) {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${email} : ${data.msg ?? data.message ?? `HTTP ${response.status}`}`);
  }
  return data;
}

async function rest(accessToken, table, query = "select=*") {
  const headers = { apikey: anonKey };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
  const body = await response.json().catch(() => null);
  return { status: response.status, rows: Array.isArray(body) ? body : [], body };
}

function expectEmpty(result) {
  if (result.status === 401 || result.status === 403) return true;
  return result.status === 200 && result.rows.length === 0;
}

async function applicationChecks() {
  console.log("\n— Contrôles RLS applicatifs (comptes de démonstration) —");

  if (!supabaseUrl || !anonKey) {
    info("Contrôles applicatifs ignorés", "URL/anon key Supabase manquantes");
    return;
  }

  let sessions;
  try {
    sessions = {
      patient: await signIn("patient@demo.clinique", "Demo1234!"),
      reception: await signIn("reception@demo.clinique", "Demo1234!"),
      doctor: await signIn("medecin@demo.clinique", "Demo1234!"),
      admin: await signIn("admin@demo.clinique", "Demo1234!"),
    };
  } catch (error) {
    info(
      "Contrôles applicatifs ignorés",
      `comptes de démonstration indisponibles (${error.message})`,
    );
    return;
  }

  const anonymous = {
    profiles: await rest(null, "profiles"),
    patients: await rest(null, "patients"),
    consultations: await rest(null, "medical_consultations"),
    audit: await rest(null, "audit_logs"),
    payments: await rest(null, "payments"),
  };
  check(
    "Anonyme : aucun profil lisible",
    expectEmpty(anonymous.profiles),
    `HTTP ${anonymous.profiles.status}`,
  );
  check(
    "Anonyme : aucun patient lisible",
    expectEmpty(anonymous.patients),
    `HTTP ${anonymous.patients.status}`,
  );
  check(
    "Anonyme : aucune consultation lisible",
    expectEmpty(anonymous.consultations),
    `HTTP ${anonymous.consultations.status}`,
  );
  check(
    "Anonyme : aucun audit lisible",
    expectEmpty(anonymous.audit),
    `HTTP ${anonymous.audit.status}`,
  );
  check(
    "Anonyme : aucun paiement lisible",
    expectEmpty(anonymous.payments),
    `HTTP ${anonymous.payments.status}`,
  );

  const patientToken = sessions.patient.access_token;
  const patientUid = sessions.patient.user.id;
  const patientProfiles = await rest(patientToken, "profiles", "select=id");
  check(
    "Patient : ne lit que son propre profil",
    patientProfiles.status === 200 &&
      patientProfiles.rows.length === 1 &&
      patientProfiles.rows[0].id === patientUid,
    `${patientProfiles.rows.length} ligne(s)`,
  );

  const patientAudit = await rest(patientToken, "audit_logs");
  check(
    "Patient : aucun accès au journal d'audit",
    expectEmpty(patientAudit),
    `HTTP ${patientAudit.status}`,
  );

  const patientOutbox = await rest(patientToken, "notification_outbox");
  check(
    "Patient : aucun accès à la file d'emails",
    expectEmpty(patientOutbox),
    `HTTP ${patientOutbox.status}`,
  );

  const patientRows = await rest(patientToken, "patients", "select=id,profile_id");
  check(
    "Patient : ne lit que son dossier patient",
    patientRows.status === 200 &&
      patientRows.rows.length === 1 &&
      patientRows.rows[0].profile_id === patientUid,
    `${patientRows.rows.length} dossier(s)`,
  );
  const patientId = patientRows.rows[0]?.id;

  const patientConsultations = await rest(
    patientToken,
    "medical_consultations",
    "select=patient_id,status",
  );
  check(
    "Patient : consultations limitées aux siennes et finalisées",
    patientConsultations.status === 200 &&
      patientConsultations.rows.every(
        (row) => row.patient_id === patientId && ["finalized", "amended"].includes(row.status),
      ),
    `${patientConsultations.rows.length} consultation(s)`,
  );

  const patientPayments = await rest(patientToken, "payments", "select=patient_id");
  check(
    "Patient : paiements limités aux siens",
    patientPayments.status === 200 &&
      patientPayments.rows.every((row) => row.patient_id === patientId),
    `${patientPayments.rows.length} paiement(s)`,
  );

  const receptionToken = sessions.reception.access_token;
  const receptionConsultations = await rest(receptionToken, "medical_consultations");
  check(
    "Réception : aucun accès aux consultations",
    expectEmpty(receptionConsultations),
    `HTTP ${receptionConsultations.status}`,
  );
  const receptionNotes = await rest(receptionToken, "medical_notes");
  check(
    "Réception : aucun accès aux notes médicales",
    expectEmpty(receptionNotes),
    `HTTP ${receptionNotes.status}`,
  );
  const receptionDiagnoses = await rest(receptionToken, "diagnoses");
  check(
    "Réception : aucun accès aux diagnostics",
    expectEmpty(receptionDiagnoses),
    `HTTP ${receptionDiagnoses.status}`,
  );
  const receptionAudit = await rest(receptionToken, "audit_logs");
  check(
    "Réception : aucun accès au journal d'audit",
    expectEmpty(receptionAudit),
    `HTTP ${receptionAudit.status}`,
  );

  const doctorToken = sessions.doctor.access_token;
  const doctorAudit = await rest(doctorToken, "audit_logs");
  check(
    "Médecin : aucun accès au journal d'audit",
    expectEmpty(doctorAudit),
    `HTTP ${doctorAudit.status}`,
  );

  const adminToken = sessions.admin.access_token;
  const adminAudit = await rest(adminToken, "audit_logs", "select=id&limit=1");
  check("Admin : accès au journal d'audit", adminAudit.status === 200, `HTTP ${adminAudit.status}`);
}

async function main() {
  await client.connect();
  await databaseChecks();
  await applicationChecks();
}

try {
  await main();
} catch (error) {
  console.error("Échec de l'audit :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}

const failures = results.filter((result) => !result.ok);
console.log("");
if (failures.length === 0) {
  console.log(`Audit sécurité réussi : ${results.length} contrôles passés.`);
} else {
  console.log(`Audit sécurité : ${failures.length} échec(s) sur ${results.length} contrôles.`);
  for (const failure of failures) console.log(`  ✗ ${failure.label}`);
  process.exitCode = 1;
}
