import { z } from "zod";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(""));

export const createInvoiceSchema = z.object({
  patientId: z.string().regex(uuidPattern, "Patient invalide"),
  serviceId: z.string().regex(uuidPattern, "Prestation invalide"),
  quantity: z.coerce
    .number({ message: "Quantité invalide" })
    .int("Quantité invalide")
    .min(1, "Quantité minimale : 1")
    .max(50, "Quantité maximale : 50"),
  discountXof: z.coerce
    .number({ message: "Remise invalide" })
    .int("Remise invalide")
    .min(0, "Remise invalide")
    .max(10_000_000, "Remise trop élevée")
    .optional()
    .or(z.literal("").transform(() => 0)),
  dueDays: z.coerce
    .number({ message: "Échéance invalide" })
    .int("Échéance invalide")
    .min(0, "Échéance invalide")
    .max(90, "Échéance maximale : 90 jours")
    .optional()
    .or(z.literal("").transform(() => 0)),
});

export const paymentSchema = z.object({
  invoiceId: z.string().regex(uuidPattern, "Facture invalide"),
  amountXof: z.coerce
    .number({ message: "Montant invalide" })
    .int("Montant invalide")
    .min(1, "Montant minimal : 1 XOF"),
  method: z.enum(["cash", "wave", "orange_money", "other"]),
  reference: optionalText(120, "Référence trop longue"),
  notes: optionalText(500, "Note trop longue"),
});

export const invoiceStatusFilterSchema = z
  .enum(["unpaid", "partially_paid", "paid", "cancelled", "refunded"])
  .optional();

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
