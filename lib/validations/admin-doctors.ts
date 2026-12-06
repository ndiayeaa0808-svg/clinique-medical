import { z } from "zod";

import { uuidField } from "@/lib/validations/doctor";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(""));

const optionalUuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "Spécialité invalide",
  )
  .optional()
  .or(z.literal(""));

const durationField = z.coerce
  .number({ message: "Durée invalide" })
  .int("Durée invalide")
  .min(5, "Durée minimale : 5 minutes")
  .max(240, "Durée maximale : 240 minutes");

export const adminCreateDoctorSchema = z.object({
  profileId: uuidField,
  specialtyId: optionalUuid,
  duration: durationField,
  bio: optionalText(2000, "Présentation trop longue"),
});

export const adminUpdateDoctorSchema = z.object({
  doctorId: uuidField,
  specialtyId: optionalUuid,
  duration: durationField,
  bio: optionalText(2000, "Présentation trop longue"),
  isActive: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const adminLeaveDecisionSchema = z.object({
  leaveId: uuidField,
  status: z.enum(["pending", "approved", "rejected"]),
  note: optionalText(500, "Note trop longue"),
});

export const adminScheduleSchema = z.object({
  doctorId: uuidField,
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure de début invalide"),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure de fin invalide"),
  breakStart: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure de pause invalide")
    .optional()
    .or(z.literal("")),
  breakEnd: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure de pause invalide")
    .optional()
    .or(z.literal("")),
  slotMinutes: z.coerce.number().int().min(5).max(240),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide"),
}).refine((data) => data.startTime < data.endTime, {
  message: "L'heure de fin doit être après le début",
  path: ["endTime"],
}).refine((data) => !data.breakStart === !data.breakEnd, {
  message: "Renseignez le début et la fin de la pause",
  path: ["breakStart"],
});

export const adminBlockedSlotSchema = z
  .object({
    doctorId: uuidField,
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

export const adminLeaveStatusFilterSchema = z
  .enum(["pending", "approved", "rejected"])
  .optional();

export type AdminCreateDoctorInput = z.infer<typeof adminCreateDoctorSchema>;
export type AdminUpdateDoctorInput = z.infer<typeof adminUpdateDoctorSchema>;
