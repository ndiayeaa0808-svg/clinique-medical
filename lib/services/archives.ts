import "server-only";

import { createClient } from "@/lib/supabase/server";
import { addDaysToIsoDate } from "@/lib/utils/format";

export const ARCHIVE_CATEGORIES = [
  "patients",
  "appointments",
  "consultations",
  "prescriptions",
  "invoices",
  "receipts",
  "payments",
  "documents",
] as const;

export type ArchiveCategory = (typeof ARCHIVE_CATEGORIES)[number];

export type ArchiveItem = {
  id: string;
  category: ArchiveCategory;
  title: string;
  subtitle: string | null;
  date: string;
  amountXof: number | null;
  status: string | null;
  patientId: string | null;
  invoiceId: string | null;
  isArchived: boolean;
};

export type ArchiveFilter = {
  category?: ArchiveCategory;
  query?: string;
  from?: string;
  to?: string;
};

type DateBounds = { fromIso: string | null; toIso: string | null };

function dateBounds(from?: string, to?: string): DateBounds {
  return {
    fromIso: from ? `${from}T00:00:00.000Z` : null,
    toIso: to ? `${addDaysToIsoDate(to, 1)}T00:00:00.000Z` : null,
  };
}

function likeTerm(query?: string): string | null {
  const term = query?.trim();
  if (!term) {
    return null;
  }
  return `%${term.replace(/[%_,()]/g, " ")}%`;
}

async function searchPatients(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number, phone, created_at, is_archived")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);

  if (term) {
    request = request.or(
      [
        `first_name.ilike.${term}`,
        `last_name.ilike.${term}`,
        `patient_number.ilike.${term}`,
        `phone.ilike.${term}`,
      ].join(","),
    );
  }
  if (bounds.fromIso) request = request.gte("created_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("created_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "patients" as const,
    title: `${row.first_name} ${row.last_name}`,
    subtitle: [row.patient_number, row.phone].filter(Boolean).join(" · "),
    date: row.created_at,
    amountXof: null,
    status: row.is_archived ? "archived" : "active",
    patientId: row.id,
    invoiceId: null,
    isArchived: row.is_archived,
  }));
}

async function searchAppointments(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("appointments")
    .select("id, patient_id, starts_at, status, reason")
    .is("deleted_at", null)
    .order("starts_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("reason", term);
  if (bounds.fromIso) request = request.gte("starts_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("starts_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "appointments" as const,
    title: "Rendez-vous",
    subtitle: row.reason,
    date: row.starts_at,
    amountXof: null,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: null,
    isArchived: false,
  }));
}

async function searchConsultations(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("medical_consultations")
    .select("id, patient_id, consultation_date, status, diagnosis_summary")
    .order("consultation_date", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("diagnosis_summary", term);
  if (bounds.fromIso) request = request.gte("consultation_date", bounds.fromIso);
  if (bounds.toIso) request = request.lt("consultation_date", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "consultations" as const,
    title: "Consultation",
    subtitle: row.diagnosis_summary,
    date: row.consultation_date,
    amountXof: null,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: null,
    isArchived: false,
  }));
}

async function searchPrescriptions(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("prescriptions")
    .select("id, patient_id, prescription_number, issued_at, status")
    .order("issued_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("prescription_number", term);
  if (bounds.fromIso) request = request.gte("issued_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("issued_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "prescriptions" as const,
    title: row.prescription_number,
    subtitle: "Ordonnance",
    date: row.issued_at,
    amountXof: null,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: null,
    isArchived: false,
  }));
}

async function searchInvoices(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("invoices")
    .select("id, patient_id, invoice_number, issued_at, total_xof, status")
    .order("issued_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("invoice_number", term);
  if (bounds.fromIso) request = request.gte("issued_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("issued_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "invoices" as const,
    title: row.invoice_number,
    subtitle: "Facture",
    date: row.issued_at,
    amountXof: row.total_xof,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: row.id,
    isArchived: false,
  }));
}

async function searchReceipts(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("cash_receipts")
    .select("id, patient_id, invoice_id, receipt_number, issued_at, amount_xof, status")
    .order("issued_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("receipt_number", term);
  if (bounds.fromIso) request = request.gte("issued_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("issued_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "receipts" as const,
    title: row.receipt_number,
    subtitle: "Ticket de caisse",
    date: row.issued_at,
    amountXof: row.amount_xof,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: row.invoice_id,
    isArchived: false,
  }));
}

async function searchPayments(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("payments")
    .select("id, patient_id, invoice_id, amount_xof, method, status, paid_at, reference")
    .order("paid_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("reference", term);
  if (bounds.fromIso) request = request.gte("paid_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("paid_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "payments" as const,
    title: "Paiement",
    subtitle: row.reference,
    date: row.paid_at,
    amountXof: row.amount_xof,
    status: row.status,
    patientId: row.patient_id,
    invoiceId: row.invoice_id,
    isArchived: false,
  }));
}

async function searchDocuments(
  term: string | null,
  bounds: DateBounds,
): Promise<ArchiveItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("medical_documents")
    .select("id, patient_id, original_name, category, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);

  if (term) request = request.ilike("original_name", term);
  if (bounds.fromIso) request = request.gte("created_at", bounds.fromIso);
  if (bounds.toIso) request = request.lt("created_at", bounds.toIso);

  const { data } = await request;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: "documents" as const,
    title: row.original_name,
    subtitle: "Document médical",
    date: row.created_at,
    amountXof: null,
    status: row.category,
    patientId: row.patient_id,
    invoiceId: null,
    isArchived: false,
  }));
}

const SEARCHERS: Record<
  ArchiveCategory,
  (term: string | null, bounds: DateBounds) => Promise<ArchiveItem[]>
> = {
  patients: searchPatients,
  appointments: searchAppointments,
  consultations: searchConsultations,
  prescriptions: searchPrescriptions,
  invoices: searchInvoices,
  receipts: searchReceipts,
  payments: searchPayments,
  documents: searchDocuments,
};

export type ArchiveResult = ArchiveItem & { patientName: string | null };

export async function searchArchives(
  filter: ArchiveFilter,
  allowedCategories: readonly ArchiveCategory[],
): Promise<ArchiveResult[]> {
  const categories = filter.category
    ? allowedCategories.filter((category) => category === filter.category)
    : allowedCategories;

  if (categories.length === 0) {
    return [];
  }

  const term = likeTerm(filter.query);
  const bounds = dateBounds(filter.from, filter.to);

  const results = await Promise.all(
    categories.map((category) => SEARCHERS[category](term, bounds)),
  );
  const items = results.flat();

  const patientIds = [
    ...new Set(items.map((item) => item.patientId).filter((id): id is string => Boolean(id))),
  ];

  const supabase = await createClient();
  const patientsResult =
    patientIds.length > 0
      ? await supabase
          .from("patients")
          .select("id, first_name, last_name, patient_number")
          .in("id", patientIds)
      : { data: [] as { id: string; first_name: string; last_name: string; patient_number: string }[] };

  const patientById = new Map(
    (patientsResult.data ?? []).map((patient) => [
      patient.id,
      {
        name: `${patient.first_name} ${patient.last_name}`,
        number: patient.patient_number,
      },
    ]),
  );

  return items
    .map((item) => {
      const patient = item.patientId ? patientById.get(item.patientId) : undefined;
      return {
        ...item,
        patientName: patient ? `${patient.name} · ${patient.number}` : null,
      };
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 120);
}
