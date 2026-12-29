import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  InvoiceItemRow,
  InvoiceRow,
  InvoiceStatus,
  PatientRow,
  PaymentMethod,
  PaymentRow,
  PaymentStatus,
} from "@/types/database";

type PatientSummary = Pick<
  PatientRow,
  "id" | "first_name" | "last_name" | "patient_number" | "phone"
>;

export type InvoiceListItem = InvoiceRow & {
  patient: PatientSummary | null;
  doctorName: string | null;
};

export type InvoiceDetail = {
  invoice: InvoiceRow;
  items: InvoiceItemRow[];
  payments: PaymentRow[];
  patient: PatientRow | null;
  doctorName: string | null;
};

export async function getInvoices(filter?: {
  status?: InvoiceStatus;
  paymentState?: "unpaid" | "paid";
  patientId?: string;
}): Promise<InvoiceListItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("invoices")
    .select("*")
    .order("issued_at", { ascending: false })
    .limit(100);

  if (filter?.status) {
    request = request.eq("status", filter.status);
  }
  if (filter?.paymentState === "unpaid") {
    request = request.gt("balance_xof", 0).in("status", ["unpaid", "partially_paid"]);
  }
  if (filter?.paymentState === "paid") {
    request = request.eq("status", "paid");
  }
  if (filter?.patientId) {
    request = request.eq("patient_id", filter.patientId);
  }

  const { data } = await request;
  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const doctorIds = [
    ...new Set(rows.map((row) => row.doctor_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: patients }, doctorsResult] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", patientIds),
    doctorIds.length > 0
      ? supabase.from("v_public_doctors").select("id, first_name, last_name").in("id", doctorIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string }[] }),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const doctorById = new Map((doctorsResult.data ?? []).map((doctor) => [doctor.id, doctor]));

  return rows.map((row) => {
    const doctor = row.doctor_id ? doctorById.get(row.doctor_id) : undefined;
    return {
      ...row,
      patient: patientById.get(row.patient_id) ?? null,
      doctorName: doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null,
    };
  });
}

export async function getInvoiceDetail(id: string): Promise<InvoiceDetail | null> {
  const supabase = await createClient();
  const { data: invoice } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();

  if (!invoice) {
    return null;
  }

  const [{ data: items }, { data: payments }, { data: patient }, doctorResult] =
    await Promise.all([
      supabase
        .from("invoice_items")
        .select("*")
        .eq("invoice_id", invoice.id)
        .order("description", { ascending: true }),
      supabase
        .from("payments")
        .select("*")
        .eq("invoice_id", invoice.id)
        .order("paid_at", { ascending: false }),
      supabase.from("patients").select("*").eq("id", invoice.patient_id).maybeSingle(),
      invoice.doctor_id
        ? supabase
            .from("v_public_doctors")
            .select("first_name, last_name")
            .eq("id", invoice.doctor_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const doctor = doctorResult.data;
  const doctorName = doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null;

  return {
    invoice,
    items: items ?? [],
    payments: payments ?? [],
    patient: patient ?? null,
    doctorName,
  };
}

export async function getPatientInvoices(patientId: string): Promise<InvoiceListItem[]> {
  return getInvoices({ patientId });
}

export type OutstandingInvoice = InvoiceRow & { patient: PatientSummary | null };

/**
 * Factures avec un reste à payer, limitées pour un affichage rapide au guichet
 * (pas besoin de charger tout l'historique de factures).
 */
export async function getOutstandingInvoices(limit = 5): Promise<OutstandingInvoice[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoices")
    .select("*")
    .gt("balance_xof", 0)
    .neq("status", "cancelled")
    .neq("status", "refunded")
    .order("issued_at", { ascending: false })
    .limit(limit);

  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const { data: patients } = await supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number, phone")
    .in("id", patientIds);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
  }));
}

export type PendingInvoice = OutstandingInvoice & {
  serviceLabel: string | null;
};

/**
 * Dossiers « en attente » : factures non soldées, avec la prestation prévue.
 * Alimente la liste d'accueil où chaque dossier peut être encaissé en un clic.
 */
export async function getPendingInvoices(limit = 50): Promise<PendingInvoice[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoices")
    .select("*")
    .gt("balance_xof", 0)
    .neq("status", "cancelled")
    .neq("status", "refunded")
    .order("issued_at", { ascending: true })
    .limit(limit);

  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const invoiceIds = rows.map((row) => row.id);
  const patientIds = [...new Set(rows.map((row) => row.patient_id))];

  const [{ data: patients }, { data: items }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", patientIds),
    supabase
      .from("invoice_items")
      .select("invoice_id, description")
      .in("invoice_id", invoiceIds)
      .order("description", { ascending: true }),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const labelsByInvoice = new Map<string, string[]>();
  for (const item of items ?? []) {
    const labels = labelsByInvoice.get(item.invoice_id) ?? [];
    if (!labels.includes(item.description)) {
      labels.push(item.description);
      labelsByInvoice.set(item.invoice_id, labels);
    }
  }

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
    serviceLabel: labelsByInvoice.get(row.id)?.join(", ") ?? null,
  }));
}

export type PaymentListItem = PaymentRow & {
  patient: PatientSummary | null;
  invoiceNumber: string | null;
};

export async function getPayments(
  filter: { status?: PaymentStatus; method?: PaymentMethod } = {},
): Promise<PaymentListItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("payments")
    .select("*")
    .order("paid_at", { ascending: false })
    .limit(100);

  if (filter.status) {
    request = request.eq("status", filter.status);
  }
  if (filter.method) {
    request = request.eq("method", filter.method);
  }

  const { data } = await request;
  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const invoiceIds = [...new Set(rows.map((row) => row.invoice_id))];

  const [{ data: patients }, { data: invoices }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", patientIds),
    supabase.from("invoices").select("id, invoice_number").in("id", invoiceIds),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const invoiceNumberById = new Map(
    (invoices ?? []).map((invoice) => [invoice.id, invoice.invoice_number]),
  );

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
    invoiceNumber: invoiceNumberById.get(row.invoice_id) ?? null,
  }));
}
