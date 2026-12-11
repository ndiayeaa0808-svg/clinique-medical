"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { getCurrentDoctor } from "@/lib/services/doctor";
import { createClient } from "@/lib/supabase/server";
import type { LabExam, LabRequestPriority } from "@/types/database";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

const MAX_EXAMS = 20;

export async function createLabRequestFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const fallback = `/medecin/consultations/${consultationId}`;
  const priority = (read(formData, "priority") || "normal") as LabRequestPriority;
  const clinicalNotes = read(formData, "clinicalNotes").trim().slice(0, 2000);

  if (!consultationId) {
    redirectWithError("/medecin", "Consultation introuvable.");
  }

  const names = formData.getAll("examName").map((value) => (typeof value === "string" ? value.trim() : ""));
  const notes = formData.getAll("examNotes").map((value) => (typeof value === "string" ? value.trim() : ""));

  const exams: LabExam[] = [];
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index] ?? "";
    if (!name) {
      continue;
    }
    exams.push({
      name: name.slice(0, 200),
      notes: notes[index] ? notes[index].slice(0, 300) : null,
    });
    if (exams.length >= MAX_EXAMS) {
      break;
    }
  }

  if (exams.length === 0) {
    redirectWithError(fallback, "Indiquez au moins un examen à réaliser.");
  }
  if (priority !== "normal" && priority !== "urgent") {
    redirectWithError(fallback, "Priorité invalide.");
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("lab_requests.create")) {
    redirectWithError(fallback, "Accès refusé : autorisation insuffisante.");
  }
  if (!session.profile.clinic_id) {
    redirectWithError(fallback, "Votre compte n'est rattaché à aucune clinique.");
  }

  const doctor = await getCurrentDoctor();
  if (!doctor) {
    redirectWithError(fallback, "Profil médecin introuvable.");
  }

  const supabase = await createClient();
  const { data: consultation } = await supabase
    .from("medical_consultations")
    .select("id, patient_id, doctor_id, status")
    .eq("id", consultationId)
    .maybeSingle();

  if (!consultation || consultation.doctor_id !== doctor.id) {
    redirectWithError(fallback, "Consultation introuvable.");
  }
  if (consultation.status !== "finalized" && consultation.status !== "amended") {
    redirectWithError(fallback, "Finalisez la consultation avant d'émettre une demande d'analyses.");
  }

  const { data: created, error } = await supabase
    .from("lab_requests")
    .insert({
      clinic_id: session.profile.clinic_id,
      patient_id: consultation.patient_id,
      doctor_id: doctor.id,
      consultation_id: consultation.id,
      priority,
      clinical_notes: clinicalNotes.length > 0 ? clinicalNotes : null,
      exams,
      created_by: session.user.id,
    })
    .select("id")
    .single();

  if (error || !created) {
    redirectWithError(fallback, error?.message ?? "Impossible d'enregistrer la demande.");
  }

  revalidatePath(fallback);
  revalidatePath("/medecin/analyses");
  redirect(`/medecin/analyses/${created.id}`);
}
