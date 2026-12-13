"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { verifyClinicPin } from "@/lib/security/pin";
import { createClient } from "@/lib/supabase/server";
import { createInvoiceSchema, paymentSchema } from "@/lib/validations/billing";
import type { PaymentMethod } from "@/types/database";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function firstError(fieldErrors: Record<string, string[]>): string {
  for (const messages of Object.values(fieldErrors)) {
    if (messages.length > 0) {
      return messages[0];
    }
  }
  return "Données invalides.";
}

function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function safeReceptionPath(value: string, fallback: string): string {
  return value.startsWith("/reception") ? value : fallback;
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Vous n'avez pas les droits nécessaires pour cette action.");
  }
  return session;
}

export async function createInvoiceFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeReceptionPath(
    `/reception/patients/${patientId}/factures/nouvelle`,
    "/reception/factures",
  );

  const parsed = createInvoiceSchema.safeParse({
    patientId,
    serviceId: read(formData, "serviceId"),
    quantity: read(formData, "quantity"),
    discountXof: read(formData, "discountXof"),
    dueDays: read(formData, "dueDays"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requirePermissionOrError("invoices.create", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_create_invoice", {
    p_patient_id: parsed.data.patientId,
    p_service_id: parsed.data.serviceId,
    p_quantity: parsed.data.quantity,
    p_discount_xof: Number(parsed.data.discountXof ?? 0),
    p_due_days: Number(parsed.data.dueDays ?? 0),
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de créer la facture.");
  }

  revalidatePath("/reception/factures");
  revalidatePath(`/reception/patients/${parsed.data.patientId}`);
  redirect(`/reception/factures/${data.id}?cree=1`);
}

const quickPaySchema = z.object({
  patientId: z.string().regex(/^[0-9a-f-]{36}$/i, "Patient invalide"),
  serviceId: z.string().regex(/^[0-9a-f-]{36}$/i, "Prestation invalide"),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  amountXof: z.coerce.number({ message: "Montant invalide" }).int().min(1, "Montant invalide"),
  method: z.enum(["cash", "wave", "orange_money", "other"]),
  reference: z.string().trim().max(120).optional().or(z.literal("")),
});

/**
 * Encaissement express : crée la facture ET enregistre le paiement en une seule
 * action, puis redirige vers le ticket de caisse (imprimable en thermique).
 */
export async function quickPayFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeReceptionPath(`/reception/guichet/${patientId}`, "/reception/guichet");

  const parsed = quickPaySchema.safeParse({
    patientId,
    serviceId: read(formData, "serviceId"),
    quantity: read(formData, "quantity") || "1",
    amountXof: read(formData, "amountXof"),
    method: read(formData, "method") || "cash",
    reference: read(formData, "reference"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requirePermissionOrError("payments.create", redirectTo);

  const supabase = await createClient();

  const { data: invoice, error: invoiceError } = await supabase.rpc("staff_create_invoice", {
    p_patient_id: parsed.data.patientId,
    p_service_id: parsed.data.serviceId,
    p_quantity: parsed.data.quantity,
    p_discount_xof: 0,
    p_due_days: 0,
  });

  if (invoiceError || !invoice) {
    redirectWithError(redirectTo, invoiceError?.message ?? "Impossible de créer la facture.");
  }

  const { data: payment, error: paymentError } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: invoice.id,
    p_amount_xof: parsed.data.amountXof,
    p_method: parsed.data.method as PaymentMethod,
    p_reference: parsed.data.reference ? parsed.data.reference : null,
    p_notes: null,
  });

  if (paymentError || !payment) {
    redirectWithError(redirectTo, paymentError?.message ?? "Impossible d'enregistrer le paiement.");
  }

  for (const path of ["/reception", "/reception/factures", "/reception/caisse", redirectTo]) {
    revalidatePath(path);
  }

  const { data: receipt } = await supabase
    .from("cash_receipts")
    .select("id")
    .eq("payment_id", payment.id)
    .maybeSingle();

  if (receipt?.id) {
    redirect(`/reception/caisse/${receipt.id}?paiement=1`);
  }

  redirect(`/reception/factures/${invoice.id}?paiement=1`);
}

const payBalanceSchema = z.object({
  invoiceId: z.string().regex(/^[0-9a-f-]{36}$/i, "Facture invalide"),
  method: z.enum(["cash", "wave", "orange_money", "other"]),
});

/**
 * Encaissement en un clic du solde restant d'une facture « en attente ».
 * Utilisable avant ou après la consultation, depuis la liste d'accueil.
 */
export async function payInvoiceBalanceFormAction(formData: FormData): Promise<void> {
  const invoiceId = read(formData, "invoiceId");
  const redirectTo = safeReceptionPath(read(formData, "redirectTo"), "/reception/accueil");

  const parsed = payBalanceSchema.safeParse({
    invoiceId,
    method: read(formData, "method") || "cash",
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requirePermissionOrError("payments.create", redirectTo);

  const supabase = await createClient();
  const { data: invoice, error: readError } = await supabase
    .from("invoices")
    .select("id, balance_xof, status")
    .eq("id", parsed.data.invoiceId)
    .maybeSingle();

  if (readError || !invoice) {
    redirectWithError(redirectTo, "Facture introuvable.");
  }

  if (invoice.balance_xof <= 0) {
    redirectWithError(redirectTo, "Cette facture est déjà soldée.");
  }

  const { data: payment, error: paymentError } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: invoice.id,
    p_amount_xof: invoice.balance_xof,
    p_method: parsed.data.method as PaymentMethod,
    p_reference: null,
    p_notes: null,
  });

  if (paymentError || !payment) {
    redirectWithError(redirectTo, paymentError?.message ?? "Paiement impossible.");
  }

  for (const path of [
    "/reception",
    "/reception/accueil",
    "/reception/factures",
    "/reception/caisse",
    redirectTo,
  ]) {
    revalidatePath(path);
  }

  const { data: receipt } = await supabase
    .from("cash_receipts")
    .select("id")
    .eq("payment_id", payment.id)
    .maybeSingle();

  if (receipt?.id) {
    redirect(`/reception/caisse/${receipt.id}?paiement=1`);
  }

  redirect(`/reception/factures/${invoice.id}?paiement=1`);
}

function safeBillingPath(value: string, fallback: string): string {
  return value.startsWith("/reception") || value.startsWith("/admin/factures") ? value : fallback;
}

const cancelInvoiceSchema = z.object({
  invoiceId: z.string().regex(/^[0-9a-f-]{36}$/i, "Facture invalide"),
  reason: z.string().trim().max(300, "Motif trop long (300 caractères max).").optional(),
  pin: z.string().trim().regex(/^\d{4,6}$/, "Code PIN requis (4 à 6 chiffres)."),
});

/**
 * Annule une facture, y compris déjà payée. Un code PIN est exigé ; les
 * paiements encaissés sont remboursés et les reçus annulés.
 */
export async function cancelInvoiceFormAction(formData: FormData): Promise<void> {
  const invoiceId = read(formData, "invoiceId");
  const redirectTo = safeBillingPath(
    read(formData, "redirectTo"),
    `/reception/factures/${invoiceId}`,
  );

  const parsed = cancelInvoiceSchema.safeParse({
    invoiceId,
    reason: read(formData, "reason"),
    pin: read(formData, "pin"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("invoices.cancel")) {
    redirectWithError(redirectTo, "Vous n'êtes pas autorisé à annuler une facture.");
  }

  if (!(await verifyClinicPin(parsed.data.pin))) {
    redirectWithError(
      redirectTo,
      "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir dans les paramètres.",
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_invoice_secure", {
    p_invoice_id: parsed.data.invoiceId,
    p_pin: parsed.data.pin,
    p_reason: parsed.data.reason ? parsed.data.reason : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  for (const path of [
    "/reception",
    "/reception/accueil",
    "/reception/factures",
    "/reception/caisse",
    "/admin/factures",
    "/admin/statistiques",
    redirectTo,
  ]) {
    revalidatePath(path);
  }

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("annulee", "1");
  redirect(`${target.pathname}${target.search}`);
}

const updateInvoiceSchema = z.object({
  invoiceId: z.string().regex(/^[0-9a-f-]{36}$/i, "Facture invalide"),
  discountXof: z.coerce
    .number({ message: "Remise invalide" })
    .int("Remise invalide")
    .min(0, "Remise invalide")
    .max(10_000_000, "Remise trop élevée"),
  pin: z.string().trim().regex(/^\d{4,6}$/, "Code PIN requis (4 à 6 chiffres)."),
});

export async function updateInvoiceFormAction(formData: FormData): Promise<void> {
  const invoiceId = read(formData, "invoiceId");
  const fallback = `/reception/factures/${invoiceId}`;
  const redirectTo = safeBillingPath(read(formData, "redirectTo"), fallback);

  const parsed = updateInvoiceSchema.safeParse({
    invoiceId,
    discountXof: read(formData, "discountXof"),
    pin: read(formData, "pin"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const itemIds = formData.getAll("itemId").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const unitPrices = formData.getAll("unitPriceXof").map(String);

  if (
    itemIds.length !== quantities.length ||
    itemIds.length !== unitPrices.length
  ) {
    redirectWithError(redirectTo, "Lignes de facture invalides.");
  }

  const items: { id: string; quantity: number; unit_price_xof: number }[] = [];
  for (let index = 0; index < itemIds.length; index += 1) {
    const quantity = Number(quantities[index]);
    const unitPrice = Number(unitPrices[index]);
    if (
      !itemIds[index] ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isInteger(unitPrice) ||
      unitPrice < 0
    ) {
      redirectWithError(redirectTo, "Ligne de facture invalide.");
    }
    items.push({
      id: itemIds[index],
      quantity,
      unit_price_xof: unitPrice,
    });
  }

  await requirePermissionOrError("invoices.update", redirectTo);

  if (!(await verifyClinicPin(parsed.data.pin))) {
    redirectWithError(
      redirectTo,
      "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir dans les paramètres.",
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_update_invoice", {
    p_invoice_id: parsed.data.invoiceId,
    p_pin: parsed.data.pin,
    p_discount_xof: parsed.data.discountXof,
    p_items: items,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath("/reception/factures");
  revalidatePath(`/reception/factures/${parsed.data.invoiceId}`);

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("modifie", "1");
  redirect(`${target.pathname}${target.search}`);
}

export async function recordPaymentFormAction(formData: FormData): Promise<void> {
  const invoiceId = read(formData, "invoiceId");
  const fallback = `/reception/factures/${invoiceId}`;
  const redirectTo = safeReceptionPath(read(formData, "redirectTo"), fallback);
  const target = new URL(redirectTo, "http://localhost");

  const parsed = paymentSchema.safeParse({
    invoiceId,
    amountXof: read(formData, "amountXof"),
    method: read(formData, "method"),
    reference: read(formData, "reference"),
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requirePermissionOrError("payments.create", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: parsed.data.invoiceId,
    p_amount_xof: parsed.data.amountXof,
    p_method: parsed.data.method as PaymentMethod,
    p_reference: parsed.data.reference ? parsed.data.reference : null,
    p_notes: parsed.data.notes ? parsed.data.notes : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath("/reception");
  revalidatePath("/reception/factures");
  revalidatePath(target.pathname);

  target.searchParams.set("paiement", "1");
  redirect(`${target.pathname}${target.search}`);
}
