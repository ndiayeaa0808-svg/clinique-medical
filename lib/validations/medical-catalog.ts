import { z } from "zod";

import { uuidField } from "@/lib/validations/doctor";

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().or(z.literal(""));

const optionalUuid = uuidField.optional().or(z.literal(""));

const sortOrderField = z.coerce
  .number({ message: "Ordre invalide" })
  .int("Ordre invalide")
  .min(0, "Ordre invalide")
  .max(9999, "Ordre invalide");

const isActiveField = z.enum(["true", "false"]).transform((value) => value === "true");

export const medicationCatalogSchema = z.object({
  medicationId: optionalUuid,
  name: z.string().trim().min(1, "Nom du médicament requis").max(200, "Nom trop long"),
  dosage: optionalText(100, "Dosage trop long"),
  form: optionalText(100, "Forme trop longue"),
  presentation: optionalText(200, "Présentation trop longue"),
  route: optionalText(100, "Voie trop longue"),
  notes: optionalText(500, "Notes trop longues"),
  sortOrder: sortOrderField,
  isActive: isActiveField,
});

export const labExamCatalogSchema = z.object({
  examId: optionalUuid,
  category: z.string().trim().min(1, "Catégorie requise").max(100, "Catégorie trop longue"),
  name: z.string().trim().min(1, "Nom de l'examen requis").max(200, "Nom trop long"),
  sampleType: optionalText(100, "Type de prélèvement trop long"),
  preparation: optionalText(300, "Préparation trop longue"),
  sortOrder: sortOrderField,
  isActive: isActiveField,
});
