import "server-only";

import { cache } from "react";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type {
  AppointmentResponsibilityHistoryRow,
  AppointmentRow,
  AppointmentStatusHistoryRow,
  BlockedSlotRow,
  ConsultationAmendmentRow,
  DiagnosisRow,
  DoctorLeaveRow,
  DoctorRow,
  DoctorScheduleRow,
  Json,
  LabExam,
  LabRequestHistoryRow,
  LabRequestRow,
  MedicalConsultationRow,
  MedicalDraftHistoryRow,
  MedicalNoteRow,
  PatientMedicalRecordRow,
  PatientRow,
  PrescriptionItemRow,
  PrescriptionRow,
  AllergyRow,
} from "@/types/database";

export type AgendaEntry = AppointmentRow & {
  patient: Pick<
    PatientRow,
    "id" | "first_name" | "last_name" | "patient_number" | "phone"
  > | null;
  serviceName: string | null;
  hasConsultation: boolean;
  consultationId: string | null;
  doctorName: string | null;
  responsibleDoctorName: string | null;
};

export type ClinicDoctorOption = {
  id: string;
  name: string;
  specialtyName: string | null;
};

export type DoctorPatientSummary = {
  patient: PatientRow;
  lastVisit: string | null;
  upcoming: number;
  consultationCount: number;
};

export type PatientOption = {
  id: string;
  firstName: string;
  lastName: string;
  patientNumber: string;
  phone: string | null;
};

export async function getPatientOptions(): Promise<PatientOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number, phone")
    .is("deleted_at", null)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  return (data ?? []).map((patient) => ({
    id: patient.id,
    firstName: patient.first_name,
    lastName: patient.last_name,
    patientNumber: patient.patient_number,
    phone: patient.phone,
  }));
}

export type DoctorPatientDetail = {
  patient: PatientRow;
  medicalRecord: PatientMedicalRecordRow | null;
  allergies: AllergyRow[];
  consultations: MedicalConsultationRow[];
  appointments: AppointmentRow[];
  prescriptions: PrescriptionRow[];
  labRequests: LabRequestRow[];
};

export type ConsultationDetail = {
  consultation: MedicalConsultationRow;
  patient: PatientRow | null;
  medicalRecord: PatientMedicalRecordRow | null;
  allergies: AllergyRow[];
  previousConsultations: MedicalConsultationRow[];
  diagnoses: DiagnosisRow[];
  amendments: ConsultationAmendmentRow[];
  notes: MedicalNoteRow[];
  prescriptions: PrescriptionRow[];
  labRequests: LabRequestRow[];
};

export type LabRequestHistoryEntry = LabRequestHistoryRow & {
  changedByName: string | null;
};

export type LabRequestDetail = {
  request: LabRequestRow;
  patient: PatientRow | null;
  consultation: MedicalConsultationRow | null;
  doctorName: string | null;
  history: LabRequestHistoryEntry[];
};

export type DoctorLabRequestSummary = LabRequestRow & {
  patient: Pick<PatientRow, "id" | "first_name" | "last_name" | "patient_number"> | null;
};

export type PrescriptionDetail = {
  prescription: PrescriptionRow;
  items: PrescriptionItemRow[];
  patient: PatientRow | null;
  consultation: MedicalConsultationRow | null;
  doctorName: string | null;
};

export type AppointmentDetail = {
  appointment: AppointmentRow;
  patient: PatientRow | null;
  serviceName: string | null;
  consultation: MedicalConsultationRow | null;
  history: AppointmentStatusHistoryRow[];
  doctorName: string | null;
  responsibleDoctorName: string | null;
  responsibilityHistory: AppointmentResponsibilityHistoryRow[];
};

/**
 * Fiche praticien du compte connecté. Mise en cache par requête et basée sur
 * le contexte de session déjà vérifié (évite un second appel réseau `getUser`).
 */
