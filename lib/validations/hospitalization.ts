import { z } from "zod";

import { serviceItemInputSchema } from "@/lib/validations/service-items";

const uuidField = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identifiant invalide");

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(""));

const optionalDateTime = (message: string) =>
  z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((value) => !value || !Number.isNaN(Date.parse(value)), message);

export const admitHospitalizationSchema = z.object({
  patientId: uuidField,
  reason: z
    .string()
    .trim()
    .min(3, "Le motif d'hospitalisation est requis.")
    .max(300, "Motif trop long (300 caractères max)."),
  ward: optionalText(120, "Service ou chambre trop long (120 caractères max)."),
  dailyRateXof: z.coerce
    .number({ message: "Tarif journalier invalide" })
    .int("Tarif journalier invalide")
    .min(0, "Le tarif journalier ne peut pas être négatif")
    .max(10_000_000, "Tarif journalier trop élevé")
    .default(0),
  admittedAt: optionalDateTime("Date d'admission invalide."),
  notes: optionalText(1000, "Notes trop longues (1000 caractères max)."),
});

export const hospitalizationChargeSchema = z.object({
  hospitalizationId: uuidField,
  serviceId: uuidField,
  quantity: z.preprocess(
    (value) => (value === "" || value === undefined || value === null ? 1 : value),
    z.coerce
      .number({ message: "Quantité invalide" })
      .int("Quantité invalide")
      .min(1, "Quantité minimale : 1")
      .max(100, "Quantité maximale : 100"),
  ),
  note: optionalText(300, "Note trop longue (300 caractères max)."),
});

export const hospitalizationChargesSchema = z.object({
  hospitalizationId: uuidField,
  items: z
    .array(serviceItemInputSchema)
    .min(1, "Sélectionnez au moins un acte.")
    .max(30, "Sélectionnez au maximum 30 actes."),
  note: optionalText(300, "Note trop longue (300 caractères max)."),
});

export const dischargeHospitalizationSchema = z.object({
  hospitalizationId: uuidField,
  dischargedAt: optionalDateTime("Date de sortie invalide."),
  dischargeReason: optionalText(300, "Motif de sortie trop long (300 caractères max)."),
  notes: optionalText(1000, "Notes trop longues (1000 caractères max)."),
});

export const cancelHospitalizationSchema = z.object({
  hospitalizationId: uuidField,
  pin: z.string().trim().regex(/^\d{4,6}$/, "Code PIN requis (4 à 6 chiffres)."),
  reason: optionalText(300, "Motif trop long (300 caractères max)."),
});

export type AdmitHospitalizationInput = z.infer<typeof admitHospitalizationSchema>;
export type HospitalizationChargeInput = z.infer<typeof hospitalizationChargeSchema>;
export type DischargeHospitalizationInput = z.infer<typeof dischargeHospitalizationSchema>;
export type CancelHospitalizationInput = z.infer<typeof cancelHospitalizationSchema>;
