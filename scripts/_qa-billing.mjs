import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PASSWORD = "Demo1234!";
const PIN = "2468";

const db = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}${extra ? "  (" + extra + ")" : ""}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? "  (" + extra + ")" : ""}`);
  }
}

async function signIn(email) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`Connexion ${email}: ${error.message}`);
  return client;
}

async function main() {
  await db.connect();

  // --- Setup isolé (clinique de test) ---
  const clinicSlug = "clinique-qa-test";
  let clinicId;
  const existingClinic = await db.query("select id from public.clinics where slug = $1", [clinicSlug]);
  if (existingClinic.rows.length > 0) {
    clinicId = existingClinic.rows[0].id;
  } else {
    const inserted = await db.query(
      "insert into public.clinics (name, slug) values ($1, $2) returning id",
      ["Clinique QA Test", clinicSlug],
    );
    clinicId = inserted.rows[0].id;
  }

  await db.query(
    "update public.profiles set clinic_id = $1 where email like '%@demo.clinique'",
    [clinicId],
  );
  await db.query(
    "update public.patients set clinic_id = $1 where profile_id in (select id from public.profiles where email like '%@demo.clinique')",
    [clinicId],
  );
  await db.query(
    "insert into public.clinic_settings (clinic_id, name) select $1, 'Clinique QA Test' where not exists (select 1 from public.clinic_settings where clinic_id = $1)",
    [clinicId],
  );

  let serviceId;
  const existingService = await db.query(
    "select id from public.services where clinic_id = $1 and slug = $2",
    [clinicId, "consultation-qa-test"],
  );
  if (existingService.rows.length > 0) {
    serviceId = existingService.rows[0].id;
  } else {
    const inserted = await db.query(
      `insert into public.services (name, slug, price_xof, duration_minutes, clinic_id, is_active)
       values ($1, $2, $3, $4, $5, true) returning id`,
      ["Consultation QA", "consultation-qa-test", 10000, 30, clinicId],
    );
    serviceId = inserted.rows[0].id;
  }
  console.log(`Clinique de test : ${clinicId} · Prestation : ${serviceId}\n`);

  const admin = await signIn("admin@demo.clinique");
  const reception = await signIn("reception@demo.clinique");

  // --- PIN ---
  const pinSet = await admin.rpc("reset_clinic_pin", { p_pin: PIN });
  check("Configuration du code PIN par l'admin", !pinSet.error, pinSet.error?.message ?? "");
  const pinOk = await admin.rpc("verify_clinic_pin", { p_pin: PIN });
  const pinBad = await admin.rpc("verify_clinic_pin", { p_pin: "0000" });
  check("Vérification PIN correct", pinOk.data === true);
  check("Vérification PIN incorrect rejeté", pinBad.data === false);

  // --- Patient : création + doublon ---
  const stamp = Date.now();
  const patientPayload = {
    first_name: "QA",
    last_name: `Patient ${stamp}`,
    sex: "M",
    phone: `77${String(stamp).slice(-7)}`,
  };
  const created = await reception
    .from("patients")
    .insert(patientPayload)
    .select("id, patient_number, clinic_id")
    .single();
  check("Création d'un patient", !created.error && !!created.data?.id, created.error?.message ?? "");
  const patient = created.data;

  const dupCheck = await reception.rpc("find_duplicate_patient", {
    p_clinic_id: clinicId,
    p_first_name: patientPayload.first_name,
    p_last_name: patientPayload.last_name,
    p_phone: patientPayload.phone,
  });
  check(
    "Détection de doublon (same patient)",
    !dupCheck.error && Array.isArray(dupCheck.data) && dupCheck.data.some((r) => r.id === patient.id),
    JSON.stringify(dupCheck.data ?? dupCheck.error?.message),
  );

  // --- Facture impayée ---
  const inv = await reception.rpc("staff_create_invoice", {
    p_patient_id: patient.id,
    p_service_id: serviceId,
    p_quantity: 2,
    p_discount_xof: 0,
    p_due_days: 0,
  });
  check("Création facture impayée", !inv.error && inv.data?.status === "unpaid", inv.error?.message ?? "");
  const invoice = inv.data;
  check("Montant facture = 20000", invoice?.total_xof === 20000 && invoice?.balance_xof === 20000);

  // --- Paiement -> Payée ---
  const pay = await reception.rpc("record_invoice_payment", {
    p_invoice_id: invoice.id,
    p_amount_xof: invoice.total_xof,
    p_method: "cash",
    p_reference: null,
    p_notes: null,
  });
  check("Encaissement du solde", !pay.error, pay.error?.message ?? "");
  const paidInv = await reception.from("invoices").select("*").eq("id", invoice.id).single();
  check(
    "Statut passé à Payée",
    paidInv.data?.status === "paid" && paidInv.data?.balance_xof === 0,
    `status=${paidInv.data?.status}, balance=${paidInv.data?.balance_xof}`,
  );

  // --- Facture pour test de modification (impayée) ---
  const inv2 = await reception.rpc("staff_create_invoice", {
    p_patient_id: patient.id,
    p_service_id: serviceId,
    p_quantity: 2,
    p_discount_xof: 0,
    p_due_days: 0,
  });
  const invoice2 = inv2.data;
  const items2 = await reception
    .from("invoice_items")
    .select("id, quantity, unit_price_xof")
    .eq("invoice_id", invoice2.id);
  const item2 = items2.data?.[0];

  // Sans PIN
  const noPin = await admin.rpc("staff_update_invoice", {
    p_invoice_id: invoice2.id,
    p_pin: "",
    p_discount_xof: 0,
    p_items: null,
  });
  check("Modification sans PIN refusée", !!noPin.error, noPin.error?.message ?? "aucune erreur");

  // Mauvais PIN
  const wrongPin = await admin.rpc("staff_update_invoice", {
    p_invoice_id: invoice2.id,
    p_pin: "0000",
    p_discount_xof: 0,
    p_items: null,
  });
  check("Modification PIN incorrect refusée", !!wrongPin.error, wrongPin.error?.message ?? "aucune erreur");

  // Bon PIN + modification des lignes
  const goodEdit = await admin.rpc("staff_update_invoice", {
    p_invoice_id: invoice2.id,
    p_pin: PIN,
    p_discount_xof: 1000,
    p_items: [{ id: item2.id, quantity: 3, unit_price_xof: 10000 }],
  });
  check("Modification avec bon PIN autorisée", !goodEdit.error, goodEdit.error?.message ?? "");
  const edited = await admin.from("invoices").select("*").eq("id", invoice2.id).single();
  check(
    "Recalcul cohérent (30000 - 1000 = 29000)",
    edited.data?.subtotal_xof === 30000 && edited.data?.total_xof === 29000,
    `subtotal=${edited.data?.subtotal_xof}, total=${edited.data?.total_xof}`,
  );

  // --- Annulation avec bon PIN sur facture payée ---
  const cancel = await admin.rpc("cancel_invoice_secure", {
    p_invoice_id: invoice.id,
    p_pin: PIN,
    p_reason: "Test QA annulation",
  });
  check("Annulation facture payée avec bon PIN", !cancel.error, cancel.error?.message ?? "");
  const cancelled = await admin.from("invoices").select("*").eq("id", invoice.id).single();
  check("Facture conservée avec statut Annulée", cancelled.data?.status === "cancelled");
  const refunds = await admin.from("refunds").select("*").eq("invoice_id", invoice.id);
  check("Remboursement enregistré", (refunds.data ?? []).length > 0);

  // Annulation avec mauvais PIN refusée
  const cancelBad = await admin.rpc("cancel_invoice_secure", {
    p_invoice_id: invoice2.id,
    p_pin: "0000",
    p_reason: "Test QA",
  });
  check("Annulation PIN incorrect refusée", !!cancelBad.error, cancelBad.error?.message ?? "aucune erreur");

  // --- Audit ---
  const audit = await admin
    .from("audit_logs")
    .select("action, metadata, actor_id")
    .eq("entity_id", invoice.id)
    .order("created_at", { ascending: false });
  const ops = (audit.data ?? []).map((r) => r.metadata?.operation).filter(Boolean);
  check("Audit : opération d'annulation tracée", ops.includes("invoice.cancel"), JSON.stringify(ops));
  const audit2 = await admin
    .from("audit_logs")
    .select("metadata")
    .eq("entity_id", invoice2.id);
  const ops2 = (audit2.data ?? []).map((r) => r.metadata?.operation).filter(Boolean);
  check("Audit : opération de modification tracée", ops2.includes("invoice.update"), JSON.stringify(ops2));

  // --- Historique patient conservé ---
  const patientInvoices = await reception
    .from("invoices")
    .select("id")
    .eq("patient_id", patient.id);
  check(
    "Factures liées au même dossier patient",
    (patientInvoices.data ?? []).length >= 2,
    `${(patientInvoices.data ?? []).length} factures`,
  );
  const samePatient = await reception
    .from("patients")
    .select("id, patient_number")
    .eq("id", patient.id)
    .single();
  check("Dossier patient unique conservé", samePatient.data?.patient_number === patient.patient_number);

  // --- Hospitalisations ---
  const hospReception = await reception.rpc("record_hospitalization", {
    p_patient_id: patient.id,
    p_admitted_at: new Date().toISOString(),
    p_discharged_at: null,
    p_ward: "Cardiologie",
    p_reason: "Test QA hospitalisation",
    p_notes: "Suivi",
  });
  check(
    "Hospitalisation enregistrée par la réception (patients.update)",
    !hospReception.error,
    hospReception.error?.message ?? "",
  );
  const hospVisible = await reception
    .from("hospitalizations")
    .select("id, ward, reason")
    .eq("patient_id", patient.id);
  check(
    "Hospitalisation visible au dossier",
    (hospVisible.data ?? []).some((h) => h.reason === "Test QA hospitalisation"),
    `${(hospVisible.data ?? []).length} enregistrement(s)`,
  );
  const hospAudit = await admin
    .from("audit_logs")
    .select("metadata")
    .eq("entity_id", hospReception.data?.id ?? "")
    .eq("entity_type", "hospitalizations");
  check(
    "Audit hospitalisation tracé",
    (hospAudit.data ?? []).some((r) => r.metadata?.operation === "hospitalization.create"),
    JSON.stringify((hospAudit.data ?? []).map((r) => r.metadata?.operation)),
  );

  console.log(`\nRésultat : ${pass} PASS / ${fail} FAIL`);
  console.log(`(Code PIN de test configuré pour la clinique QA : ${PIN})`);
  if (fail > 0) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error("ERREUR FATALE :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