export const getCurrentDoctor = cache(async (): Promise<DoctorRow | null> => {
  const context = await getSessionContext();
  if (!context) {
    return null;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("doctors")
    .select("*")
    .eq("profile_id", context.user.id)
    .eq("is_active", true)
    .maybeSingle();

  return data;
});

export async function getDoctorAgenda(
  _doctorId: string,
  fromIso: string,
  toIso: string,
): Promise<AgendaEntry[]> {
  const supabase = await createClient();

  const { data: appointments } = await supabase
    .from("appointments")
    .select("*")
    .is("deleted_at", null)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at", { ascending: true });

  const rows = appointments ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const serviceIds = [
    ...new Set(rows.map((row) => row.service_id).filter((id): id is string => Boolean(id))),
  ];
  const appointmentIds = rows.map((row) => row.id);
  const doctorIds = [
    ...new Set(
      rows
        .flatMap((row) => [row.doctor_id, row.responsible_doctor_id])
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [{ data: patients }, { data: services }, { data: consultations }, { data: doctors }] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id, first_name, last_name, patient_number, phone")
        .in("id", patientIds),
      serviceIds.length > 0
        ? supabase.from("services").select("id, name").in("id", serviceIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      supabase
        .from("medical_consultations")
        .select("id, appointment_id")
        .in("appointment_id", appointmentIds),
      doctorIds.length > 0
        ? supabase
            .from("v_public_doctors")
            .select("id, first_name, last_name")
            .in("id", doctorIds)
        : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string }[] }),
    ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const serviceById = new Map((services ?? []).map((service) => [service.id, service.name]));
  const doctorNameById = new Map(
    (doctors ?? []).map((doctor) => [
      doctor.id,
      `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
    ]),
  );
  const consultationByAppointment = new Map(
    (consultations ?? [])
      .filter((row): row is { id: string; appointment_id: string } =>
        Boolean(row.appointment_id),
      )
      .map((row) => [row.appointment_id, row.id]),
  );

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
    serviceName: row.service_id ? (serviceById.get(row.service_id) ?? null) : null,
    hasConsultation: consultationByAppointment.has(row.id),
    consultationId: consultationByAppointment.get(row.id) ?? null,
    doctorName: row.doctor_id ? (doctorNameById.get(row.doctor_id) ?? null) : null,
    responsibleDoctorName: row.responsible_doctor_id
      ? (doctorNameById.get(row.responsible_doctor_id) ?? null)
      : null,
  }));
}

export async function getClinicDoctors(): Promise<ClinicDoctorOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_public_doctors")
    .select("id, first_name, last_name, specialty_name")
    .order("last_name", { ascending: true });

  return (data ?? []).map((doctor) => ({
    id: doctor.id,
    name: `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
    specialtyName: doctor.specialty_name ?? null,
  }));
}

export async function getDoctorPatients(_doctorId: string): Promise<DoctorPatientSummary[]> {
  void _doctorId;
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const [{ data: appointments }, { data: consultations }, { data: queueTickets }] =
    await Promise.all([
      supabase
        .from("appointments")
        .select("patient_id, starts_at, status")
        .is("deleted_at", null)
        .order("starts_at", { ascending: false }),
      supabase.from("medical_consultations").select("patient_id"),
      supabase
        .from("queue_tickets")
        .select("patient_id, status, issued_at, completed_at")
        .in("status", ["waiting", "called", "in_consultation", "completed"]),
    ]);

  const patientIds = [
    ...new Set([
      ...(appointments ?? []).map((row) => row.patient_id),
      ...(consultations ?? []).map((row) => row.patient_id),
      ...(queueTickets ?? []).map((row) => row.patient_id),
    ]),
  ];

  if (patientIds.length === 0) {
    return [];
  }

  const { data: patients } = await supabase
    .from("patients")
    .select("*")
    .in("id", patientIds)
    .is("deleted_at", null)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  const lastVisit = new Map<string, string>();
  const upcoming = new Map<string, number>();
  for (const row of appointments ?? []) {
    if (row.status === "cancelled" || row.status === "no_show") {
      continue;
    }
    const current = lastVisit.get(row.patient_id);
    if (!current || row.starts_at > current) {
      lastVisit.set(row.patient_id, row.starts_at);
    }
    if (row.starts_at >= nowIso && (row.status === "pending" || row.status === "confirmed")) {
      upcoming.set(row.patient_id, (upcoming.get(row.patient_id) ?? 0) + 1);
    }
  }

  for (const row of queueTickets ?? []) {
    const when = row.completed_at ?? row.issued_at;
    const current = lastVisit.get(row.patient_id);
    if (!current || when > current) {
      lastVisit.set(row.patient_id, when);
    }
  }

  const consultationCount = new Map<string, number>();
  for (const row of consultations ?? []) {
    consultationCount.set(row.patient_id, (consultationCount.get(row.patient_id) ?? 0) + 1);
  }

  return (patients ?? []).map((patient) => ({
    patient,
    lastVisit: lastVisit.get(patient.id) ?? null,
    upcoming: upcoming.get(patient.id) ?? 0,
    consultationCount: consultationCount.get(patient.id) ?? 0,
  }));
}

export async function getDoctorPatientDetail(
  patientId: string,
): Promise<DoctorPatientDetail | null> {
  const supabase = await createClient();

  const { data: patient } = await supabase
    .from("patients")
    .select("*")
    .eq("id", patientId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!patient) {
    return null;
  }

  const [
    { data: medicalRecord },
    { data: allergies },
    { data: consultations },
    { data: appointments },
    { data: prescriptions },
    { data: labRequests },
  ] = await Promise.all([
    supabase
      .from("patient_medical_records")
      .select("*")
      .eq("patient_id", patientId)
      .maybeSingle(),
    supabase
      .from("allergies")
      .select("*")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("medical_consultations")
      .select("*")
      .eq("patient_id", patientId)
      .order("consultation_date", { ascending: false }),
    supabase
      .from("appointments")
      .select("*")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("starts_at", { ascending: false }),
    supabase
      .from("prescriptions")
      .select("*")
      .eq("patient_id", patientId)
      .order("issued_at", { ascending: false }),
    supabase
      .from("lab_requests")
      .select("*")
      .eq("patient_id", patientId)
      .order("requested_at", { ascending: false }),
  ]);

  return {
    patient,
    medicalRecord: medicalRecord ?? null,
    allergies: allergies ?? [],
    consultations: consultations ?? [],
    appointments: appointments ?? [],
    prescriptions: prescriptions ?? [],
    labRequests: labRequests ?? [],
  };
}

export async function getConsultationDetail(
  consultationId: string,
): Promise<ConsultationDetail | null> {
  const supabase = await createClient();

  const { data: consultation } = await supabase
    .from("medical_consultations")
    .select("*")
    .eq("id", consultationId)
    .maybeSingle();

  if (!consultation) {
    return null;
  }

  const [
    { data: patient },
    { data: medicalRecord },
    { data: allergies },
    { data: previousConsultations },
    { data: diagnoses },
    { data: amendments },
    { data: notes },
    { data: prescriptions },
    { data: labRequests },
  ] = await Promise.all([
    supabase.from("patients").select("*").eq("id", consultation.patient_id).maybeSingle(),
    supabase
      .from("patient_medical_records")
      .select("*")
      .eq("patient_id", consultation.patient_id)
      .maybeSingle(),
    supabase
      .from("allergies")
      .select("*")
      .eq("patient_id", consultation.patient_id)
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("medical_consultations")
      .select("*")
      .eq("patient_id", consultation.patient_id)
      .neq("id", consultationId)
      .order("consultation_date", { ascending: false })
      .limit(10),
    supabase
      .from("diagnoses")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: true }),
    supabase
      .from("consultation_amendments")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("medical_notes")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("prescriptions")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("lab_requests")
      .select("*")
      .eq("consultation_id", consultationId)
      .order("created_at", { ascending: false }),
  ]);

  return {
    consultation,
    patient: patient ?? null,
    medicalRecord: medicalRecord ?? null,
    allergies: allergies ?? [],
    previousConsultations: previousConsultations ?? [],
    diagnoses: diagnoses ?? [],
    amendments: amendments ?? [],
    notes: notes ?? [],
    prescriptions: prescriptions ?? [],
    labRequests: labRequests ?? [],
  };
}

