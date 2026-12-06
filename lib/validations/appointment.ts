import { z } from "zod";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const appointmentReasonField = z
  .string()
  .trim()
  .max(500, "Le motif est trop long")
  .optional()
  .or(z.literal(""));

export const bookAppointmentSchema = z.object({
  serviceId: z.string().regex(uuidPattern, "Prestation invalide"),
  doctorId: z.string().regex(uuidPattern, "Praticien invalide"),
  startsAt: z
    .string()
    .min(1, "Créneau requis")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Créneau invalide"),
  reason: appointmentReasonField,
});

export const cancelAppointmentSchema = z.object({
  appointmentId: z.string().regex(uuidPattern, "Rendez-vous invalide"),
  reason: appointmentReasonField,
});

export const isoDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide");

export type BookAppointmentInput = z.infer<typeof bookAppointmentSchema>;
