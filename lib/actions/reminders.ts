"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ReminderChannel, ReminderOutcome } from "@/types/database";

const CHANNELS: ReminderChannel[] = ["call", "whatsapp"];
const OUTCOMES: ReminderOutcome[] = ["sent", "reached", "no_answer", "callback"];

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function safeRedirect(value: string, fallback: string): string {
  return value.startsWith("/reception") || value.startsWith("/admin") ? value : fallback;
}

export async function logAppointmentReminderFormAction(formData: FormData): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const redirectTo = safeRedirect(read(formData, "redirectTo"), "/reception/planning");
  const channel = read(formData, "channel") as ReminderChannel;
  const outcome = (read(formData, "outcome") || "sent") as ReminderOutcome;
  const notes = read(formData, "notes").trim().slice(0, 280);

  if (!appointmentId) {
    redirectWithError(redirectTo, "Rendez-vous introuvable.");
  }
  if (!CHANNELS.includes(channel)) {
    redirectWithError(redirectTo, "Canal de rappel invalide.");
  }
  if (!OUTCOMES.includes(outcome)) {
    redirectWithError(redirectTo, "Résultat de rappel invalide.");
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("appointments.update")) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }
  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Votre compte n'est rattaché à aucune clinique.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("appointment_reminders").insert({
    clinic_id: session.profile.clinic_id,
    appointment_id: appointmentId,
    channel,
    outcome,
    notes: notes.length > 0 ? notes : null,
    created_by: session.user.id,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath("/reception/planning");
  revalidatePath("/admin/rendez-vous");

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("rappel", "1");
  redirect(`${target.pathname}${target.search}`);
}
