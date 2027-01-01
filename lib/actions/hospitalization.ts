"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { verifyClinicPin } from "@/lib/security/pin";
import { getCurrentDoctor } from "@/lib/services/doctor";
import { createClient } from "@/lib/supabase/server";
import {
  readServiceItemsFromFormData,
  toDatabaseServiceItems,
} from "@/lib/validations/service-items";
import {
  admitHospitalizationSchema,
  cancelHospitalizationSchema,
  dischargeHospitalizationSchema,
  hospitalizationChargesSchema,
  hospitalizationSnapshotSchema,
} from "@/lib/validations/hospitalization";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithSuccess(path: string, key: string, value: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set(key, value);
  redirect(`${target.pathname}${target.search}`);
}

function safeStayPath(value: string, fallback: string): string {
  return value.startsWith("/reception") || value.startsWith("/medecin") || value.startsWith("/admin")
    ? value
    : fallback;
}

function firstError(issues: { message: string }[]): string {
  return issues[0]?.message ?? "Données invalides.";
}

function revalidateStay(patientId: string) {
  for (const path of [
    `/reception/patients/${patientId}`,
    `/medecin/patients/${patientId}`,
    "/reception/hospitalisations",
    "/reception/factures",
    "/reception",
    "/medecin",
  ]) {
    revalidatePath(path);
  }
}

export async function syncHospitalizationFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeStayPath(read(formData, "redirectTo"), "/reception/hospitalisations");

  let rawPayload: unknown;
  try {
    rawPayload = JSON.parse(read(formData, "payload"));
  } catch {
    redirectWithError(redirectTo, "Séjour local illisible : données invalides.");
  }

  const parsed = hospitalizationSnapshotSchema.safeParse(rawPayload);
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error.issues));
  }

  await requireStayManagerOrError(redirectTo);

  const snapshot = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("sync_hospitalization", {
    p_id: snapshot.id,
    p_patient_id: snapshot.patientId,
    p_reason: snapshot.reason,
    p_ward: snapshot.ward,
    p_daily_rate_xof: snapshot.dailyRateXof,
    p_admitted_at: new Date(snapshot.admittedAt).toISOString(),
    p_notes: snapshot.notes,
    p_status: snapshot.status,
    p_discharged_at: snapshot.dischargedAt
      ? new Date(snapshot.dischargedAt).toISOString()
      : null,
    p_discharge_reason: snapshot.dischargeReason,
    p_discharge_notes: snapshot.dischargeNotes,
    p_discharge_item_id: snapshot.accommodationItemId,
    p_charges: snapshot.charges.map((charge) => ({
      id: charge.id,
      serviceId: charge.serviceId,
      label: charge.label,
      note: charge.note,
      unitPriceXof: charge.unitPriceXof,
      quantity: charge.quantity,
      chargedAt: new Date(charge.chargedAt).toISOString(),
    })),
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateStay(snapshot.patientId);
  revalidatePath("/reception/hospitalisations");
  redirectWithSuccess(redirectTo, "sejour", "synchronise");
}

async function requireStayManagerOrError(redirectTo: string) {
  const session = await getSessionContext();
  if (
    !session ||
    (!session.permissions.includes("medical_records.update") &&
      !session.permissions.includes("invoices.create"))
  ) {
    redirectWithError(redirectTo, "Accès refusé : gestion des séjours non autorisée.");
  }
  return session;
}

export async function admitHospitalizationFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeStayPath(
    read(formData, "redirectTo"),
    `/reception/patients/${patientId}`,
  );

  const parsed = admitHospitalizationSchema.safeParse({
    patientId,
    reason: read(formData, "reason"),
    ward: read(formData, "ward"),
    dailyRateXof: read(formData, "dailyRateXof") || "0",
    admittedAt: read(formData, "admittedAt"),
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error.issues));
  }

  const session = await requireStayManagerOrError(redirectTo);
  const doctorId =
    session.role === "doctor" || session.role === "admin"
      ? ((await getCurrentDoctor())?.id ?? null)
      : null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admit_hospitalization", {
    p_patient_id: parsed.data.patientId,
    p_reason: parsed.data.reason,
    p_ward: parsed.data.ward ? parsed.data.ward : null,
    p_daily_rate_xof: parsed.data.dailyRateXof,
    p_notes: parsed.data.notes ? parsed.data.notes : null,
    p_consultation_id: null,
    p_doctor_id: doctorId,
    p_admitted_at: parsed.data.admittedAt
      ? new Date(parsed.data.admittedAt).toISOString()
      : undefined,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateStay(parsed.data.patientId);
  redirectWithSuccess(redirectTo, "sejour", "admis");
}

export async function addHospitalizationChargeFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeStayPath(
    read(formData, "redirectTo"),
    `/reception/patients/${patientId}`,
  );

  const parsed = hospitalizationChargesSchema.safeParse({
    hospitalizationId: read(formData, "hospitalizationId"),
    items: readServiceItemsFromFormData(formData),
    note: read(formData, "note"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error.issues));
  }

  await requireStayManagerOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_hospitalization_charges", {
    p_hospitalization_id: parsed.data.hospitalizationId,
    p_items: toDatabaseServiceItems(parsed.data.items),
    p_note: parsed.data.note ? parsed.data.note : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  if (patientId) {
    revalidateStay(patientId);
  } else {
    revalidatePath("/reception/hospitalisations");
  }
  redirectWithSuccess(redirectTo, "sejour", "acte");
}

export async function dischargeHospitalizationFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeStayPath(
    read(formData, "redirectTo"),
    `/reception/patients/${patientId}`,
  );

  const parsed = dischargeHospitalizationSchema.safeParse({
    hospitalizationId: read(formData, "hospitalizationId"),
    dischargedAt: read(formData, "dischargedAt"),
    dischargeReason: read(formData, "dischargeReason"),
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error.issues));
  }

  await requireStayManagerOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("discharge_hospitalization", {
    p_hospitalization_id: parsed.data.hospitalizationId,
    p_discharged_at: parsed.data.dischargedAt
      ? new Date(parsed.data.dischargedAt).toISOString()
      : undefined,
    p_discharge_reason: parsed.data.dischargeReason ? parsed.data.dischargeReason : null,
    p_notes: parsed.data.notes ? parsed.data.notes : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  if (patientId) {
    revalidateStay(patientId);
  } else {
    revalidatePath("/reception/hospitalisations");
  }
  redirectWithSuccess(redirectTo, "sejour", "sortie");
}

export async function cancelHospitalizationFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = safeStayPath(
    read(formData, "redirectTo"),
    `/reception/patients/${patientId}`,
  );

  const parsed = cancelHospitalizationSchema.safeParse({
    hospitalizationId: read(formData, "hospitalizationId"),
    pin: read(formData, "pin"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error.issues));
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("invoices.cancel")) {
    redirectWithError(redirectTo, "Accès refusé : annulation de séjour non autorisée.");
  }

  if (!(await verifyClinicPin(parsed.data.pin))) {
    redirectWithError(
      redirectTo,
      "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir dans les paramètres.",
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_hospitalization", {
    p_hospitalization_id: parsed.data.hospitalizationId,
    p_pin: parsed.data.pin,
    p_reason: parsed.data.reason ? parsed.data.reason : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  if (patientId) {
    revalidateStay(patientId);
  } else {
    revalidatePath("/reception/hospitalisations");
  }
  redirectWithSuccess(redirectTo, "sejour", "annule");
}
