import { z } from "zod";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export const uuidField = z.string().regex(uuidPattern, "Identifiant invalide");

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(""));

const requiredVersion = z.preprocess(
  (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
  z
    .number({ message: "Version de la consultation manquante. Rechargez la page." })
    .int("Version invalide")
    .min(1, "Version de la consultation manquante. Rechargez la page."),
);

const optionalVersion = z.preprocess(
  (value) =>
    typeof value === "string"
      ? value.trim() === ""
        ? undefined
        : Number(value)
      : value === null
        ? undefined
        : value,
  z.number().int("Version invalide").min(1, "Version invalide").optional(),
);

export const saveConsultationSchema = z.object({
  consultationId: uuidField,
  expectedVersion: requiredVersion,
  chiefComplaint: optionalText(2000, "Motif trop long"),
  symptoms: optionalText(4000, "Symptômes trop longs"),
  observations: optionalText(8000, "Observations trop longues"),
  bloodPressure: optionalText(40, "Tension trop longue"),
  temperature: optionalText(40, "Température trop longue"),
  weight: optionalText(40, "Poids trop long"),
  height: optionalText(40, "Taille trop longue"),
  pulse: optionalText(40, "Pouls trop long"),
  diagnosisSummary: optionalText(4000, "Diagnostic trop long"),
  treatmentPlan: optionalText(4000, "Plan de traitement trop long"),
  recommendations: optionalText(4000, "Recommandations trop longues"),
  followUpDate: z
    .string()
    .regex(isoDatePattern, "Date invalide")
    .optional()
    .or(z.literal("")),
});

export const amendConsultationSchema = z.object({
  consultationId: uuidField,
  expectedVersion: requiredVersion,
  reason: z
    .string()
    .trim()
    .min(5, "Précisez le motif de l'amendement (5 caractères minimum)")
    .max(500, "Motif trop long"),
});

export const medicalRecordSchema = z.object({
  patientId: uuidField,
  bloodType: optionalText(10, "Groupe sanguin invalide"),
  chronicConditions: optionalText(4000, "Antécédents trop longs"),
  surgicalHistory: optionalText(4000, "Historique chirurgical trop long"),
  familyHistory: optionalText(4000, "Antécédents familiaux trop longs"),
  notes: optionalText(4000, "Notes trop longues"),
});

export const allergySchema = z.object({
  patientId: uuidField,
  allergen: z.string().trim().min(1, "Allergène requis").max(200, "Allergène trop long"),
  reaction: optionalText(500, "Réaction trop longue"),
  severity: z.enum(["mild", "moderate", "severe"]),
});

export const diagnosisSchema = z.object({
  consultationId: uuidField,
  label: z.string().trim().min(1, "Libellé requis").max(300, "Libellé trop long"),
  icd10Code: optionalText(20, "Code CIM-10 invalide"),
  description: optionalText(2000, "Description trop longue"),
  type: z.enum(["primary", "secondary"]),
});

export const prescriptionItemSchema = z.object({
  catalogMedicationId: z.string().trim().optional().or(z.literal("")),
  medicationName: z.string().trim().min(1, "Médicament requis").max(200, "Nom trop long"),
  presentation: optionalText(300, "Présentation trop longue"),
  dosage: optionalText(200, "Dosage trop long"),
  form: optionalText(100, "Forme trop longue"),
  route: optionalText(100, "Voie trop longue"),
  frequency: optionalText(200, "Fréquence trop longue"),
  duration: optionalText(200, "Durée trop longue"),
  quantity: optionalText(100, "Quantité trop longue"),
  instructions: optionalText(500, "Instructions trop longues"),
});

export const prescriptionSchema = z.object({
  prescriptionId: uuidField.optional().or(z.literal("")),
  consultationId: uuidField,
  expectedVersion: optionalVersion,
  generalInstructions: optionalText(4000, "Instructions générales trop longues"),
  items: z
    .array(prescriptionItemSchema)
    .min(1, "Ajoutez au moins un médicament")
    .max(30, "30 médicaments maximum"),
});

export const prescriptionIdSchema = z.object({
  prescriptionId: uuidField,
});

export const cancelPrescriptionSchema = z.object({
  prescriptionId: uuidField,
  reason: z
    .string()
    .trim()
    .min(3, "Indiquez le motif d'annulation")
    .max(500, "Motif trop long"),
});

export const labExamSchema = z.object({
  name: z.string().trim().min(1, "Examen requis").max(200, "Nom d'examen trop long"),
  notes: optionalText(300, "Précisions trop longues"),
});

export const labRequestSchema = z.object({
  requestId: uuidField.optional().or(z.literal("")),
  consultationId: uuidField,
  priority: z.enum(["normal", "urgent"]),
  clinicalNotes: optionalText(4000, "Renseignements cliniques trop longs"),
  sampleInstructions: optionalText(2000, "Instructions de prélèvement trop longues"),
  exams: z
    .array(labExamSchema)
    .min(1, "Ajoutez au moins un examen")
    .max(30, "30 examens maximum"),
  intent: z.enum(["save", "submit"]).optional(),
});

export const directConsultationSchema = z.object({
  patientId: uuidField,
});

export const directPrescriptionItemSchema = prescriptionItemSchema.extend({
  dosage: z.string().trim().min(1, "Dosage requis").max(200, "Dosage trop long"),
  frequency: z.string().trim().min(1, "Fréquence requise").max(200, "Fréquence trop longue"),
  duration: z.string().trim().min(1, "Durée requise").max(200, "Durée trop longue"),
});

export const directPrescriptionSchema = z.object({
  patientId: uuidField,
  generalInstructions: optionalText(4000, "Instructions générales trop longues"),
  items: z
    .array(directPrescriptionItemSchema)
    .min(1, "Ajoutez au moins un médicament")
    .max(30, "30 médicaments maximum"),
});

export const directLabRequestSchema = z.object({
  patientId: uuidField,
  priority: z.enum(["normal", "urgent"]),
  clinicalNotes: optionalText(4000, "Renseignements cliniques trop longs"),
  sampleInstructions: optionalText(2000, "Instructions de prélèvement trop longues"),
  exams: z
    .array(labExamSchema)
    .min(1, "Ajoutez au moins un examen")
    .max(30, "30 examens maximum"),
});

export const labRequestIdSchema = z.object({
  requestId: uuidField,
});

export const labStatusUpdateSchema = z.object({
  requestId: uuidField,
  status: z.enum([
    "collected",
    "in_progress",
    "results_available",
    "validated",
    "cancelled",
  ]),
  note: optionalText(1000, "Note trop longue"),
});

export const labResultsSchema = z.object({
  requestId: uuidField,
  resultsSummary: optionalText(8000, "Synthèse des résultats trop longue"),
});

export const scheduleSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: z.string().regex(timePattern, "Heure de début invalide"),
    endTime: z.string().regex(timePattern, "Heure de fin invalide"),
    breakStart: z
      .string()
      .regex(timePattern, "Heure de pause invalide")
      .optional()
      .or(z.literal("")),
    breakEnd: z
      .string()
      .regex(timePattern, "Heure de pause invalide")
      .optional()
      .or(z.literal("")),
    slotMinutes: z.coerce.number().int().min(5).max(240),
    effectiveFrom: z.string().regex(isoDatePattern, "Date invalide"),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "L'heure de fin doit être après le début",
    path: ["endTime"],
  })
  .refine((data) => !data.breakStart === !data.breakEnd, {
    message: "Renseignez le début et la fin de la pause",
    path: ["breakStart"],
  });

export const leaveSchema = z
  .object({
    type: z.enum(["leave", "absence", "training"]),
    startDate: z.string().regex(isoDatePattern, "Date de début invalide"),
    endDate: z.string().regex(isoDatePattern, "Date de fin invalide"),
    reason: optionalText(500, "Motif trop long"),
  })
  .refine((data) => data.startDate <= data.endDate, {
    message: "La date de fin doit être postérieure au début",
    path: ["endDate"],
  });

export const blockedSlotSchema = z
  .object({
    startAt: z
      .string()
      .min(1, "Début requis")
      .refine((value) => !Number.isNaN(Date.parse(value)), "Date de début invalide"),
    endAt: z
      .string()
      .min(1, "Fin requise")
      .refine((value) => !Number.isNaN(Date.parse(value)), "Date de fin invalide"),
    reason: optionalText(500, "Motif trop long"),
  })
  .refine((data) => Date.parse(data.startAt) < Date.parse(data.endAt), {
    message: "La fin doit être après le début",
    path: ["endAt"],
  });

export type SaveConsultationInput = z.infer<typeof saveConsultationSchema>;
export type PrescriptionInput = z.infer<typeof prescriptionSchema>;
