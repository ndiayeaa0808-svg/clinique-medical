"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  readServiceItemsFromFormData,
  toDatabaseServiceItems,
} from "@/lib/validations/service-items";
import { issueQueueTicketSchema, queueTicketStatusSchema } from "@/lib/validations/queue";
import type { QueueTicketStatus, VisitType } from "@/types/database";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Données invalides.";
}

function safeReceptionPath(value: string, fallback: string): string {
  return value.startsWith("/reception") ? value : fallback;
}

function safeStaffPath(value: string, fallback: string): string {
  return value.startsWith("/reception") || value.startsWith("/medecin") ? value : fallback;
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }
  return session;
}

export async function issueQueueTicketFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeReceptionPath(read(formData, "redirectTo"), "/reception");
  const parsed = issueQueueTicketSchema.safeParse({
    patientId: read(formData, "patientId"),
    doctorId: read(formData, "doctorId"),
    appointmentId: read(formData, "appointmentId"),
    visitType: read(formData, "visitType") || "walk_in",
    notes: read(formData, "notes"),
    items: readServiceItemsFromFormData(formData),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("queue.ticket.create", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_queue_ticket_with_services", {
    p_patient_id: parsed.data.patientId,
    p_services: toDatabaseServiceItems(parsed.data.items),
    p_doctor_id: parsed.data.doctorId ? parsed.data.doctorId : null,
    p_appointment_id: parsed.data.appointmentId ? parsed.data.appointmentId : null,
    p_visit_type: parsed.data.visitType as VisitType,
    p_notes: parsed.data.notes ? parsed.data.notes : null,
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de générer le ticket.");
  }

  for (const path of ["/reception", "/reception/file-attente", "/reception/patients"]) {
    revalidatePath(path);
  }
  revalidatePath(`/reception/patients/${parsed.data.patientId}`);

  redirect(`/reception/file-attente/${data.id}?cree=1`);
}

export async function setQueueTicketStatusFormAction(formData: FormData): Promise<void> {
  const ticketId = read(formData, "ticketId");
  const redirectTo = safeReceptionPath(
    read(formData, "redirectTo"),
    "/reception/file-attente",
  );
  const statusParsed = queueTicketStatusSchema.safeParse(read(formData, "status"));

  if (!ticketId || !statusParsed.success) {
    redirectWithError(redirectTo, "Statut invalide.");
  }

  await requirePermissionOrError("queue.manage", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_queue_ticket_status", {
    p_ticket_id: ticketId,
    p_status: statusParsed.data as QueueTicketStatus,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  for (const path of ["/reception", "/reception/file-attente"]) {
    revalidatePath(path);
  }

  redirect(redirectTo);
}

/**
 * Termine un ticket d'accueil. Accessible au médecin concerné (sans
 * `queue.manage`) et à la réception/administration (avec `queue.manage`).
 * La lecture passe par la session (RLS + isolation clinique) ; l'écriture se
 * fait via le client administrateur, le trigger `enforce_clinic_id` conservant
 * le `clinic_id` existant.
 */
export async function completeQueueTicketFormAction(formData: FormData): Promise<void> {
  const ticketId = read(formData, "ticketId");
  const redirectTo = safeStaffPath(read(formData, "redirectTo"), "/medecin/patients");

  if (!ticketId) {
    redirectWithError(redirectTo, "Ticket invalide.");
  }

  const session = await getSessionContext();
  if (!session) {
    redirectWithError(redirectTo, "Session expirée, reconnectez-vous.");
  }

  const canManage = session.permissions.includes("queue.manage");
  const isDoctor = session.role === "doctor";

  if (!canManage && !isDoctor) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }

  const supabase = await createClient();
  const { data: ticket, error: readError } = await supabase
    .from("queue_tickets")
    .select("id, status, doctor_id, patient_id, started_at")
    .eq("id", ticketId)
    .maybeSingle();

  if (readError || !ticket) {
    redirectWithError(redirectTo, "Ticket introuvable.");
  }

  if (ticket.status === "completed") {
    redirect(redirectTo);
  }

  if (ticket.status === "cancelled" || ticket.status === "no_show") {
    redirectWithError(redirectTo, "Ce ticket est déjà clôturé.");
  }

  if (!canManage) {
    const { data: doctor } = await supabase
      .from("doctors")
      .select("id")
      .eq("profile_id", session.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (!doctor || ticket.doctor_id !== doctor.id) {
      redirectWithError(redirectTo, "Ce ticket n'est pas rattaché à votre file.");
    }
  }

  const now = new Date().toISOString();
  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("queue_tickets")
    .update({
      status: "completed",
      started_at: ticket.started_at ?? now,
      completed_at: now,
    })
    .eq("id", ticketId);

  if (updateError) {
    redirectWithError(redirectTo, updateError.message);
  }

  for (const path of ["/medecin/patients", "/reception", "/reception/file-attente", "/reception/patients"]) {
    revalidatePath(path);
  }
  revalidatePath(`/reception/patients/${ticket.patient_id}`);

  redirect(redirectTo);
}
