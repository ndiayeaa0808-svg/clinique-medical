"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { isValidPinFormat, verifyClinicPin } from "@/lib/security/pin";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentStatus, PaymentMethod, SexType, VisitType } from "@/types/database";
import {
  checkInSchema,
  createPatientSchema,
  staffBookAppointmentSchema,
} from "@/lib/validations/reception";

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
  return value.startsWith("/reception") || value.startsWith("/admin/rendez-vous")
    ? value
    : fallback;
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Vous n'avez pas les droits nécessaires pour cette action.");
  }
  return session;
}

const receptionStatusSchema = z.enum(["confirmed", "checked_in", "cancelled", "no_show"]);

const PAYMENT_METHODS = ["cash", "wave", "orange_money", "other"] as const;

function parsePaymentMethod(value: string): PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value)
    ? (value as PaymentMethod)
    : "cash";
}

export async function receptionUpdateAppointmentStatusFormAction(
  formData: FormData,
): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const redirectTo = safeReceptionPath(read(formData, "redirectTo"), "/reception/planning");
  const statusParsed = receptionStatusSchema.safeParse(read(formData, "status"));

  if (!statusParsed.success || !appointmentId) {
    redirectWithError(redirectTo, "Statut invalide.");
  }

  await requirePermissionOrError("appointments.update", redirectTo);

  if (statusParsed.data === "cancelled") {
    const pin = read(formData, "pin");
    if (!isValidPinFormat(pin) || !(await verifyClinicPin(pin))) {
      redirectWithError(
        redirectTo,
        "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir dans les paramètres.",
      );
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_set_appointment_status", {
    p_appointment_id: appointmentId,
    p_status: statusParsed.data as AppointmentStatus,
    p_reason: read(formData, "reason") || null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  for (const path of [
    "/reception",
    "/reception/planning",
    "/reception/file-attente",
    "/admin/rendez-vous",
  ]) {
    revalidatePath(path);
  }

  redirect(redirectTo);
}

export async function createPatientFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/reception/patients/nouveau";
  const parsed = createPatientSchema.safeParse({
    firstName: read(formData, "firstName"),
    lastName: read(formData, "lastName"),
    dateOfBirth: read(formData, "dateOfBirth"),
    sex: read(formData, "sex") || "unknown",
    phone: read(formData, "phone"),
    email: read(formData, "email"),
    address: read(formData, "address"),
    emergencyContactName: read(formData, "emergencyContactName"),
    emergencyContactPhone: read(formData, "emergencyContactPhone"),
    patientType: read(formData, "patientType") || "permanent",
    additionalInfo: read(formData, "additionalInfo"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const session = await requirePermissionOrError("patients.create", redirectTo);
  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Aucune clinique associée à votre compte.");
  }

  const supabase = await createClient();

  const { data: duplicates, error: duplicateError } = await supabase.rpc("find_duplicate_patient", {
    p_clinic_id: session.profile.clinic_id,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
    p_phone: parsed.data.phone ? parsed.data.phone : null,
    p_email: parsed.data.email ? parsed.data.email : null,
    p_date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
  });

  if (duplicateError) {
    redirectWithError(redirectTo, "Impossible de vérifier les doublons. Réessayez.");
  }

  const duplicate = duplicates?.[0];
  if (duplicate) {
    redirect(`/reception/patients/${duplicate.id}?doublon=1`);
  }

  const { data, error } = await supabase
    .from("patients")
    .insert({
      first_name: parsed.data.firstName,
      last_name: parsed.data.lastName,
      date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
      sex: parsed.data.sex as SexType,
      phone: parsed.data.phone ? parsed.data.phone : null,
      email: parsed.data.email ? parsed.data.email : null,
      address: parsed.data.address ? parsed.data.address : null,
      emergency_contact_name: parsed.data.emergencyContactName
        ? parsed.data.emergencyContactName
        : null,
      emergency_contact_phone: parsed.data.emergencyContactPhone
        ? parsed.data.emergencyContactPhone
        : null,
      patient_type: parsed.data.patientType,
      additional_info: parsed.data.additionalInfo ? parsed.data.additionalInfo : null,
      created_by: session.profile.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de créer le patient.");
  }

  revalidatePath("/reception/patients");
  if (read(formData, "redirectMode") === "guichet") {
    redirect(`/reception/guichet/${data.id}?cree=1`);
  }
  redirect(`/reception/patients/${data.id}?cree=1`);
}

/**
 * Enregistrement d'un arrivant : crée (ou réutilise) le dossier patient puis
 * génère la facture de la prestation. Le dossier reste « en attente » dans la
 * liste d'accueil jusqu'à l'encaissement, avant ou après la consultation.
 */
export async function checkInFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/reception/accueil";
  const parsed = checkInSchema.safeParse({
    firstName: read(formData, "firstName"),
    lastName: read(formData, "lastName"),
    dateOfBirth: read(formData, "dateOfBirth"),
    sex: read(formData, "sex") || "unknown",
    phone: read(formData, "phone"),
    email: read(formData, "email"),
    address: read(formData, "address"),
    emergencyContactName: read(formData, "emergencyContactName"),
    emergencyContactPhone: read(formData, "emergencyContactPhone"),
    patientType: read(formData, "patientType") || "permanent",
    additionalInfo: read(formData, "additionalInfo"),
    serviceId: read(formData, "serviceId"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const session = await requirePermissionOrError("patients.create", redirectTo);
  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Aucune clinique associée à votre compte.");
  }

  if (
    !session.permissions.includes("patients.create") ||
    !session.permissions.includes("invoices.create")
  ) {
    redirectWithError(
      redirectTo,
      "Votre compte n'a pas les droits nécessaires pour enregistrer un arrivant.",
    );
  }

  const supabase = await createClient();

  const { data: duplicates, error: duplicateError } = await supabase.rpc("find_duplicate_patient", {
    p_clinic_id: session.profile.clinic_id,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
    p_phone: parsed.data.phone ? parsed.data.phone : null,
    p_email: parsed.data.email ? parsed.data.email : null,
    p_date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
  });

  if (duplicateError) {
    redirectWithError(redirectTo, "Impossible de vérifier les doublons. Réessayez.");
  }

  let patientId: string | null = duplicates?.[0]?.id ?? null;
  const usedExisting = Boolean(patientId);

  if (!patientId) {
    const { data, error } = await supabase
      .from("patients")
      .insert({
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
        sex: parsed.data.sex as SexType,
        phone: parsed.data.phone ? parsed.data.phone : null,
        email: parsed.data.email ? parsed.data.email : null,
        address: parsed.data.address ? parsed.data.address : null,
        emergency_contact_name: parsed.data.emergencyContactName
          ? parsed.data.emergencyContactName
          : null,
        emergency_contact_phone: parsed.data.emergencyContactPhone
          ? parsed.data.emergencyContactPhone
          : null,
        patient_type: parsed.data.patientType,
        additional_info: parsed.data.additionalInfo ? parsed.data.additionalInfo : null,
        created_by: session.profile.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      redirectWithError(redirectTo, error?.message ?? "Impossible de créer le patient.");
    }

    patientId = data.id;
  }

  const { data: invoice, error: invoiceError } = await supabase.rpc("staff_create_invoice", {
    p_patient_id: patientId,
    p_service_id: parsed.data.serviceId,
    p_quantity: 1,
    p_discount_xof: 0,
    p_due_days: 0,
  });

  if (invoiceError || !invoice) {
    redirectWithError(redirectTo, invoiceError?.message ?? "Impossible de créer la facture.");
  }

  for (const path of [
    "/reception/accueil",
    "/reception",
    "/reception/factures",
    "/reception/patients",
    `/reception/patients/${patientId}`,
  ]) {
    revalidatePath(path);
  }

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("ok", "1");
  target.searchParams.set("facture", invoice.id);
  if (usedExisting) {
    target.searchParams.set("existant", "1");
  }
  redirect(`${target.pathname}${target.search}`);
}

/**
 * Guichet – étape 1 : enregistre l'arrivant (identité + service consulté),
 * crée la facture de la prestation puis lui attribue immédiatement un ticket
 * d'attente. Redirige vers l'étape 2 où la réception peut imprimer le ticket
 * ou le reçu (facture).
 */
export async function guichetCheckInFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/reception";
  const parsed = checkInSchema.safeParse({
    firstName: read(formData, "firstName"),
    lastName: read(formData, "lastName"),
    dateOfBirth: read(formData, "dateOfBirth"),
    sex: read(formData, "sex") || "unknown",
    phone: read(formData, "phone"),
    email: read(formData, "email"),
    address: read(formData, "address"),
    emergencyContactName: read(formData, "emergencyContactName"),
    emergencyContactPhone: read(formData, "emergencyContactPhone"),
    patientType: read(formData, "patientType") || "permanent",
    additionalInfo: read(formData, "additionalInfo"),
    serviceId: read(formData, "serviceId"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const doctorId = read(formData, "doctorId");
  const paymentOption = read(formData, "paymentOption") === "later" ? "later" : "now";
  const session = await requirePermissionOrError("patients.create", redirectTo);
  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Aucune clinique associée à votre compte.");
  }

  if (
    !session.permissions.includes("invoices.create") ||
    !session.permissions.includes("queue.ticket.create")
  ) {
    redirectWithError(
      redirectTo,
      "Votre compte n'a pas les droits nécessaires pour enregistrer un arrivant.",
    );
  }

  if (paymentOption === "now" && !session.permissions.includes("payments.create")) {
    redirectWithError(
      redirectTo,
      "Votre compte n'a pas les droits nécessaires pour encaisser un paiement.",
    );
  }

  const supabase = await createClient();

  const { data: duplicates, error: duplicateError } = await supabase.rpc("find_duplicate_patient", {
    p_clinic_id: session.profile.clinic_id,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
    p_phone: parsed.data.phone ? parsed.data.phone : null,
    p_email: parsed.data.email ? parsed.data.email : null,
    p_date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
  });

  if (duplicateError) {
    redirectWithError(redirectTo, "Impossible de vérifier les doublons. Réessayez.");
  }

  let patientId: string | null = duplicates?.[0]?.id ?? null;

  if (!patientId) {
    const { data, error } = await supabase
      .from("patients")
      .insert({
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        date_of_birth: parsed.data.dateOfBirth ? parsed.data.dateOfBirth : null,
        sex: parsed.data.sex as SexType,
        phone: parsed.data.phone ? parsed.data.phone : null,
        email: parsed.data.email ? parsed.data.email : null,
        address: parsed.data.address ? parsed.data.address : null,
        emergency_contact_name: parsed.data.emergencyContactName
          ? parsed.data.emergencyContactName
          : null,
        emergency_contact_phone: parsed.data.emergencyContactPhone
          ? parsed.data.emergencyContactPhone
          : null,
        patient_type: parsed.data.patientType,
        additional_info: parsed.data.additionalInfo ? parsed.data.additionalInfo : null,
        created_by: session.profile.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      redirectWithError(redirectTo, error?.message ?? "Impossible de créer le patient.");
    }

    patientId = data.id;
  }

  const { data: invoice, error: invoiceError } = await supabase.rpc("staff_create_invoice", {
    p_patient_id: patientId,
    p_service_id: parsed.data.serviceId,
    p_quantity: 1,
    p_discount_xof: 0,
    p_due_days: 0,
  });

  if (invoiceError || !invoice) {
    redirectWithError(redirectTo, invoiceError?.message ?? "Impossible de créer la facture.");
  }

  const { data: ticket, error: ticketError } = await supabase.rpc("issue_queue_ticket", {
    p_patient_id: patientId,
    p_doctor_id: doctorId ? doctorId : null,
    p_service_id: parsed.data.serviceId,
    p_appointment_id: null,
    p_visit_type: "walk_in" as VisitType,
    p_notes: null,
  });

  if (ticketError || !ticket) {
    redirectWithError(redirectTo, ticketError?.message ?? "Impossible de générer le ticket.");
  }

  const target = new URL("/reception/guichet/etape-2", "http://localhost");
  target.searchParams.set("patientId", patientId);
  target.searchParams.set("facture", invoice.id);
  target.searchParams.set("ticket", ticket.id);

  if (paymentOption === "now") {
    const { error: paymentError } = await supabase.rpc("record_invoice_payment", {
      p_invoice_id: invoice.id,
      p_amount_xof: invoice.total_xof,
      p_method: parsePaymentMethod(read(formData, "paymentMethod")),
      p_reference: null,
      p_notes: null,
    });

    if (paymentError) {
      target.searchParams.set("erreur", paymentError.message);
      redirect(`${target.pathname}${target.search}`);
    }

    target.searchParams.set("paiement", "1");
  }

  for (const path of [
    "/reception",
    "/reception/file-attente",
    "/reception/factures",
    "/reception/patients",
    `/reception/patients/${patientId}`,
  ]) {
    revalidatePath(path);
  }

  if (paymentOption === "now") {
    revalidatePath("/reception/caisse");
  }

  redirect(`${target.pathname}${target.search}`);
}

export async function staffBookAppointmentFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeReceptionPath(
    read(formData, "redirectTo"),
    patientId ? `/reception/patients/${patientId}` : "/reception/planning",
  );

  const parsed = staffBookAppointmentSchema.safeParse({
    patientId,
    serviceId: read(formData, "serviceId"),
    doctorId: read(formData, "doctorId"),
    startsAt: read(formData, "startsAt"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requirePermissionOrError("appointments.create", redirectTo);

  const doctorId =
    parsed.data.doctorId && parsed.data.doctorId.length > 0 ? parsed.data.doctorId : null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_book_appointment", {
    p_patient_id: parsed.data.patientId,
    p_doctor_id: doctorId,
    p_service_id: parsed.data.serviceId,
    p_starts_at: new Date(parsed.data.startsAt).toISOString(),
    p_reason: parsed.data.reason ? parsed.data.reason : null,
    p_confirm: true,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  for (const path of [
    "/reception",
    "/reception/planning",
    "/reception/file-attente",
    "/reception/patients",
    redirectTo,
  ]) {
    revalidatePath(path);
  }

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("rdv", "1");
  redirect(`${target.pathname}${target.search}`);
}
