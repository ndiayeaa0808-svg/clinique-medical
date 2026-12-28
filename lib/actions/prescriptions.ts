"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import {
  buildConflictSearchParams,
  extractVersionConflict,
  parseExpectedVersion,
} from "@/lib/medical/versioning";
import { createClient } from "@/lib/supabase/server";
import {
  cancelPrescriptionSchema,
  directLabRequestSchema,
  directPrescriptionSchema,
  labRequestSchema,
  labResultsSchema,
  labStatusUpdateSchema,
  prescriptionSchema,
} from "@/lib/validations/doctor";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithSuccess(path: string, key: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set(key, "1");
  redirect(`${target.pathname}${target.search}`);
}

function handlePrescriptionRpcError(
  error: { code?: string | null; message?: string; details?: string | null } | null,
  path: string,
  fallback: { id: string; expectedVersion: number; operation?: string },
): never {
  const conflict = extractVersionConflict(error, {
    entity: "prescription",
    id: fallback.id,
    expectedVersion: fallback.expectedVersion,
    operation: fallback.operation,
  });
  if (conflict) {
    const target = new URL(path, "http://localhost");
    for (const [key, value] of buildConflictSearchParams(conflict)) {
      target.searchParams.set(key, value);
    }
    redirect(`${target.pathname}${target.search}`);
  }
  redirectWithError(path, error?.message ?? "Enregistrement impossible.");
}

function safeMedicalPath(value: string, fallback: string): string {
  return value.startsWith("/medecin/") || value.startsWith("/reception/") ? value : fallback;
}

function firstError(error: z.ZodError): string {
  for (const issue of error.issues) {
    if (issue.message) return issue.message;
  }
  return "Données invalides.";
}

function parseJsonPayload(formData: FormData): unknown {
  const raw = read(formData, "payload");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }
  return session;
}

function revalidateMedicalPaths(extra: string[] = []) {
  for (const path of [
    "/medecin",
    "/medecin/consultations",
    "/medecin/ordonnances",
    "/medecin/analyses",
    "/medecin/patients",
    "/reception/analyses",
    "/reception/ordonnances",
    "/reception/patients",
    "/reception/dossiers",
    ...extra,
  ]) {
    revalidatePath(path);
  }
}

function toPrescriptionItemPayload(items: z.infer<typeof prescriptionSchema>["items"]) {
  return items.map((item) => ({
    catalog_medication_id: item.catalogMedicationId ? item.catalogMedicationId : null,
    medication_name: item.medicationName,
    presentation: item.presentation ? item.presentation : null,
    dosage: item.dosage ? item.dosage : null,
    form: item.form ? item.form : null,
    route: item.route ? item.route : null,
    frequency: item.frequency ? item.frequency : null,
    duration: item.duration ? item.duration : null,
    quantity: item.quantity ? item.quantity : null,
    instructions: item.instructions ? item.instructions : null,
  }));
}

