import { z } from "zod";

import { uuidField } from "@/lib/validations/doctor";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().or(z.literal(""));

const optionalUuid = z
  .string()
  .regex(uuidPattern, "Spécialité invalide")
  .optional()
  .or(z.literal(""));

const slugField = z
  .string()
  .trim()
  .max(80, "Identifiant URL trop long")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Identifiant URL invalide (lettres minuscules, chiffres et tirets)",
  )
  .optional()
  .or(z.literal(""));

const optionalUrl = z
  .string()
  .trim()
  .max(500, "URL trop longue")
  .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), "URL d'image invalide")
  .optional()
  .or(z.literal(""));

const sortOrderField = z.coerce
  .number({ message: "Ordre invalide" })
  .int("Ordre invalide")
  .min(0, "Ordre invalide")
  .max(9999, "Ordre invalide");

const isActiveField = z.enum(["true", "false"]).transform((value) => value === "true");

const priceField = z.coerce
  .number({ message: "Tarif invalide" })
  .int("Tarif invalide")
  .min(0, "Le tarif ne peut pas être négatif")
  .max(100_000_000, "Tarif trop élevé");

const durationField = z.coerce
  .number({ message: "Durée invalide" })
  .int("Durée invalide")
  .min(5, "Durée minimale : 5 minutes")
  .max(480, "Durée maximale : 480 minutes");

export const specialtyCreateSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(100, "Nom trop long"),
  slug: slugField,
  description: optionalText(800, "Description trop longue"),
  icon: optionalText(50, "Icône trop longue"),
  sortOrder: sortOrderField,
  isActive: isActiveField,
});

export const specialtyUpdateSchema = specialtyCreateSchema.extend({
  specialtyId: uuidField,
});

export const serviceCreateSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(120, "Nom trop long"),
  slug: slugField,
  description: optionalText(1000, "Description trop longue"),
  specialtyId: optionalUuid,
  priceXof: priceField,
  durationMinutes: durationField,
  imageUrl: optionalUrl,
  sortOrder: sortOrderField,
  isActive: isActiveField,
});

export const serviceUpdateSchema = serviceCreateSchema.extend({
  serviceId: uuidField,
});

export const servicePricingSchema = z.object({
  serviceId: uuidField,
  priceXof: priceField,
  durationMinutes: durationField,
});

export const catalogStatusFilterSchema = z.enum(["active", "inactive"]).optional();

export type SpecialtyCreateInput = z.infer<typeof specialtyCreateSchema>;
export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;
