"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import {
  buildConflictSearchParams,
  extractVersionConflict,
  parseExpectedVersion,
  type MedicaDraftEntity,
  type VersionConflict,
} from "@/lib/medical/versioning";
import { getCurrentDoctor } from "@/lib/services/doctor";
import { createClient } from "@/lib/supabase/server";
import {
  allergySchema,
  amendConsultationSchema,
  blockedSlotSchema,
  diagnosisSchema,
  directConsultationSchema,
  leaveSchema,
  medicalRecordSchema,
  saveConsultationSchema,
  scheduleSchema,
} from "@/lib/validations/doctor";
import type { AppointmentStatus } from "@/types/database";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithConflict(path: string, conflict: VersionConflict): never {
  const target = new URL(path, "http://localhost");
  for (const [key, value] of buildConflictSearchParams(conflict)) {
    target.searchParams.set(key, value);
  }
  redirect(`${target.pathname}${target.search}`);
}

function handleMedicalRpcError(
  error: { code?: string | null; message?: string; details?: string | null } | null,
  path: string,
  fallback: {
    entity: MedicaDraftEntity;
    id: string;
    expectedVersion: number;
    operation?: string;
  },
): never {
  const conflict = extractVersionConflict(error, fallback);
  if (conflict) {
    redirectWithConflict(path, conflict);
  }
  redirectWithError(path, error?.message ?? "Enregistrement impossible.");
}

function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function firstError(fieldErrors: Record<string, string[]>): string {
  for (const messages of Object.values(fieldErrors)) {
    if (messages.length > 0) {
      return messages[0];
    }
  }
  return "Données invalides.";
}

async function requireDoctorOrError(redirectTo: string) {
  const session = await getSessionContext();
  if (!session || (session.role !== "doctor" && session.role !== "admin")) {
    redirectWithError(redirectTo, "Accès réservé aux médecins.");
  }
  const doctor = await getCurrentDoctor();
  if (!doctor) {
    redirectWithError(redirectTo, "Profil médecin introuvable.");
  }
  return { session, doctor };
}

function revalidateDoctor(extra: string[] = []) {
  for (const path of [
    "/medecin",
    "/medecin/agenda",
    "/medecin/patients",
    "/medecin/rendez-vous",
    "/medecin/file-attente",
    "/medecin/consultations",
    "/medecin/ordonnances",
    "/medecin/analyses",
    "/medecin/historique",
    ...extra,
  ]) {
    revalidatePath(path);
  }
}

const appointmentStatusSchema = z.enum([
  "confirmed",
  "checked_in",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
]);

export async function updateAppointmentStatusFormAction(formData: FormData): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const redirectTo = read(formData, "redirectTo") || "/medecin/agenda";
  const statusParsed = appointmentStatusSchema.safeParse(read(formData, "status"));

  if (!statusParsed.success || !appointmentId) {
    redirectWithError(redirectTo, "Statut invalide.");
  }

  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("doctor_set_appointment_status", {
    p_appointment_id: appointmentId,
    p_status: statusParsed.data as AppointmentStatus,
    p_reason: read(formData, "reason") || null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor();
  redirect(redirectTo);
}

export async function takeChargeFormAction(formData: FormData): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const redirectTo = read(formData, "redirectTo") || "/medecin";

  if (!appointmentId) {
    redirectWithError(redirectTo, "Rendez-vous invalide.");
  }

  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("take_appointment_charge", {
    p_appointment_id: appointmentId,
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Prise en charge impossible.");
  }

  revalidateDoctor([
    `/medecin/rendez-vous/${appointmentId}`,
    `/medecin/consultations/${data.id}`,
  ]);
  redirect(`/medecin/consultations/${data.id}`);
}

export async function transferChargeFormAction(formData: FormData): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const newDoctorId = read(formData, "newDoctorId");
  const reason = read(formData, "reason");
  const redirectTo = read(formData, "redirectTo") || "/medecin";

  if (!appointmentId || !newDoctorId) {
    redirectWithError(redirectTo, "Informations de transfert incomplètes.");
  }

  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_appointment_charge", {
    p_appointment_id: appointmentId,
    p_new_doctor_id: newDoctorId,
    p_reason: reason || null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([`/medecin/rendez-vous/${appointmentId}`]);
  redirect(`${redirectTo}?transfere=1`);
}

