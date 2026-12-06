import { describe, expect, it } from "vitest";

import { createInvoiceSchema, paymentSchema } from "@/lib/validations/billing";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("createInvoiceSchema", () => {
  it("accepte une facture simple", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      quantity: "1",
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(true);
  });

  it("convertit les champs numériques", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      quantity: "3",
      discountXof: "5000",
      dueDays: "15",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.quantity).toBe(3);
      expect(result.data.discountXof).toBe(5000);
      expect(result.data.dueDays).toBe(15);
    }
  });

  it("rejette une quantité nulle", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      quantity: "0",
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });

  it("rejette une remise négative", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      quantity: "1",
      discountXof: "-100",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un patient invalide", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: "abc",
      serviceId: uuid,
      quantity: "1",
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });
});

describe("paymentSchema", () => {
  it("accepte un paiement en espèces", () => {
    const result = paymentSchema.safeParse({
      invoiceId: uuid,
      amountXof: "15000",
      method: "cash",
      reference: "",
      notes: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.amountXof).toBe(15000);
    }
  });

  it("rejette un montant nul", () => {
    const result = paymentSchema.safeParse({
      invoiceId: uuid,
      amountXof: "0",
      method: "wave",
      reference: "",
      notes: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un moyen de paiement inconnu", () => {
    const result = paymentSchema.safeParse({
      invoiceId: uuid,
      amountXof: "1000",
      method: "bitcoin",
      reference: "",
      notes: "",
    });
    expect(result.success).toBe(false);
  });
});
