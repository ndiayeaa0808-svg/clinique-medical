"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { labExamCatalogSchema, medicationCatalogSchema } from "@/lib/validations/medical-catalog";

const REDIRECT_TO = "/admin/catalogues";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(message: string): never {
  redirect(`${REDIRECT_TO}?erreur=${encodeURIComponent(message)}`);
}

function redirectWithSuccess(key: string): never {
  redirect(`${REDIRECT_TO}?${key}=1`);
}

function mapWriteError(error: { code?: string; message: string }, duplicateMessage: string): string {
  if (error.code === "23505") return duplicateMessage;
  if (error.code === "23514") return "Valeur hors limites. Vérifiez les champs du formulaire.";
  return error.message;
}

async function requireCatalogManager() {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes("catalog.manage")) {
    redirectWithError("Vous n'avez pas les droits nécessaires pour gérer les catalogues.");
  }
  if (!session.profile.clinic_id) {
    redirectWithError("Votre compte n'est rattaché à aucune clinique.");
  }
  return { session, clinicId: session.profile.clinic_id };
}

function revalidateMedicalCatalog() {
  for (const path of [
    "/admin/catalogues",
    "/medecin/consultations",
    "/medecin/ordonnances",
    "/medecin/analyses",
  ]) {
    revalidatePath(path);
  }
}

export async function saveMedicationCatalogFormAction(formData: FormData): Promise<void> {
  const parsed = medicationCatalogSchema.safeParse({
    medicationId: read(formData, "medicationId"),
    name: read(formData, "name"),
    dosage: read(formData, "dosage"),
    form: read(formData, "form"),
    presentation: read(formData, "presentation"),
    route: read(formData, "route"),
    notes: read(formData, "notes"),
    sortOrder: read(formData, "sortOrder") || "0",
    isActive: read(formData, "isActive") || "true",
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const { session, clinicId } = await requireCatalogManager();
  const supabase = await createClient();
  const payload = {
    name: parsed.data.name,
    dosage: parsed.data.dosage ? parsed.data.dosage : null,
    form: parsed.data.form ? parsed.data.form : null,
    presentation: parsed.data.presentation ? parsed.data.presentation : null,
    route: parsed.data.route ? parsed.data.route : null,
    notes: parsed.data.notes ? parsed.data.notes : null,
    sort_order: parsed.data.sortOrder,
    is_active: parsed.data.isActive,
  };

  const { error } = parsed.data.medicationId
    ? await supabase.from("medication_catalog").update(payload).eq("id", parsed.data.medicationId)
    : await supabase
        .from("medication_catalog")
        .insert({ ...payload, clinic_id: clinicId, created_by: session.user.id });

  if (error) {
    redirectWithError(
      mapWriteError(error, "Ce médicament (nom, dosage, forme) existe déjà dans le catalogue."),
    );
  }

  revalidateMedicalCatalog();
  redirectWithSuccess(parsed.data.medicationId ? "maj" : "cree");
}

export async function saveLabExamCatalogFormAction(formData: FormData): Promise<void> {
  const parsed = labExamCatalogSchema.safeParse({
    examId: read(formData, "examId"),
    category: read(formData, "category"),
    name: read(formData, "name"),
    sampleType: read(formData, "sampleType"),
    preparation: read(formData, "preparation"),
    sortOrder: read(formData, "sortOrder") || "0",
    isActive: read(formData, "isActive") || "true",
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const { session, clinicId } = await requireCatalogManager();
  const supabase = await createClient();
  const payload = {
    category: parsed.data.category,
    name: parsed.data.name,
    sample_type: parsed.data.sampleType ? parsed.data.sampleType : null,
    preparation: parsed.data.preparation ? parsed.data.preparation : null,
    sort_order: parsed.data.sortOrder,
    is_active: parsed.data.isActive,
  };

  const { error } = parsed.data.examId
    ? await supabase.from("lab_exam_catalog").update(payload).eq("id", parsed.data.examId)
    : await supabase
        .from("lab_exam_catalog")
        .insert({ ...payload, clinic_id: clinicId, created_by: session.user.id });

  if (error) {
    redirectWithError(
      mapWriteError(error, "Cet examen (catégorie et nom) existe déjà dans le catalogue."),
    );
  }

  revalidateMedicalCatalog();
  redirectWithSuccess(parsed.data.examId ? "maj" : "cree");
}
