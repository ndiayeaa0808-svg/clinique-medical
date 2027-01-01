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

const optionalNullableText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

const requiredDateTime = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Date invalide.");

const optionalNullableDateTime = z
  .string()
  .trim()
  .nullable()
  .optional()
  .refine((value) => !value || !Number.isNaN(Date.parse(value)), "Date invalide.")
  .transform((value) => (value && value.length > 0 ? value : null));

export const hospitalizationSnapshotChargeSchema = z.object({
  id: uuidField,
  serviceId: uuidField.nullable().optional().default(null),
  label: z
    .string()
    .trim()
    .max(200, "Libellé d'acte trop long (200 caractères max).")
    .default(""),
  note: optionalNullableText(300, "Note trop longue (300 caractères max)."),
  unitPriceXof: z.coerce
    .number({ message: "Montant d'acte invalide" })
    .int("Montant d'acte invalide")
    .min(0, "Le montant d'acte ne peut pas être négatif")
    .max(10_000_000, "Montant d'acte trop élevé")
    .default(0),
  quantity: z.coerce
    .number({ message: "Quantité invalide" })
    .int("Quantité invalide")
    .min(1, "Quantité minimale : 1")
    .max(100, "Quantité maximale : 100")
    .default(1),
  chargedAt: requiredDateTime,
}).superRefine((charge, ctx) => {
  if (!charge.serviceId && charge.label.length < 2) {
    ctx.addIssue({
      code: "custom",
      path: ["label"],
      message: "Le libellé de l'acte est requis (2 caractères minimum).",
    });
  }
});

export const hospitalizationSnapshotSchema = z
  .object({
    id: uuidField,
    patientId: uuidField,
    reason: z
      .string()
      .trim()
      .min(3, "Le motif d'hospitalisation est requis.")
      .max(300, "Motif trop long (300 caractères max)."),
    ward: optionalNullableText(120, "Service ou chambre trop long (120 caractères max)."),
    dailyRateXof: z.coerce
      .number({ message: "Tarif journalier invalide" })
      .int("Tarif journalier invalide")
      .min(0, "Le tarif journalier ne peut pas être négatif")
      .max(10_000_000, "Tarif journalier trop élevé")
      .default(0),
    admittedAt: requiredDateTime,
    notes: optionalNullableText(1000, "Notes trop longues (1000 caractères max)."),
    status: z.enum(["admitted", "discharged"]).default("admitted"),
    dischargedAt: optionalNullableDateTime,
    dischargeReason: optionalNullableText(300, "Motif de sortie trop long (300 caractères max)."),
    dischargeNotes: optionalNullableText(1000, "Notes trop longues (1000 caractères max)."),
    accommodationItemId: uuidField.nullable().optional().default(null),
    charges: z.array(hospitalizationSnapshotChargeSchema).max(100, "Trop d'actes pour ce séjour."),
  })
  .superRefine((snapshot, ctx) => {
    if (snapshot.status === "discharged") {
      if (!snapshot.dischargedAt) {
        ctx.addIssue({
          code: "custom",
          path: ["dischargedAt"],
          message: "Date de sortie requise.",
        });
      } else if (
        Date.parse(snapshot.dischargedAt) < Date.parse(snapshot.admittedAt)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["dischargedAt"],
          message: "La date de sortie précède la date d'admission.",
        });
      }
    }
    const seen = new Set<string>();
    for (const charge of snapshot.charges) {
      if (seen.has(charge.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["charges"],
          message: "Acte en double dans le séjour.",
        });
        break;
      }
      seen.add(charge.id);
    }
  });

export type HospitalizationSnapshotInput = z.infer<typeof hospitalizationSnapshotSchema>;
export type AdmitHospitalizationInput = z.infer<typeof admitHospitalizationSchema>;
export type HospitalizationChargeInput = z.infer<typeof hospitalizationChargeSchema>;
export type DischargeHospitalizationInput = z.infer<typeof dischargeHospitalizationSchema>;
export type CancelHospitalizationInput = z.infer<typeof cancelHospitalizationSchema>;
