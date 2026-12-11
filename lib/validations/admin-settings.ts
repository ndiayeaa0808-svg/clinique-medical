import { z } from "zod";

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().or(z.literal(""));

const optionalEmail = z
  .string()
  .trim()
  .max(160, "Email trop long")
  .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Email invalide")
  .optional()
  .or(z.literal(""));

const optionalUrl = z
  .string()
  .trim()
  .max(500, "URL trop longue")
  .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), "URL invalide")
  .optional()
  .or(z.literal(""));

const optionalColor = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^#[0-9a-f]{6}$/i.test(value),
    "Couleur invalide (format #RRGGBB)",
  )
  .optional()
  .or(z.literal(""));

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export const clinicSettingsSchema = z.object({
  clinicId: z.string().trim().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Nom requis").max(120, "Nom trop long"),
  legalName: optionalText(160, "Raison sociale trop longue"),
  address: optionalText(200, "Adresse trop longue"),
  city: z.string().trim().min(2, "Ville requise").max(80, "Ville trop longue"),
  country: z.string().trim().min(2, "Pays requis").max(80, "Pays trop long"),
  phone: optionalText(30, "Téléphone trop long"),
  email: optionalEmail,
  timezone: z.string().trim().min(1, "Fuseau horaire requis").max(60),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().length(3, "Devise invalide (code ISO à 3 lettres)")),
  logoUrl: optionalUrl,
  primaryColor: optionalColor,
});

export const clinicHourSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    openTime: z.string().regex(timePattern, "Heure d'ouverture invalide"),
    closeTime: z.string().regex(timePattern, "Heure de fermeture invalide"),
    isClosed: z.enum(["true", "false"]).transform((value) => value === "true"),
  })
  .refine((data) => data.isClosed || data.openTime < data.closeTime, {
    message: "L'heure de fermeture doit être après l'ouverture",
    path: ["closeTime"],
  });

const pinField = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, "Le code PIN doit contenir de 4 à 6 chiffres.");

const currentPinField = z
  .string()
  .trim()
  .regex(/^(\d{4,6})?$/, "Code PIN actuel invalide.")
  .optional()
  .or(z.literal(""));

export const clinicPinSetSchema = z
  .object({
    currentPin: currentPinField,
    pin: pinField,
    confirmPin: pinField,
  })
  .refine((data) => data.pin === data.confirmPin, {
    message: "Les deux codes PIN ne correspondent pas.",
    path: ["confirmPin"],
  });

export const clinicPinResetSchema = z
  .object({
    pin: pinField,
    confirmPin: pinField,
  })
  .refine((data) => data.pin === data.confirmPin, {
    message: "Les deux codes PIN ne correspondent pas.",
    path: ["confirmPin"],
  });

export type ClinicSettingsInput = z.infer<typeof clinicSettingsSchema>;
export type ClinicHourInput = z.infer<typeof clinicHourSchema>;