export async function startConsultationFormAction(formData: FormData): Promise<void> {
  const appointmentId = read(formData, "appointmentId");
  const redirectTo = read(formData, "redirectTo") || "/medecin/agenda";

  if (!appointmentId) {
    redirectWithError(redirectTo, "Rendez-vous invalide.");
  }

  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_consultation", {
    p_appointment_id: appointmentId,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor();
  redirect(`/medecin/consultations/${data.id}`);
}

export async function startDirectConsultationFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = patientId ? `/medecin/patients/${patientId}` : "/medecin/patients";

  const parsed = directConsultationSchema.safeParse({ patientId });
  if (!parsed.success) {
    redirectWithError(redirectTo, "Patient invalide.");
  }

  const { session } = await requireDoctorOrError(redirectTo);
  if (!session.permissions.includes("consultations.create")) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_direct_consultation", {
    p_patient_id: parsed.data.patientId,
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de démarrer la consultation.");
  }

  revalidateDoctor([
    `/medecin/patients/${parsed.data.patientId}`,
    `/medecin/consultations/${data.id}`,
  ]);
  redirect(`/medecin/consultations/${data.id}`);
}

export async function saveConsultationFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const redirectTo = `/medecin/consultations/${consultationId}`;

  const parsed = saveConsultationSchema.safeParse({
    consultationId,
    expectedVersion: read(formData, "expectedVersion"),
    chiefComplaint: read(formData, "chiefComplaint"),
    symptoms: read(formData, "symptoms"),
    observations: read(formData, "observations"),
    bloodPressure: read(formData, "bloodPressure"),
    temperature: read(formData, "temperature"),
    weight: read(formData, "weight"),
    height: read(formData, "height"),
    pulse: read(formData, "pulse"),
    diagnosisSummary: read(formData, "diagnosisSummary"),
    treatmentPlan: read(formData, "treatmentPlan"),
    recommendations: read(formData, "recommendations"),
    followUpDate: read(formData, "followUpDate"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requireDoctorOrError(redirectTo);

  const vitalSigns: Record<string, string> = {};
  for (const [key, value] of [
    ["blood_pressure", parsed.data.bloodPressure],
    ["temperature", parsed.data.temperature],
    ["weight", parsed.data.weight],
    ["height", parsed.data.height],
    ["pulse", parsed.data.pulse],
  ] as const) {
    if (value) vitalSigns[key] = value;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_consultation_draft", {
    p_consultation_id: parsed.data.consultationId,
    p_chief_complaint: parsed.data.chiefComplaint ?? "",
    p_symptoms: parsed.data.symptoms ?? "",
    p_observations: parsed.data.observations ?? "",
    p_vital_signs: vitalSigns,
    p_diagnosis_summary: parsed.data.diagnosisSummary ?? "",
    p_treatment_plan: parsed.data.treatmentPlan ?? "",
    p_recommendations: parsed.data.recommendations ?? "",
    p_follow_up_date: parsed.data.followUpDate ? parsed.data.followUpDate : null,
    p_expected_version: parsed.data.expectedVersion,
  });

  if (error) {
    handleMedicalRpcError(error, redirectTo, {
      entity: "consultation",
      id: parsed.data.consultationId,
      expectedVersion: parsed.data.expectedVersion,
      operation: "save_consultation",
    });
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?enregistre=1`);
}

export async function finalizeConsultationFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const redirectTo = `/medecin/consultations/${consultationId}`;
  const expectedVersion = parseExpectedVersion(read(formData, "expectedVersion"));
  if (!expectedVersion) {
    redirectWithError(redirectTo, "Version de la consultation manquante. Rechargez la page.");
  }
  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("finalize_consultation", {
    p_consultation_id: consultationId,
    p_expected_version: expectedVersion,
  });

  if (error) {
    handleMedicalRpcError(error, redirectTo, {
      entity: "consultation",
      id: consultationId,
      expectedVersion,
      operation: "finalize_consultation",
    });
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?finalise=1`);
}

export async function amendConsultationFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const redirectTo = `/medecin/consultations/${consultationId}`;

  const parsed = amendConsultationSchema.safeParse({
    consultationId,
    expectedVersion: read(formData, "expectedVersion"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("amend_consultation", {
    p_consultation_id: parsed.data.consultationId,
    p_reason: parsed.data.reason,
    p_expected_version: parsed.data.expectedVersion,
  });

  if (error) {
    handleMedicalRpcError(error, redirectTo, {
      entity: "consultation",
      id: parsed.data.consultationId,
      expectedVersion: parsed.data.expectedVersion,
      operation: "amend_consultation",
    });
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?amendement=1`);
}

export async function addDiagnosisFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const redirectTo = `/medecin/consultations/${consultationId}`;

  const parsed = diagnosisSchema.safeParse({
    consultationId,
    label: read(formData, "label"),
    icd10Code: read(formData, "icd10Code"),
    description: read(formData, "description"),
    type: read(formData, "type") || "primary",
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { session, doctor } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();
  const canOverride = session.permissions.includes("consultations.override");

  const { data: consultation } = await supabase
    .from("medical_consultations")
    .select("id, patient_id, doctor_id, status")
    .eq("id", consultationId)
    .maybeSingle();

  if (!consultation || (consultation.doctor_id !== doctor.id && !canOverride)) {
    redirectWithError(redirectTo, "Consultation introuvable.");
  }

  if (consultation.status === "finalized") {
    redirectWithError(redirectTo, "Amendez la consultation avant de modifier les diagnostics.");
  }

  const { error } = await supabase.from("diagnoses").insert({
    consultation_id: consultation.id,
    patient_id: consultation.patient_id,
    label: parsed.data.label,
    icd10_code: parsed.data.icd10Code ? parsed.data.icd10Code : null,
    description: parsed.data.description ? parsed.data.description : null,
    type: parsed.data.type,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(redirectTo);
}

export async function deleteDiagnosisFormAction(formData: FormData): Promise<void> {
  const consultationId = read(formData, "consultationId");
  const diagnosisId = read(formData, "diagnosisId");
  const redirectTo = `/medecin/consultations/${consultationId}`;
  const { session, doctor } = await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const canOverride = session.permissions.includes("consultations.override");
  const { data: consultation } = await supabase
    .from("medical_consultations")
    .select("id, doctor_id, status")
    .eq("id", consultationId)
    .maybeSingle();

  if (!consultation || (consultation.doctor_id !== doctor.id && !canOverride)) {
    redirectWithError(redirectTo, "Consultation introuvable.");
  }
  if (consultation.status === "finalized") {
    redirectWithError(redirectTo, "Amendez la consultation avant de modifier les diagnostics.");
  }

  const { error } = await supabase.from("diagnoses").delete().eq("id", diagnosisId);
  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(redirectTo);
}

export async function saveMedicalRecordFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = `/medecin/patients/${patientId}`;

  const parsed = medicalRecordSchema.safeParse({
    patientId,
    bloodType: read(formData, "bloodType"),
    chronicConditions: read(formData, "chronicConditions"),
    surgicalHistory: read(formData, "surgicalHistory"),
    familyHistory: read(formData, "familyHistory"),
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { session } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();

  const { error } = await supabase.from("patient_medical_records").upsert(
    {
      patient_id: parsed.data.patientId,
      blood_type: parsed.data.bloodType ? parsed.data.bloodType : null,
      chronic_conditions: parsed.data.chronicConditions ? parsed.data.chronicConditions : null,
      surgical_history: parsed.data.surgicalHistory ? parsed.data.surgicalHistory : null,
      family_history: parsed.data.familyHistory ? parsed.data.familyHistory : null,
      notes: parsed.data.notes ? parsed.data.notes : null,
      updated_by: session.user.id,
    },
    { onConflict: "patient_id" },
  );

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath(redirectTo);
  redirect(`${redirectTo}?enregistre=1`);
}

export async function addAllergyFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const redirectTo = `/medecin/patients/${patientId}`;

  const parsed = allergySchema.safeParse({
    patientId,
    allergen: read(formData, "allergen"),
    reaction: read(formData, "reaction"),
    severity: read(formData, "severity") || "mild",
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { session } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();

  const { error } = await supabase.from("allergies").insert({
    patient_id: parsed.data.patientId,
    allergen: parsed.data.allergen,
    reaction: parsed.data.reaction ? parsed.data.reaction : null,
    severity: parsed.data.severity,
    noted_by: session.user.id,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath(redirectTo);
  redirect(redirectTo);
}

export async function deleteAllergyFormAction(formData: FormData): Promise<void> {
  const patientId = read(formData, "patientId");
  const allergyId = read(formData, "allergyId");
  const redirectTo = `/medecin/patients/${patientId}`;
  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.from("allergies").delete().eq("id", allergyId);
  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath(redirectTo);
  redirect(redirectTo);
}

export async function saveScheduleFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/disponibilites";

  const parsed = scheduleSchema.safeParse({
    dayOfWeek: read(formData, "dayOfWeek"),
    startTime: read(formData, "startTime"),
    endTime: read(formData, "endTime"),
    breakStart: read(formData, "breakStart"),
    breakEnd: read(formData, "breakEnd"),
    slotMinutes: read(formData, "slotMinutes"),
    effectiveFrom: read(formData, "effectiveFrom"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { doctor } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();

  const { error } = await supabase.from("doctor_schedules").insert({
    doctor_id: doctor.id,
    day_of_week: parsed.data.dayOfWeek,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    break_start: parsed.data.breakStart ? parsed.data.breakStart : null,
    break_end: parsed.data.breakEnd ? parsed.data.breakEnd : null,
    slot_minutes: parsed.data.slotMinutes,
    effective_from: parsed.data.effectiveFrom,
    is_active: true,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?enregistre=1`);
}

export async function deleteScheduleFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/disponibilites";
  const scheduleId = read(formData, "scheduleId");
  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase
    .from("doctor_schedules")
    .update({ is_active: false })
    .eq("id", scheduleId);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(redirectTo);
}

export async function requestLeaveFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/conges";

  const parsed = leaveSchema.safeParse({
    type: read(formData, "type") || "leave",
    startDate: read(formData, "startDate"),
    endDate: read(formData, "endDate"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { doctor } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();

  const { error } = await supabase.from("doctor_leaves").insert({
    doctor_id: doctor.id,
    type: parsed.data.type,
    start_date: parsed.data.startDate,
    end_date: parsed.data.endDate,
    reason: parsed.data.reason ? parsed.data.reason : null,
    status: "pending",
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?enregistre=1`);
}

export async function deleteLeaveFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/conges";
  const leaveId = read(formData, "leaveId");
  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.from("doctor_leaves").delete().eq("id", leaveId);
  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(redirectTo);
}

export async function addBlockedSlotFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/disponibilites";

  const parsed = blockedSlotSchema.safeParse({
    startAt: read(formData, "startAt"),
    endAt: read(formData, "endAt"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, firstError(toFieldErrors(parsed.error)));
  }

  const { session, doctor } = await requireDoctorOrError(redirectTo);
  const supabase = await createClient();

  const { error } = await supabase.from("blocked_slots").insert({
    doctor_id: doctor.id,
    start_at: new Date(parsed.data.startAt).toISOString(),
    end_at: new Date(parsed.data.endAt).toISOString(),
    reason: parsed.data.reason ? parsed.data.reason : null,
    created_by: session.user.id,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(`${redirectTo}?enregistre=1`);
}

export async function deleteBlockedSlotFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/medecin/disponibilites";
  const slotId = read(formData, "slotId");
  await requireDoctorOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.from("blocked_slots").delete().eq("id", slotId);
  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctor([redirectTo]);
  redirect(redirectTo);
}