export function parseLabExams(value: Json): LabExam[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const exams: LabExam[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, Json>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name) {
      continue;
    }
    const notes = typeof record.notes === "string" ? record.notes.trim() : "";
    exams.push({ name, notes: notes.length > 0 ? notes : null });
  }
  return exams;
}

export async function getLabRequestDetail(
  labRequestId: string,
): Promise<LabRequestDetail | null> {
  const supabase = await createClient();

  const { data: request } = await supabase
    .from("lab_requests")
    .select("*")
    .eq("id", labRequestId)
    .maybeSingle();

  if (!request) {
    return null;
  }

  const [{ data: patient }, { data: consultation }, { data: doctor }, { data: history }] =
    await Promise.all([
      supabase.from("patients").select("*").eq("id", request.patient_id).maybeSingle(),
      request.consultation_id
        ? supabase
            .from("medical_consultations")
            .select("*")
            .eq("id", request.consultation_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("v_public_doctors")
        .select("id, first_name, last_name")
        .eq("id", request.doctor_id)
        .maybeSingle(),
      supabase
        .from("lab_request_history")
        .select("*")
        .eq("lab_request_id", request.id)
        .order("created_at", { ascending: true }),
    ]);

  const historyRows = history ?? [];
  const actorIds = [
    ...new Set(historyRows.map((entry) => entry.changed_by).filter((id): id is string => Boolean(id))),
  ];
  const { data: actors } =
    actorIds.length > 0
      ? await supabase.from("profiles").select("id, first_name, last_name").in("id", actorIds)
      : { data: [] as { id: string; first_name: string; last_name: string }[] };
  const actorById = new Map(
    (actors ?? []).map((actor) => [actor.id, `${actor.first_name} ${actor.last_name}`.trim()]),
  );

  return {
    request,
    patient: patient ?? null,
    consultation: consultation ?? null,
    doctorName: doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null,
    history: historyRows.map((entry) => ({
      ...entry,
      changedByName: entry.changed_by ? (actorById.get(entry.changed_by) ?? null) : null,
    })),
  };
}

export async function getClinicLabRequests(): Promise<DoctorLabRequestSummary[]> {
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("lab_requests")
    .select("*")
    .neq("status", "draft")
    .order("requested_at", { ascending: false })
    .limit(100);

  const rows = requests ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const { data: patients } = await supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number")
    .in("id", patientIds);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
  }));
}

