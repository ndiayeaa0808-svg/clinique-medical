"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { labRequestSchema } from "@/lib/validations/doctor";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function revalidateLab(extra: string[] = []) {
  for (const path of [
    "/medecin",
    "/medecin/consultations",
    "/medecin/analyses",
    "/reception/analyses",
    "/medecin/patients",
    "/reception/patients",
    ...extra,
  ]) {
    revalidatePath(path);
  }
}

export async function createLabRequestFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const fallback = consultationId ? `/medecin/consultations/${consultationId}` : "/medecin";

  const names = formData
    .getAll("examName")
    .map((value) => (typeof value === "string" ? value.trim() : ""));
  const notes = formData
    .getAll("examNotes")
    .map((value) => (typeof value === "string" ? value.trim() : ""));

  const exams = names
    .map((name, index) => ({
      name,
      notes: notes[index] ?? "",
    }))
    .filter((exam) => exam.name.length > 0);

  const parsed = labRequestSchema.safeParse({
    consultationId,
    requestId: read(formData, "requestId"),
    priority: read(formData, "priority") || "normal",
    clinicalNotes: read(formData, "clinicalNotes"),
    sampleInstructions: read(formData, "sampleInstructions"),
    exams,
  });

  if (!parsed.success) {
    redirectWithError(fallback, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("lab_requests.create")) {
    redirectWithError(fallback, "Accès refusé : autorisation insuffisante.");
  }

  const supabase = await createClient();
  const { data: saved, error: saveError } = await supabase.rpc("save_lab_request_draft", {
    p_request_id: parsed.data.requestId ? parsed.data.requestId : null,
    p_consultation_id: parsed.data.consultationId,
    p_priority: parsed.data.priority,
    p_clinical_notes: parsed.data.clinicalNotes ? parsed.data.clinicalNotes : null,
    p_sample_instructions: parsed.data.sampleInstructions
      ? parsed.data.sampleInstructions
      : null,
    p_exams: parsed.data.exams.map((exam) => ({
      name: exam.name,
      notes: exam.notes ? exam.notes : null,
    })),
  });

  if (saveError || !saved) {
    redirectWithError(fallback, saveError?.message ?? "Impossible d'enregistrer la demande.");
  }

  const { data: submitted, error: submitError } = await supabase.rpc("submit_lab_request", {
    p_request_id: saved.id,
  });

  if (submitError || !submitted) {
    redirectWithError(
      `/medecin/analyses/${saved.id}`,
      submitError?.message ?? "Impossible de transmettre la demande.",
    );
  }

  revalidateLab([fallback, `/medecin/analyses/${saved.id}`]);
  redirect(`/medecin/analyses/${saved.id}`);
}
