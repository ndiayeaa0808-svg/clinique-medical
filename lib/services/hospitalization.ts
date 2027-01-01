import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  isAccommodationCharge,
  type HospitalizationWorkspaceData,
  type WorkspaceCharge,
  type WorkspaceInvoice,
  type WorkspacePatient,
  type WorkspaceService,
  type WorkspaceStay,
} from "@/lib/hospitalization/workspace";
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

const WORKSPACE_STAY_LIMIT = 200;
const WORKSPACE_PATIENT_LIMIT = 500;

/**
 * Charge complète de l'onglet Hospitalisations : séjours, actes de soins,
 * factures, patients et catalogue de prestations. Le client met ces données
 * en cache (IndexedDB) pour fonctionner en ligne comme hors ligne.
 */
export async function getHospitalizationWorkspace(options: {
  canManage: boolean;
  canCancel: boolean;
}): Promise<HospitalizationWorkspaceData> {
  const supabase = await createClient();

  const [{ data: stayRows }, { data: serviceRows }] = await Promise.all([
    supabase
      .from("hospitalizations")
      .select("*")
      .order("admitted_at", { ascending: false })
      .limit(WORKSPACE_STAY_LIMIT),
    supabase
      .from("services")
      .select("id, name, price_xof, category")
      .eq("is_active", true)
      .neq("category", "consultation")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  const stays = stayRows ?? [];
  const stayIds = stays.map((stay) => stay.id);
  const invoiceIds = [
    ...new Set(stays.map((stay) => stay.invoice_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: itemRows }, { data: invoiceRows }] = await Promise.all([
    stayIds.length > 0
      ? supabase
          .from("invoice_items")
          .select(
            "id, invoice_id, service_id, hospitalization_id, hospitalization_kind, description, quantity, unit_price_xof, line_total_xof, charged_at",
          )
          .in("hospitalization_id", stayIds)
          .order("charged_at", { ascending: true })
      : Promise.resolve({ data: [] as InvoiceItemRow[] }),
    invoiceIds.length > 0
      ? supabase.from("invoices").select("*").in("id", invoiceIds)
      : Promise.resolve({ data: [] as InvoiceRow[] }),
  ]);

  const [{ data: patientRows }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(WORKSPACE_PATIENT_LIMIT),
  ]);

  const patientsById = new Map<string, WorkspacePatient>();
  for (const patient of patientRows ?? []) {
    patientsById.set(patient.id, {
      id: patient.id,
      firstName: patient.first_name,
      lastName: patient.last_name,
      patientNumber: patient.patient_number,
      phone: patient.phone ?? null,
    });
  }

  const missingPatientIds = [
    ...new Set(stays.map((stay) => stay.patient_id)),
  ].filter((id) => !patientsById.has(id));
  if (missingPatientIds.length > 0) {
    const { data: extraPatients } = await supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", missingPatientIds);
    for (const patient of extraPatients ?? []) {
      patientsById.set(patient.id, {
        id: patient.id,
        firstName: patient.first_name,
        lastName: patient.last_name,
        patientNumber: patient.patient_number,
        phone: patient.phone ?? null,
      });
    }
  }

  const charges: WorkspaceCharge[] = (itemRows ?? [])
    .filter(
      (item) =>
        item.hospitalization_id !== null &&
        !isAccommodationCharge(item),
    )
    .map((item) => ({
      id: item.id,
      hospitalizationId: item.hospitalization_id as string,
      invoiceId: item.invoice_id,
      serviceId: item.service_id,
      label: item.description,
      note: null,
      quantity: item.quantity,
      unitPriceXof: item.unit_price_xof,
      lineTotalXof: item.line_total_xof,
      chargedAt: item.charged_at,
    }));

  const mappedStays: WorkspaceStay[] = stays.map((stay) => ({
    id: stay.id,
    patientId: stay.patient_id,
    invoiceId: stay.invoice_id,
    admittedAt: stay.admitted_at,
    dischargedAt: stay.discharged_at,
    status: stay.status,
    ward: stay.ward,
    dailyRateXof: stay.daily_rate_xof,
    reason: stay.reason,
    notes: stay.notes,
    dischargeReason: stay.discharge_reason,
    cancelledAt: stay.cancelled_at,
    createdAt: stay.created_at,
  }));

  const invoices: WorkspaceInvoice[] = (invoiceRows ?? []).map((invoice) => ({
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    patientId: invoice.patient_id,
    status: invoice.status,
    subtotalXof: invoice.subtotal_xof,
    discountXof: invoice.discount_xof,
    totalXof: invoice.total_xof,
    amountPaidXof: invoice.amount_paid_xof,
    balanceXof: invoice.balance_xof,
    issuedAt: invoice.issued_at,
  }));

  const services: WorkspaceService[] = (serviceRows ?? []).map((service) => ({
    id: service.id,
    name: service.name,
    priceXof: service.price_xof,
    category: service.category,
  }));

  return {
    stays: mappedStays,
    charges,
    invoices,
    patients: [...patientsById.values()],
    services,
    canManage: options.canManage,
    canCancel: options.canCancel,
    generatedAt: new Date().toISOString(),
  };
}