async function savePrescriptionDraft(
  redirectTo: string,
  input: z.infer<typeof prescriptionSchema>,
) {
  await requirePermissionOrError("prescriptions.create", redirectTo);
  if (input.prescriptionId && !input.expectedVersion) {
    redirectWithError(redirectTo, "Version de l'ordonnance manquante. Rechargez la page.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_prescription_draft", {
    p_prescription_id: input.prescriptionId ? input.prescriptionId : null,
    p_consultation_id: input.consultationId,
    p_general_instructions: input.generalInstructions ? input.generalInstructions : null,
    p_items: toPrescriptionItemPayload(input.items),
    p_expected_version: input.expectedVersion ?? null,
  });

  if (error || !data) {
    if (error && input.prescriptionId && input.expectedVersion) {
      handlePrescriptionRpcError(
        error,
        `/medecin/ordonnances/${input.prescriptionId}`,
        {
          id: input.prescriptionId,
          expectedVersion: input.expectedVersion,
          operation: "save_prescription_draft",
        },
      );
    }
    redirectWithError(redirectTo, error?.message ?? "Impossible d'enregistrer le brouillon.");
  }
  return data;
}

export async function savePrescriptionDraftFormAction(formData: FormData): Promise<void> {
  const payload = parseJsonPayload(formData);
  const fallbackConsultationId =
    payload && typeof payload === "object" && "consultationId" in payload
      ? String((payload as { consultationId?: unknown }).consultationId ?? "")
      : "";
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    fallbackConsultationId ? `/medecin/consultations/${fallbackConsultationId}` : "/medecin/ordonnances",
  );

  const parsed = prescriptionSchema.safeParse(payload ?? {
    consultationId: read(formData, "consultationId"),
    prescriptionId: read(formData, "prescriptionId"),
    generalInstructions: read(formData, "generalInstructions"),
    items: [],
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  const saved = await savePrescriptionDraft(redirectTo, parsed.data);
  revalidateMedicalPaths([
    `/medecin/consultations/${parsed.data.consultationId}`,
    `/medecin/ordonnances/${saved.id}`,
  ]);
  redirectWithSuccess(`/medecin/ordonnances/${saved.id}`, "brouillon");
}

export async function issuePrescriptionFormAction(formData: FormData): Promise<void> {
  const payload = parseJsonPayload(formData);
  const prescriptionIdField = read(formData, "prescriptionId");
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    prescriptionIdField ? `/medecin/ordonnances/${prescriptionIdField}` : "/medecin/ordonnances",
  );

  let targetId = prescriptionIdField;
  let expectedVersion = parseExpectedVersion(read(formData, "expectedVersion"));

  if (payload) {
    const parsed = prescriptionSchema.safeParse(payload);
    if (!parsed.success) {
      redirectWithError(redirectTo, firstError(parsed.error));
    }
    const saved = await savePrescriptionDraft(redirectTo, parsed.data);
    targetId = saved.id;
    expectedVersion = saved.version;
  }

  if (!targetId) {
    redirectWithError(redirectTo, "Ordonnance introuvable.");
  }

  if (!expectedVersion) {
    redirectWithError(
      `/medecin/ordonnances/${targetId}`,
      "Version de l'ordonnance manquante. Rechargez la page.",
    );
  }

  await requirePermissionOrError("prescriptions.create", redirectTo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_prescription", {
    p_prescription_id: targetId,
    p_expected_version: expectedVersion,
  });

  if (error || !data) {
    handlePrescriptionRpcError(error, `/medecin/ordonnances/${targetId}`, {
      id: targetId,
      expectedVersion,
      operation: "issue_prescription",
    });
  }

  revalidateMedicalPaths([`/medecin/ordonnances/${targetId}`]);
  redirectWithSuccess(`/medecin/ordonnances/${targetId}`, "emise");
}

export async function cancelPrescriptionFormAction(formData: FormData): Promise<void> {
  const prescriptionId = read(formData, "prescriptionId");
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    prescriptionId ? `/medecin/ordonnances/${prescriptionId}` : "/medecin/ordonnances",
  );

  const parsed = cancelPrescriptionSchema.safeParse({
    prescriptionId,
    reason: read(formData, "reason"),
  });
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("prescriptions.create", redirectTo);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_prescription", {
    p_prescription_id: parsed.data.prescriptionId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateMedicalPaths([`/medecin/ordonnances/${parsed.data.prescriptionId}`]);
  redirectWithSuccess(redirectTo, "annulee");
}

export async function saveLabRequestDraftFormAction(formData: FormData): Promise<void> {
  const payload = parseJsonPayload(formData);
  const fallbackConsultationId =
    payload && typeof payload === "object" && "consultationId" in payload
      ? String((payload as { consultationId?: unknown }).consultationId ?? "")
      : "";
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    fallbackConsultationId ? `/medecin/consultations/${fallbackConsultationId}` : "/medecin/analyses",
  );

  const parsed = labRequestSchema.safeParse(payload ?? {
    consultationId: read(formData, "consultationId"),
    requestId: read(formData, "requestId"),
    priority: read(formData, "priority") || "normal",
    clinicalNotes: read(formData, "clinicalNotes"),
    sampleInstructions: read(formData, "sampleInstructions"),
    exams: [],
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("lab_requests.create", redirectTo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_lab_request_draft", {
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

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible d'enregistrer le brouillon.");
  }

  revalidateMedicalPaths([
    `/medecin/consultations/${parsed.data.consultationId}`,
    `/medecin/analyses/${data.id}`,
  ]);
  redirectWithSuccess(`/medecin/analyses/${data.id}`, "brouillon");
}

export async function submitLabRequestFormAction(formData: FormData): Promise<void> {
  const payload = parseJsonPayload(formData);
  const requestIdField = read(formData, "requestId");
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    requestIdField ? `/medecin/analyses/${requestIdField}` : "/medecin/analyses",
  );

  let targetId = requestIdField;

  if (payload) {
    const parsed = labRequestSchema.safeParse(payload);
    if (!parsed.success) {
      redirectWithError(redirectTo, firstError(parsed.error));
    }
    await requirePermissionOrError("lab_requests.create", redirectTo);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_lab_request_draft", {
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
    if (error || !data) {
      redirectWithError(redirectTo, error?.message ?? "Impossible d'enregistrer la demande.");
    }
    targetId = data.id;
  }

  if (!targetId) {
    redirectWithError(redirectTo, "Demande d'analyses introuvable.");
  }

  await requirePermissionOrError("lab_requests.create", redirectTo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_lab_request", {
    p_request_id: targetId,
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de transmettre la demande.");
  }

  revalidateMedicalPaths([`/medecin/analyses/${targetId}`]);
  redirectWithSuccess(`/medecin/analyses/${targetId}`, "transmise");
}

