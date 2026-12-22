import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  HospitalizationRow,
  InvoiceItemRow,
  InvoiceRow,
  PatientRow,
  ServiceRow,
} from "@/types/database";

export type ActiveHospitalization = {
  hospitalization: HospitalizationRow;
  invoice: InvoiceRow | null;
  items: InvoiceItemRow[];
  totalChargesXof: number;
};

export type ActiveHospitalizationListItem = {
  hospitalization: HospitalizationRow;
  patient: Pick<PatientRow, "id" | "first_name" | "last_name" | "patient_number" | "phone"> | null;
  invoice: InvoiceRow | null;
};

/**
 * Prestations facturables pendant un séjour (tous les actes sauf les
 * consultations, qui restent facturées via le parcours de consultation).
 */
export async function getCareServices(): Promise<ServiceRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .neq("category", "consultation")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  return data ?? [];
}

export async function getActiveHospitalization(
  patientId: string,
): Promise<ActiveHospitalization | null> {
  const supabase = await createClient();
  const { data: stay } = await supabase
    .from("hospitalizations")
    .select("*")
    .eq("patient_id", patientId)
    .eq("status", "admitted")
    .maybeSingle();

  if (!stay) {
    return null;
  }

  const [{ data: items }, invoiceResult] = await Promise.all([
    supabase
      .from("invoice_items")
      .select("*")
      .eq("hospitalization_id", stay.id)
      .order("charged_at", { ascending: true }),
    stay.invoice_id
      ? supabase.from("invoices").select("*").eq("id", stay.invoice_id).maybeSingle()
      : Promise.resolve({ data: null as InvoiceRow | null }),
  ]);

  const chargeItems = items ?? [];

  return {
    hospitalization: stay,
    invoice: invoiceResult.data ?? null,
    items: chargeItems,
    totalChargesXof: chargeItems.reduce((sum, item) => sum + item.line_total_xof, 0),
  };
}

export async function getPatientHospitalizations(
  patientId: string,
): Promise<HospitalizationRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("hospitalizations")
    .select("*")
    .eq("patient_id", patientId)
    .order("admitted_at", { ascending: false })
    .limit(50);
  return data ?? [];
}

export async function getActiveHospitalizations(): Promise<ActiveHospitalizationListItem[]> {
  const supabase = await createClient();
  const { data: stays } = await supabase
    .from("hospitalizations")
    .select("*")
    .eq("status", "admitted")
    .order("admitted_at", { ascending: true });

  const rows = stays ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const invoiceIds = [
    ...new Set(rows.map((row) => row.invoice_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: patients }, invoicesResult] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", patientIds),
    invoiceIds.length > 0
      ? supabase.from("invoices").select("*").in("id", invoiceIds)
      : Promise.resolve({ data: [] as InvoiceRow[] }),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const invoiceById = new Map((invoicesResult.data ?? []).map((invoice) => [invoice.id, invoice]));

  return rows.map((hospitalization) => ({
    hospitalization,
    patient: patientById.get(hospitalization.patient_id) ?? null,
    invoice: hospitalization.invoice_id
      ? (invoiceById.get(hospitalization.invoice_id) ?? null)
      : null,
  }));
}
