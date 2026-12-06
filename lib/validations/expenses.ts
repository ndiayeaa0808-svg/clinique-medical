import { z } from "zod";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export const expenseSchema = z.object({
  label: z.string().trim().min(1, "Libellé requis").max(160, "Libellé trop long"),
  category: z.string().trim().max(80, "Catégorie trop longue").optional().or(z.literal("")),
  amountXof: z.coerce
    .number()
    .int("Montant invalide")
    .positive("Le montant doit être positif")
    .max(1_000_000_000, "Montant trop élevé"),
  spentAt: z
    .string()
    .regex(isoDatePattern, "Date invalide")
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Date invalide"),
  notes: z.string().trim().max(500, "Notes trop longues").optional().or(z.literal("")),
});

export type ExpenseInput = z.infer<typeof expenseSchema>;

export const expenseIdSchema = z.object({
  expenseId: z.string().regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "Dépense invalide",
  ),
});
