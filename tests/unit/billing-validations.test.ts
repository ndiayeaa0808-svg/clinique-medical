import { describe, expect, it } from "vitest";

import { createInvoiceSchema, paymentSchema } from "@/lib/validations/billing";

const uuid = "123e4567-e89b-12d3-a456-426614174000";
const uuid2 = "223e4567-e89b-12d3-a456-426614174000";

describe("createInvoiceSchema", () => {
  it("accepte une facture simple", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [{ serviceId: uuid, quantity: "1", unitPriceXof: "5000" }],
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(true);
  });

  it("accepte plusieurs prestations avec prix unitaires personnalisés", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [
        { serviceId: uuid, quantity: "3", unitPriceXof: "1200" },
        { serviceId: uuid2, quantity: "1", unitPriceXof: "0" },
      ],
      discountXof: "5000",
      dueDays: "15",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(2);
      expect(result.data.items[0].quantity).toBe(3);
      expect(result.data.items[0].unitPriceXof).toBe(1200);
      expect(result.data.items[1].unitPriceXof).toBe(0);
      expect(result.data.discountXof).toBe(5000);
      expect(result.data.dueDays).toBe(15);
    }
  });

  it("rejette une quantité nulle", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [{ serviceId: uuid, quantity: "0", unitPriceXof: "1000" }],
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un prix unitaire négatif", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [{ serviceId: uuid, quantity: "1", unitPriceXof: "-10" }],
    });
    expect(result.success).toBe(false);
  });

  it("exige au moins une prestation", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [],
      discountXof: "0",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });

  it("rejette une remise négative", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: uuid,
      items: [{ serviceId: uuid, quantity: "1", unitPriceXof: "1000" }],
      discountXof: "-100",
      dueDays: "0",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un patient invalide", () => {
    const result = createInvoiceSchema.safeParse({
      patientId: "abc",
      items: [{ serviceId: uuid, quantity: "1", unitPriceXof: "1000" }],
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
