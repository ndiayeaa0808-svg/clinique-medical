import { describe, expect, it } from "vitest";

import {
  admitHospitalizationSchema,
  cancelHospitalizationSchema,
  dischargeHospitalizationSchema,
  hospitalizationChargesSchema,
  hospitalizationSnapshotSchema,
} from "@/lib/validations/hospitalization";

const patientId = "123e4567-e89b-12d3-a456-426614174000";
const stayId = "223e4567-e89b-12d3-a456-426614174000";
const serviceId = "323e4567-e89b-12d3-a456-426614174000";

describe("admitHospitalizationSchema", () => {
  it("accepte une admission valide avec tarif par défaut", () => {
    const result = admitHospitalizationSchema.safeParse({
      patientId,
      reason: "Surveillance post-opératoire",
      ward: "",
      dailyRateXof: "",
      admittedAt: "",
      notes: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.dailyRateXof).toBe(0);
    }
  });

  it("convertit le tarif journalier et accepte une date d'admission", () => {
    const result = admitHospitalizationSchema.safeParse({
      patientId,
      reason: "Paludisme grave",
      ward: "Médecine interne",
      dailyRateXof: "15000",
      admittedAt: "2026-12-22T08:30",
      notes: "À jeun",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.dailyRateXof).toBe(15000);
      expect(result.data.ward).toBe("Médecine interne");
    }
  });

  it("rejette un motif trop court, un tarif négatif ou une date invalide", () => {
    expect(
      admitHospitalizationSchema.safeParse({ patientId, reason: "ab" }).success,
    ).toBe(false);
    expect(
      admitHospitalizationSchema.safeParse({ patientId, reason: "Paludisme", dailyRateXof: "-1" })
        .success,
    ).toBe(false);
    expect(
      admitHospitalizationSchema.safeParse({
        patientId,
        reason: "Paludisme",
        admittedAt: "pas-une-date",
      }).success,
    ).toBe(false);
    expect(
      admitHospitalizationSchema.safeParse({ patientId: "abc", reason: "Paludisme" }).success,
    ).toBe(false);
  });
});

