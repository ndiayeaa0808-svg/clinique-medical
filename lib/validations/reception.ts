import { z } from "zod";

import { appointmentReasonField, isoDateField } from "@/lib/validations/appointment";
import { serviceItemsSchema } from "@/lib/validations/service-items";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalPhone = z.string().trim().max(30, "Numéro trop long").optional().or(z.literal(""));

const optionalEmail = z
  .string()
  .trim()
  .max(180, "Email trop long")
  .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Email invalide")
  .optional()
  .or(z.literal(""));

export const createPatientSchema = z
  .object({
    firstName: z.string().trim().min(1, "Prénom requis").max(80, "Prénom trop long"),
    lastName: z.string().trim().min(1, "Nom requis").max(80, "Nom trop long"),
    dateOfBirth: isoDateField.optional().or(z.literal("")),
    sex: z.enum(["M", "F", "other", "unknown"]).default("unknown"),
    phone: optionalPhone,
    email: optionalEmail,
    address: z.string().trim().max(300, "Adresse trop longue").optional().or(z.literal("")),
    emergencyContactName: z
      .string()
      .trim()
      .max(120, "Nom du contact trop long")
      .optional()
      .or(z.literal("")),
    emergencyContactPhone: optionalPhone,
    patientType: z.enum(["permanent", "occasional"]).default("permanent"),
    additionalInfo: z
      .string()
      .trim()
      .max(1000, "Informations complémentaires trop longues")
      .optional()
      .or(z.literal("")),
  })
  .refine((data) => data.phone !== "" || data.email !== "", {
    path: ["phone"],
    message: "Renseignez au moins un téléphone ou un email",
  });

export const staffBookAppointmentSchema = z.object({
  patientId: z.string().regex(uuidPattern, "Patient invalide"),
  serviceId: z.string().regex(uuidPattern, "Prestation invalide"),
  doctorId: z
    .string()
    .regex(uuidPattern, "Praticien invalide")
    .optional()
    .or(z.literal("")),
  startsAt: z
    .string()
    .min(1, "Créneau requis")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Créneau invalide"),
  reason: appointmentReasonField,
});

/**
 * Enregistrement d'un arrivant : identité du patient + prestation prévue.
 * Le dossier est ensuite conservé « en attente » (facture à encaisser) et peut
 * être réglé avant ou après la consultation.
 */
export const checkInSchema = createPatientSchema.and(
  z.object({
    items: serviceItemsSchema,
  }),
);

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type CheckInInput = z.infer<typeof checkInSchema>;
