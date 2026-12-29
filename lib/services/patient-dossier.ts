import "server-only";

import { createClient } from "@/lib/supabase/server";
import { parseLabExams } from "@/lib/services/doctor";
import type {
  AllergyRow,
  DiagnosisRow,
  HospitalizationRow,
  LabExam,
  LabRequestRow,
  MedicalConsultationRow,
  MedicalDocumentRow,
  PatientMedicalRecordRow,
  PrescriptionItemRow,
  PrescriptionRow,
} from "@/types/database";

export type DossierConsultation = MedicalConsultationRow & {
  doctorName: string | null;
  diagnoses: DiagnosisRow[];
};

export type DossierPrescription = PrescriptionRow & {
  doctorName: string | null;
  items: PrescriptionItemRow[];
};

export type DossierLabRequest = LabRequestRow & {
  doctorName: string | null;
  exams: LabExam[];
};

export type PatientMedicalDossier = {
  medicalRecord: PatientMedicalRecordRow | null;
  allergies: AllergyRow[];
  consultations: DossierConsultation[];
  prescriptions: DossierPrescription[];
  labRequests: DossierLabRequest[];
  documents: MedicalDocumentRow[];
  hospitalizations: HospitalizationRow[];
};

export async function getPatientMedicalDossier(
  patientId: string,
): Promise<PatientMedicalDossier> {
  const supabase = await createClient();

  const [
    medicalRecordResult,
    allergiesResult,
    consultationsResult,
    prescriptionsResult,
    labRequestsResult,
    documentsResult,
    hospitalizationsResult,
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
      .order("consultation_date", { ascending: false })
      .limit(50),
    supabase
      .from("prescriptions")
      .select("*")
      .eq("patient_id", patientId)
      .neq("status", "draft")
      .order("issued_at", { ascending: false })
      .limit(50),
    supabase
      .from("lab_requests")
      .select("*")
      .eq("patient_id", patientId)
      .neq("status", "draft")
      .order("requested_at", { ascending: false })
      .limit(50),
    supabase
      .from("medical_documents")
      .select("*")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("hospitalizations")
      .select("*")
      .eq("patient_id", patientId)
      .order("admitted_at", { ascending: false })
      .limit(50),
  ]);

  const consultations = consultationsResult.data ?? [];
  const prescriptions = prescriptionsResult.data ?? [];
  const labRequests = labRequestsResult.data ?? [];
  const doctorIds = [
    ...new Set([
      ...consultations.map((consultation) => consultation.doctor_id),
      ...prescriptions.map((prescription) => prescription.doctor_id),
      ...labRequests.map((request) => request.doctor_id),
    ]),
  ];

  const [diagnosesResult, itemsResult, doctorsResult] = await Promise.all([
    consultations.length > 0
      ? supabase
          .from("diagnoses")
          .select("*")
          .in(
            "consultation_id",
            consultations.map((consultation) => consultation.id),
          )
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as DiagnosisRow[] }),
    prescriptions.length > 0
      ? supabase
          .from("prescription_items")
          .select("*")
          .in(
            "prescription_id",
            prescriptions.map((prescription) => prescription.id),
          )
          .order("sort_order", { ascending: true })
      : Promise.resolve({ data: [] as PrescriptionItemRow[] }),
    doctorIds.length > 0
      ? supabase
          .from("v_public_doctors")
          .select("id, first_name, last_name")
          .in("id", doctorIds)
      : Promise.resolve({
          data: [] as { id: string; first_name: string; last_name: string }[],
        }),
  ]);

  const doctors = doctorsResult;

  const doctorById = new Map(
    (doctors.data ?? []).map((doctor) => [
      doctor.id,
      `Dr ${doctor.first_name} ${doctor.last_name}`,
    ]),
  );

  const diagnosesByConsultation = new Map<string, DiagnosisRow[]>();
  for (const diagnosis of diagnosesResult.data ?? []) {
    const list = diagnosesByConsultation.get(diagnosis.consultation_id) ?? [];
    list.push(diagnosis);
    diagnosesByConsultation.set(diagnosis.consultation_id, list);
  }

  const itemsByPrescription = new Map<string, PrescriptionItemRow[]>();
  for (const item of itemsResult.data ?? []) {
    const list = itemsByPrescription.get(item.prescription_id) ?? [];
    list.push(item);
    itemsByPrescription.set(item.prescription_id, list);
  }

  return {
    medicalRecord: medicalRecordResult.data ?? null,
    allergies: allergiesResult.data ?? [],
    consultations: consultations.map((consultation) => ({
      ...consultation,
      doctorName: doctorById.get(consultation.doctor_id) ?? null,
      diagnoses: diagnosesByConsultation.get(consultation.id) ?? [],
    })),
    prescriptions: prescriptions.map((prescription) => ({
      ...prescription,
      doctorName: doctorById.get(prescription.doctor_id) ?? null,
      items: itemsByPrescription.get(prescription.id) ?? [],
    })),
    labRequests: labRequests.map((request) => ({
      ...request,
      doctorName: doctorById.get(request.doctor_id) ?? null,
      exams: parseLabExams(request.exams),
    })),
    documents: documentsResult.data ?? [],
    hospitalizations: hospitalizationsResult.data ?? [],
  };
}
