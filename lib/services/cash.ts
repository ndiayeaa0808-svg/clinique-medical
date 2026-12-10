import "server-only";

import { createClient } from "@/lib/supabase/server";
import { addDaysToIsoDate, todayInDakar } from "@/lib/utils/format";
import type {
  CashReceiptRow,
  InvoiceRow,
  PatientRow,
  PaymentMethod,
  ReceiptStatus,
} from "@/types/database";

const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "wave", "orange_money", "other"];

export type PaymentMethodTotal = {
  method: PaymentMethod;
  total: number;
  count: number;
};

export type CashSummary = {
  todayTotal: number;
  todayCount: number;
  myTodayTotal: number;
  myTodayCount: number;
  monthTotal: number;
  monthCount: number;
  byMethod: PaymentMethodTotal[];
};

/**
 * Aperçu des encaissements pour le comptoir : total du jour, part de
 * l'utilisateur connecté et cumul du mois en cours.
 */
export async function getCashSummary(userId?: string): Promise<CashSummary> {
  const supabase = await createClient();
  const today = todayInDakar();
  const todayStart = `${today}T00:00:00.000Z`;
  const tomorrowStart = `${addDaysToIsoDate(today, 1)}T00:00:00.000Z`;
  const monthStart = `${today.slice(0, 7)}-01T00:00:00.000Z`;

  const [todayResult, monthResult] = await Promise.all([
    supabase
      .from("payments")
      .select("amount_xof, method, recorded_by")
      .eq("status", "confirmed")
      .gte("paid_at", todayStart)
      .lt("paid_at", tomorrowStart),
    supabase
      .from("payments")
      .select("amount_xof")
      .eq("status", "confirmed")
      .gte("paid_at", monthStart),
  ]);

  const todayPayments = todayResult.data ?? [];
  const monthPayments = monthResult.data ?? [];

  const methodMap = new Map<PaymentMethod, { total: number; count: number }>();
  for (const method of PAYMENT_METHODS) {
    methodMap.set(method, { total: 0, count: 0 });
  }

  let todayTotal = 0;
  let myTodayTotal = 0;
  let myTodayCount = 0;

  for (const payment of todayPayments) {
    todayTotal += payment.amount_xof;
    const entry = methodMap.get(payment.method) ?? { total: 0, count: 0 };
    entry.total += payment.amount_xof;
    entry.count += 1;
    methodMap.set(payment.method, entry);

    if (userId && payment.recorded_by === userId) {
      myTodayTotal += payment.amount_xof;
      myTodayCount += 1;
    }
  }

  const monthTotal = monthPayments.reduce((sum, payment) => sum + payment.amount_xof, 0);

  return {
    todayTotal,
    todayCount: todayPayments.length,
    myTodayTotal,
    myTodayCount,
    monthTotal,
    monthCount: monthPayments.length,
    byMethod: PAYMENT_METHODS.map((method) => ({
      method,
      total: methodMap.get(method)?.total ?? 0,
      count: methodMap.get(method)?.count ?? 0,
    })),
  };
}

type PatientSummary = Pick<
  PatientRow,
  "id" | "first_name" | "last_name" | "patient_number" | "phone"
>;

type InvoiceSummary = Pick<
  InvoiceRow,
  "id" | "invoice_number" | "total_xof" | "amount_paid_xof" | "balance_xof" | "status"
>;

export type CashReceiptItem = CashReceiptRow & {
  patient: PatientSummary | null;
  invoiceNumber: string | null;
};

export type CashReceiptDetail = {
  receipt: CashReceiptRow;
  patient: PatientRow | null;
  invoice: InvoiceSummary | null;
  issuerName: string | null;
};

async function enrichReceipts(rows: CashReceiptRow[]): Promise<CashReceiptItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const supabase = await createClient();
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

export async function getCashReceipts(
  filter: { status?: ReceiptStatus; date?: string } = {},
): Promise<CashReceiptItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("cash_receipts")
    .select("*")
    .order("issued_at", { ascending: false })
    .limit(100);

  if (filter.status) {
    request = request.eq("status", filter.status);
  }
  if (filter.date) {
    request = request
      .gte("issued_at", `${filter.date}T00:00:00.000Z`)
      .lt("issued_at", `${addDaysToIsoDate(filter.date, 1)}T00:00:00.000Z`);
  }

  const { data } = await request;
  return enrichReceipts(data ?? []);
}

export async function getCashReceipt(id: string): Promise<CashReceiptDetail | null> {
  const supabase = await createClient();
  const { data: receipt } = await supabase
    .from("cash_receipts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!receipt) {
    return null;
  }

  const [patientResult, invoiceResult, issuerResult] = await Promise.all([
    supabase.from("patients").select("*").eq("id", receipt.patient_id).maybeSingle(),
    supabase
      .from("invoices")
      .select("id, invoice_number, total_xof, amount_paid_xof, balance_xof, status")
      .eq("id", receipt.invoice_id)
      .maybeSingle(),
    receipt.issued_by
      ? supabase
          .from("profiles")
          .select("first_name, last_name")
          .eq("id", receipt.issued_by)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const issuer = issuerResult.data;
  return {
    receipt,
    patient: patientResult.data ?? null,
    invoice: invoiceResult.data ?? null,
    issuerName: issuer ? `${issuer.first_name} ${issuer.last_name}` : null,
  };
}