export async function getDoctorLabRequests(
  _doctorId: string,
): Promise<DoctorLabRequestSummary[]> {
  void _doctorId;
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("lab_requests")
    .select("*")
    .order("requested_at", { ascending: false })
    .limit(100);

  const rows = requests ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const { data: patients } = await supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number")
    .in("id", patientIds);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
  }));
}

export async function getMedicalDraftHistory(
  entityType: "consultation" | "prescription",
  entityId: string,
  limit = 10,
): Promise<MedicalDraftHistoryRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("medical_draft_history")
    .select("*")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("version", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getPrescriptionDetail(
  prescriptionId: string,
): Promise<PrescriptionDetail | null> {
  const supabase = await createClient();

  const { data: prescription } = await supabase
    .from("prescriptions")
    .select("*")
    .eq("id", prescriptionId)
    .maybeSingle();

  if (!prescription) {
    return null;
  }

  const [{ data: items }, { data: patient }, { data: consultation }, { data: doctor }] =
    await Promise.all([
      supabase
        .from("prescription_items")
        .select("*")
        .eq("prescription_id", prescriptionId)
        .order("sort_order", { ascending: true }),
      supabase.from("patients").select("*").eq("id", prescription.patient_id).maybeSingle(),
      prescription.consultation_id
        ? supabase
            .from("medical_consultations")
            .select("*")
            .eq("id", prescription.consultation_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("v_public_doctors")
        .select("id, first_name, last_name")
        .eq("id", prescription.doctor_id)
        .maybeSingle(),
    ]);

  return {
    prescription,
    items: items ?? [],
    patient: patient ?? null,
    consultation: consultation ?? null,
    doctorName: doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null,
  };
}

export async function getDoctorAppointmentDetail(
  appointmentId: string,
): Promise<AppointmentDetail | null> {
  const supabase = await createClient();

  const { data: appointment } = await supabase
    .from("appointments")
    .select("*")
    .eq("id", appointmentId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!appointment) {
    return null;
  }

  const [
    { data: patient },
    { data: service },
    { data: consultation },
    { data: history },
    { data: responsibilityHistory },
    { data: doctors },
  ] = await Promise.all([
    supabase.from("patients").select("*").eq("id", appointment.patient_id).maybeSingle(),
    appointment.service_id
      ? supabase.from("services").select("name").eq("id", appointment.service_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("medical_consultations")
      .select("*")
      .eq("appointment_id", appointmentId)
      .maybeSingle(),
    supabase
      .from("appointment_status_history")
      .select("*")
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: true }),
    supabase
      .from("appointment_responsibility_history")
      .select("*")
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: true }),
    supabase.from("v_public_doctors").select("id, first_name, last_name"),
  ]);

  const doctorNameById = new Map(
    (doctors ?? []).map((doctor) => [
      doctor.id,
      `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
    ]),
  );

  return {
    appointment,
    patient: patient ?? null,
    serviceName: service?.name ?? null,
    consultation: consultation ?? null,
    history: history ?? [],
    doctorName: appointment.doctor_id
      ? (doctorNameById.get(appointment.doctor_id) ?? null)
      : null,
    responsibleDoctorName: appointment.responsible_doctor_id
      ? (doctorNameById.get(appointment.responsible_doctor_id) ?? null)
      : null,
    responsibilityHistory: responsibilityHistory ?? [],
  };
}

export async function getDoctorSchedules(doctorId: string): Promise<DoctorScheduleRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctor_schedules")
    .select("*")
    .eq("doctor_id", doctorId)
    .eq("is_active", true)
    .order("day_of_week", { ascending: true })
    .order("start_time", { ascending: true });

  return data ?? [];
}

export async function getDoctorLeaves(doctorId: string): Promise<DoctorLeaveRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctor_leaves")
    .select("*")
    .eq("doctor_id", doctorId)
    .order("start_date", { ascending: false });

  return data ?? [];
}

export async function getDoctorBlockedSlots(doctorId: string): Promise<BlockedSlotRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("blocked_slots")
    .select("*")
    .eq("doctor_id", doctorId)
    .gte("end_at", new Date().toISOString())
    .order("start_at", { ascending: true });

  return data ?? [];
}

type PatientLite = Pick<PatientRow, "id" | "first_name" | "last_name" | "patient_number">;

export type DoctorConsultationSummary = MedicalConsultationRow & {
  patient: PatientLite | null;
};

export async function getDoctorConsultations(
  _doctorId: string,
  limit = 100,
): Promise<DoctorConsultationSummary[]> {
  const supabase = await createClient();
  const { data: consultations } = await supabase
    .from("medical_consultations")
    .select("*")
    .order("consultation_date", { ascending: false })
    .limit(limit);

  const rows = consultations ?? [];
  if (rows.length === 0) {
    return [];
  }

  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const { data: patients } = await supabase
    .from("patients")
    .select("id, first_name, last_name, patient_number")
    .in("id", patientIds);
  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
  }));
}

export type PrescriptionSummary = PrescriptionRow & {
  patient: PatientLite | null;
  doctorName: string | null;
  items: PrescriptionItemRow[];
};

async function enrichPrescriptions(rows: PrescriptionRow[]): Promise<PrescriptionSummary[]> {
  if (rows.length === 0) {
    return [];
  }

  const supabase = await createClient();
  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const doctorIds = [...new Set(rows.map((row) => row.doctor_id))];
  const prescriptionIds = rows.map((row) => row.id);

  const [{ data: patients }, { data: items }, { data: doctors }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number")
      .in("id", patientIds),
    supabase
      .from("prescription_items")
      .select("*")
      .in("prescription_id", prescriptionIds)
      .order("sort_order", { ascending: true }),
    supabase.from("v_public_doctors").select("id, first_name, last_name").in("id", doctorIds),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const doctorById = new Map(
    (doctors ?? []).map((doctor) => [doctor.id, `Dr ${doctor.first_name} ${doctor.last_name}`]),
  );
  const itemsByPrescription = new Map<string, PrescriptionItemRow[]>();
  for (const item of items ?? []) {
    const list = itemsByPrescription.get(item.prescription_id) ?? [];
    list.push(item);
    itemsByPrescription.set(item.prescription_id, list);
  }

  return rows.map((row) => ({
    ...row,
    patient: patientById.get(row.patient_id) ?? null,
    doctorName: doctorById.get(row.doctor_id) ?? null,
    items: itemsByPrescription.get(row.id) ?? [],
  }));
}

export async function getDoctorPrescriptions(
  _doctorId: string,
  limit = 100,
): Promise<PrescriptionSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("prescriptions")
    .select("*")
    .order("issued_at", { ascending: false })
    .limit(limit);

  return enrichPrescriptions(data ?? []);
}

export async function getClinicPrescriptions(limit = 100): Promise<PrescriptionSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("prescriptions")
    .select("*")
    .neq("status", "draft")
    .order("issued_at", { ascending: false })
    .limit(limit);

  return enrichPrescriptions(data ?? []);
}

export type DoctorMedicalDossierSummary = {
  patient: PatientRow;
  medicalRecord: PatientMedicalRecordRow | null;
  lastVisit: string | null;
  consultationCount: number;
};

export async function getDoctorMedicalDossiers(
  doctorId: string,
): Promise<DoctorMedicalDossierSummary[]> {
  const patients = await getDoctorPatients(doctorId);
  if (patients.length === 0) {
    return [];
  }

  const supabase = await createClient();
  const { data: records } = await supabase
    .from("patient_medical_records")
    .select("*")
    .in(
      "patient_id",
      patients.map((entry) => entry.patient.id),
    );
  const recordByPatient = new Map((records ?? []).map((record) => [record.patient_id, record]));

  return patients.map(({ patient, lastVisit, consultationCount }) => ({
    patient,
    medicalRecord: recordByPatient.get(patient.id) ?? null,
    lastVisit,
    consultationCount,
  }));
}
