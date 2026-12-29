"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { isValidPinFormat, verifyClinicPin } from "@/lib/security/pin";
import { createClient } from "@/lib/supabase/server";

const patientIdSchema = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  "Patient invalide",
);

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function safePatientPath(value: string, fallback: string): string {
  return value.startsWith("/reception/patients") || value.startsWith("/medecin/patients")
    ? value
    : fallback;
}

export async function setPatientArchiveFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const archived = read(formData, "archived") === "true";
  const fallback = `/reception/patients/${patientId}`;
  const redirectTo = safePatientPath(read(formData, "redirectTo"), fallback);

  const parsedId = patientIdSchema.safeParse(patientId);
  if (!parsedId.success) {
    redirectWithError(redirectTo, "Patient invalide.");
  }

  const session = await getSessionContext();
  const requiredPermission = archived ? "patients.delete" : "patients.update";
  if (!session || !session.permissions.includes(requiredPermission)) {
    redirectWithError(
      redirectTo,
      archived
        ? "Accès refusé : archivage non autorisé."
        : "Accès refusé : restauration non autorisée.",
    );
  }

  if (archived) {
    const pin = read(formData, "pin");
    if (!isValidPinFormat(pin) || !(await verifyClinicPin(pin))) {
      redirectWithError(
        redirectTo,
        "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir.",
      );
    }
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("patients")
    .update({
      is_archived: archived,
      archived_at: archived ? new Date().toISOString() : null,
    })
    .eq("id", parsedId.data);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  for (const path of [
    "/reception/patients",
    "/reception",
    `/reception/patients/${parsedId.data}`,
    "/archives",
  ]) {
    revalidatePath(path);
  }

  redirect(redirectTo);
}

const hospitalizationSchema = z.object({
  patientId: patientIdSchema,
  admittedAt: z
    .string()
    .trim()
    .min(1, "La date d'admission est requise.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Date d'admission invalide."),
  dischargedAt: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || !Number.isNaN(Date.parse(value)),
      "Date de sortie invalide.",
    ),
  ward: z.string().trim().max(120, "Service trop long (120 caractères max).").optional(),
  reason: z
    .string()
    .trim()
    .min(3, "Le motif d'hospitalisation est requis.")
    .max(300, "Motif trop long (300 caractères max)."),
  notes: z.string().trim().max(1000, "Notes trop longues (1000 caractères max).").optional(),
});

export async function recordHospitalizationFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const fallback = `/reception/patients/${patientId}`;
  const redirectTo = safePatientPath(read(formData, "redirectTo"), fallback);

  const parsed = hospitalizationSchema.safeParse({
    patientId,
    admittedAt: read(formData, "admittedAt"),
    dischargedAt: read(formData, "dischargedAt") || undefined,
    ward: read(formData, "ward") || undefined,
    reason: read(formData, "reason"),
    notes: read(formData, "notes") || undefined,
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Données invalides.";
    redirectWithError(redirectTo, message);
  }

  const session = await getSessionContext();
  const allowedPermissions = parsed.data.dischargedAt
    ? ["medical_records.update", "patients.update"]
    : ["medical_records.update", "invoices.create"];
  if (
    !session ||
    !allowedPermissions.some((permission) => session.permissions.includes(permission))
  ) {
    redirectWithError(
      redirectTo,
      "Accès refusé : enregistrement d'hospitalisation non autorisé.",
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_hospitalization", {
    p_patient_id: parsed.data.patientId,
    p_admitted_at: new Date(parsed.data.admittedAt).toISOString(),
    p_discharged_at: parsed.data.dischargedAt
      ? new Date(parsed.data.dischargedAt).toISOString()
      : null,
    p_ward: parsed.data.ward ? parsed.data.ward : null,
    p_reason: parsed.data.reason,
    p_notes: parsed.data.notes ? parsed.data.notes : null,
    p_doctor_id: null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath(`/reception/patients/${parsed.data.patientId}`);
  revalidatePath(`/medecin/patients/${parsed.data.patientId}`);
  redirect(redirectTo);
}