describe("hospitalizationChargesSchema", () => {
  it("accepte un acte avec quantité par défaut", () => {
    const result = hospitalizationChargesSchema.safeParse({
      hospitalizationId: stayId,
      items: [{ serviceId, quantity: "", unitPriceXof: "7500" }],
      note: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0].quantity).toBe(1);
      expect(result.data.items[0].unitPriceXof).toBe(7500);
    }
  });

  it("accepte plusieurs actes avec des prix unitaires personnalisés", () => {
    const result = hospitalizationChargesSchema.safeParse({
      hospitalizationId: stayId,
      items: [
        { serviceId, quantity: "2", unitPriceXof: "3000" },
        { serviceId: "423e4567-e89b-12d3-a456-426614174000", quantity: "1", unitPriceXof: "0" },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(2);
    }
  });

  it("rejette une quantité nulle ou supérieure à 100 et un service invalide", () => {
    expect(
      hospitalizationChargesSchema.safeParse({
        hospitalizationId: stayId,
        items: [{ serviceId, quantity: "0", unitPriceXof: "0" }],
      }).success,
    ).toBe(false);
    expect(
      hospitalizationChargesSchema.safeParse({
        hospitalizationId: stayId,
        items: [{ serviceId, quantity: "101", unitPriceXof: "0" }],
      }).success,
    ).toBe(false);
    expect(
      hospitalizationChargesSchema.safeParse({
        hospitalizationId: stayId,
        items: [{ serviceId: "abc", quantity: "1", unitPriceXof: "0" }],
      }).success,
    ).toBe(false);
  });

  it("exige au moins un acte", () => {
    expect(
      hospitalizationChargesSchema.safeParse({
        hospitalizationId: stayId,
        items: [],
      }).success,
    ).toBe(false);
  });
});

describe("dischargeHospitalizationSchema", () => {
  it("accepte une sortie immédiate sans date", () => {
    const result = dischargeHospitalizationSchema.safeParse({
      hospitalizationId: stayId,
      dischargedAt: "",
      dischargeReason: "",
      notes: "",
    });
    expect(result.success).toBe(true);
  });

  it("rejette une date de sortie invalide", () => {
    expect(
      dischargeHospitalizationSchema.safeParse({
        hospitalizationId: stayId,
        dischargedAt: "demain",
      }).success,
    ).toBe(false);
  });
});

describe("cancelHospitalizationSchema", () => {
  it("exige un code PIN de 4 à 6 chiffres", () => {
    expect(
      cancelHospitalizationSchema.safeParse({
        hospitalizationId: stayId,
        pin: "1234",
        reason: "",
      }).success,
    ).toBe(true);
    expect(
      cancelHospitalizationSchema.safeParse({
        hospitalizationId: stayId,
        pin: "12",
      }).success,
    ).toBe(false);
    expect(
      cancelHospitalizationSchema.safeParse({
        hospitalizationId: stayId,
        pin: "abcd",
      }).success,
    ).toBe(false);
  });
});

describe("hospitalizationSnapshotSchema", () => {
  const chargeId = "423e4567-e89b-12d3-a456-426614174000";
  const accommodationId = "523e4567-e89b-12d3-a456-426614174000";

  function baseSnapshot() {
    return {
      id: stayId,
      patientId,
      reason: "Paludisme grave",
      ward: "Médecine",
      dailyRateXof: 15000,
      admittedAt: "2026-12-31T22:30:00.000Z",
      notes: null,
      status: "admitted",
      dischargedAt: null,
      dischargeReason: null,
      dischargeNotes: null,
      accommodationItemId: accommodationId,
      charges: [
        {
          id: chargeId,
          serviceId,
          label: "Perfusion",
          note: "matin",
          unitPriceXof: 10000,
          quantity: 2,
          chargedAt: "2026-12-31T23:00:00.000Z",
        },
      ],
    };
  }

  it("accepte un séjour admis avec actes catalogue et montant libre", () => {
    const result = hospitalizationSnapshotSchema.safeParse({
      ...baseSnapshot(),
      charges: [
        ...baseSnapshot().charges,
        {
          id: "623e4567-e89b-12d3-a456-426614174000",
          serviceId: null,
          label: "Pansement",
          unitPriceXof: 3000,
          quantity: 1,
          chargedAt: "2027-01-01T08:00:00.000Z",
        },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.charges).toHaveLength(2);
      expect(result.data.charges[1].serviceId).toBeNull();
      expect(result.data.charges[1].note).toBeNull();
    }
  });

  it("accepte une sortie avec date postérieure à l'admission", () => {
    const result = hospitalizationSnapshotSchema.safeParse({
      ...baseSnapshot(),
      status: "discharged",
      dischargedAt: "2027-01-02T09:00:00.000Z",
      dischargeReason: "Amélioration",
      dischargeNotes: "Contrôle dans une semaine",
    });
    expect(result.success).toBe(true);
  });

  it("rejette une sortie sans date ou antérieure à l'admission", () => {
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        status: "discharged",
      }).success,
    ).toBe(false);
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        status: "discharged",
        dischargedAt: "2026-12-30T09:00:00.000Z",
      }).success,
    ).toBe(false);
  });

  it("rejette un montant libre sans libellé et les identifiants d'actes en double", () => {
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        charges: [
          {
            id: chargeId,
            serviceId: null,
            label: "a",
            unitPriceXof: 1000,
            quantity: 1,
            chargedAt: "2026-12-31T23:00:00.000Z",
          },
        ],
      }).success,
    ).toBe(false);

    const charge = baseSnapshot().charges[0];
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        charges: [charge, { ...charge }],
      }).success,
    ).toBe(false);
  });

  it("rejette les quantités hors bornes et un identifiant invalide", () => {
    const charge = baseSnapshot().charges[0];
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        charges: [{ ...charge, quantity: 101 }],
      }).success,
    ).toBe(false);
    expect(
      hospitalizationSnapshotSchema.safeParse({
        ...baseSnapshot(),
        id: "abc",
      }).success,
    ).toBe(false);
  });
});