export async function updateLabRequestStatusFormAction(formData: FormData): Promise<void> {
  const requestId = read(formData, "requestId");
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    requestId ? `/medecin/analyses/${requestId}` : "/medecin/analyses",
  );

  const parsed = labStatusUpdateSchema.safeParse({
    requestId,
    status: read(formData, "status"),
    note: read(formData, "note"),
  });
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError(
    parsed.data.status === "validated" ? "lab_requests.validate" : "lab_requests.process",
    redirectTo,
  );
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_lab_request_status", {
    p_request_id: parsed.data.requestId,
    p_status: parsed.data.status,
    p_note: parsed.data.note ? parsed.data.note : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateMedicalPaths([`/medecin/analyses/${requestId}`, `/reception/analyses/${requestId}`]);
  redirectWithSuccess(redirectTo, "statut");
}

export async function recordLabResultsFormAction(formData: FormData): Promise<void> {
  const requestId = read(formData, "requestId");
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    requestId ? `/medecin/analyses/${requestId}` : "/medecin/analyses",
  );

  const parsed = labResultsSchema.safeParse({
    requestId,
    resultsSummary: read(formData, "resultsSummary"),
  });
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("lab_requests.process", redirectTo);
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_lab_results", {
    p_request_id: parsed.data.requestId,
    p_results_summary: parsed.data.resultsSummary ? parsed.data.resultsSummary : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateMedicalPaths([`/medecin/analyses/${requestId}`, `/reception/analyses/${requestId}`]);
  redirectWithSuccess(redirectTo, "resultats");
}

export async function createDirectPrescriptionFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeMedicalPath(
    read(formData, "redirectTo"),
    "/medecin/ordonnances/nouvelle",
  );
  const payload = parseJsonPayload(formData);

  const parsed = directPrescriptionSchema.safeParse(payload ?? { patientId: "", items: [] });
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("prescriptions.create", redirectTo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_direct_prescription", {
    p_patient_id: parsed.data.patientId,
    p_general_instructions: parsed.data.generalInstructions
      ? parsed.data.generalInstructions
      : null,
    p_items: parsed.data.items.map((item) => ({
      catalog_medication_id: item.catalogMedicationId ? item.catalogMedicationId : null,
      medication_name: item.medicationName,
      presentation: item.presentation ? item.presentation : null,
      dosage: item.dosage,
      form: item.form ? item.form : null,
      route: item.route ? item.route : null,
      frequency: item.frequency,
      duration: item.duration,
      quantity: item.quantity ? item.quantity : null,
      instructions: item.instructions ? item.instructions : null,
    })),
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible d'émettre l'ordonnance.");
  }

  revalidateMedicalPaths([
    `/medecin/ordonnances/${data.id}`,
    `/medecin/patients/${parsed.data.patientId}`,
  ]);
  redirect(`/medecin/ordonnances/${data.id}?emise=1&imprimer=1`);
}

export async function createDirectLabRequestFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeMedicalPath(read(formData, "redirectTo"), "/medecin/analyses/nouvelle");
  const payload = parseJsonPayload(formData);

  const parsed = directLabRequestSchema.safeParse(payload ?? { patientId: "", exams: [] });
  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(parsed.error));
  }

  await requirePermissionOrError("lab_requests.create", redirectTo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_direct_lab_request", {
    p_patient_id: parsed.data.patientId,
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

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de créer la demande.");
  }

  revalidateMedicalPaths([
    `/medecin/analyses/${data.id}`,
    `/medecin/patients/${parsed.data.patientId}`,
  ]);
  redirect(`/medecin/analyses/${data.id}?transmise=1&imprimer=1`);
}
