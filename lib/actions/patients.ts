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
