"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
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

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }
  return session;
}

export async function issueQueueTicketFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/reception/file-attente/nouveau";
  const parsed = issueQueueTicketSchema.safeParse({
    patientId: read(formData, "patientId"),
    doctorId: read(formData, "doctorId"),
    serviceId: read(formData, "serviceId"),
    appointmentId: read(formData, "appointmentId"),
    visitType: read(formData, "visitType") || "walk_in",
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("queue.ticket.create", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_queue_ticket", {
    p_patient_id: parsed.data.patientId,
    p_doctor_id: parsed.data.doctorId ? parsed.data.doctorId : null,
    p_service_id: parsed.data.serviceId ? parsed.data.serviceId : null,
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
