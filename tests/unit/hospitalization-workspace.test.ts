import { describe, expect, it } from "vitest";

import {
  estimateAccommodationXof,
  hospitalizationDays,
  mergeHospitalizationWorkspace,
  prepareChargeDrafts,
  snapshotFromWorkspace,
  type HospitalizationSnapshot,
  type HospitalizationWorkspaceData,
  type LocalStayOverlay,
  type WorkspaceCharge,
  type WorkspaceStay,
} from "@/lib/hospitalization/workspace";

const stayId = "123e4567-e89b-12d3-a456-426614174000";
const patientId = "223e4567-e89b-12d3-a456-426614174000";
const invoiceId = "323e4567-e89b-12d3-a456-426614174000";
const chargeId = "423e4567-e89b-12d3-a456-426614174000";
const localChargeId = "523e4567-e89b-12d3-a456-426614174000";

function sampleStay(overrides: Partial<WorkspaceStay> = {}): WorkspaceStay {
  return {
    id: stayId,
    patientId,
    invoiceId,
    admittedAt: "2026-12-31T22:30:00.000Z",
    dischargedAt: null,
    status: "admitted",
    ward: "Médecine",
    dailyRateXof: 15000,
    reason: "Paludisme grave",
    notes: null,
    dischargeReason: null,
    cancelledAt: null,
    createdAt: "2026-12-31T22:30:00.000Z",
    ...overrides,
  };
}

function sampleCharge(overrides: Partial<WorkspaceCharge> = {}): WorkspaceCharge {
  return {
    id: chargeId,
    hospitalizationId: stayId,
    invoiceId,
    serviceId: "623e4567-e89b-12d3-a456-426614174000",
    label: "Perfusion",
    note: null,
    quantity: 2,
    unitPriceXof: 10000,
    lineTotalXof: 20000,
    chargedAt: "2026-12-31T23:00:00.000Z",
    ...overrides,
  };
}

function sampleWorkspace(
  overrides: Partial<HospitalizationWorkspaceData> = {},
): HospitalizationWorkspaceData {
  return {
    stays: [sampleStay()],
    charges: [sampleCharge()],
    invoices: [
      {
        id: invoiceId,
        invoiceNumber: "FAC-001",
        patientId,
        status: "unpaid",
        subtotalXof: 20000,
        discountXof: 0,
        totalXof: 20000,
        amountPaidXof: 5000,
        balanceXof: 15000,
        issuedAt: "2026-12-31T22:30:00.000Z",
      },
    ],
    patients: [
      {
        id: patientId,
        firstName: "Awa",
        lastName: "Diop",
        patientNumber: "PAT-001",
        phone: "770000000",
      },
    ],
    services: [],
    canManage: true,
    canCancel: true,
    generatedAt: "2027-01-01T08:00:00.000Z",
    ...overrides,
  };
}

describe("hospitalizationDays", () => {
  it("compte en jours calendaires Dakar avec un minimum de 1", () => {
    expect(hospitalizationDays("2026-12-31T22:30:00.000Z", "2026-12-31T23:30:00.000Z")).toBe(1);
    expect(hospitalizationDays("2026-12-31T22:30:00.000Z", "2027-01-02T00:30:00.000Z")).toBe(2);
    expect(hospitalizationDays("2026-12-31T12:00:00.000Z", "2027-01-03T09:00:00.000Z")).toBe(3);
  });

  it("renvoie 1 pour des dates invalides ou une sortie antérieure", () => {
    expect(hospitalizationDays("date-invalide", "2027-01-01T00:00:00.000Z")).toBe(1);
    expect(hospitalizationDays("2027-01-03T00:00:00.000Z", "2027-01-01T00:00:00.000Z")).toBe(1);
  });

  it("plafonne la durée à 3650 jours", () => {
    expect(hospitalizationDays("2026-01-01T00:00:00.000Z", "2050-01-01T00:00:00.000Z")).toBe(3650);
  });
});

describe("estimateAccommodationXof", () => {
  it("facture les jours calendaires au tarif journalier", () => {
    expect(
      estimateAccommodationXof("2026-12-31T22:30:00.000Z", "2027-01-02T00:30:00.000Z", 15000),
    ).toBe(30000);
  });

  it("renvoie 0 lorsque le tarif journalier est nul", () => {
    expect(
      estimateAccommodationXof("2026-12-31T22:30:00.000Z", "2027-01-05T00:30:00.000Z", 0),
    ).toBe(0);
  });
});

describe("prepareChargeDrafts", () => {
  const service = {
    id: "623e4567-e89b-12d3-a456-426614174000",
    name: "Perfusion",
    priceXof: 10000,
    category: "soins",
  };
  const emptyDraft = {
    key: "draft-0",
    serviceId: "",
    label: "",
    quantity: "1",
    unitPriceXof: "",
    note: "",
  };

  it("prépare plusieurs actes catalogue et montant libre en une seule liste", () => {
    const result = prepareChargeDrafts(
      [
        { ...emptyDraft, key: "draft-1", serviceId: service.id },
        {
          ...emptyDraft,
          key: "draft-2",
          label: "Pansement",
          quantity: "2",
          unitPriceXof: "3000",
          note: "quotidien",
        },
        { ...emptyDraft, key: "draft-3" },
      ],
      [service],
    );

    expect(result).toEqual({
      ok: true,
      items: [
        {
          serviceId: service.id,
          label: "Perfusion",
          note: null,
          quantity: 1,
          unitPriceXof: 10000,
        },
        {
          serviceId: null,
          label: "Pansement",
          note: "quotidien",
          quantity: 2,
          unitPriceXof: 3000,
        },
      ],
    });
  });

  it("refuse une liste sans acte", () => {
    expect(prepareChargeDrafts([emptyDraft], [service])).toEqual({
      ok: false,
      error: "Ajoutez au moins un acte.",
    });
  });

  it("refuse un libellé manquant ou une quantité invalide", () => {
    expect(prepareChargeDrafts([{ ...emptyDraft, unitPriceXof: "2000" }], [service])).toEqual({
      ok: false,
      error: "Libellé de l'acte requis (2 caractères minimum).",
    });
    expect(
      prepareChargeDrafts(
        [{ ...emptyDraft, label: "Pansement", unitPriceXof: "2000", quantity: "0" }],
        [service],
      ),
    ).toEqual({ ok: false, error: "Quantité invalide (1 à 100)." });
  });
});

describe("mergeHospitalizationWorkspace", () => {
  it("ajoute un acte local et recalcule la facture provisoire", () => {
    const base = sampleWorkspace();
    const snapshot = snapshotFromWorkspace(sampleStay(), base.charges, {
      accommodationItemId: "723e4567-e89b-12d3-a456-426614174000",
    });
    const overlay: LocalStayOverlay = {
      snapshot: {
        ...snapshot,
        charges: [
          ...snapshot.charges.map((charge) => ({
            id: charge.id,
            serviceId: charge.serviceId,
            label: charge.label,
            note: charge.note,
            unitPriceXof: charge.unitPriceXof,
            quantity: charge.quantity,
            chargedAt: charge.chargedAt,
          })),
          {
            id: localChargeId,
            serviceId: null,
            label: "Pansement",
            note: "quotidien",
            unitPriceXof: 3000,
            quantity: 1,
            chargedAt: "2027-01-01T08:10:00.000Z",
          },
        ],
      },
      patient: base.patients[0],
      updatedAt: Date.now(),
      baseGeneratedAt: base.generatedAt,
      queueEntryId: "queue-1",
      synced: false,
      error: null,
    };

    const merged = mergeHospitalizationWorkspace(base, [overlay]);
    expect(merged.pendingOverlayIds).toEqual([stayId]);
    expect(merged.data.charges).toHaveLength(2);
    const invoice = merged.data.invoices[0];
    expect(invoice.subtotalXof).toBe(23000);
    expect(invoice.totalXof).toBe(23000);
    expect(invoice.amountPaidXof).toBe(5000);
    expect(invoice.balanceXof).toBe(18000);
    expect(invoice.status).toBe("partially_paid");
    expect(merged.data.charges.map((charge) => charge.id)).toContain(localChargeId);
  });

  it("crée une facture locale pour un nouveau séjour et inclut l'hébergement à la sortie", () => {
    const base = sampleWorkspace({ stays: [], charges: [], invoices: [] });
    const snapshot: HospitalizationSnapshot = {
      id: "823e4567-e89b-12d3-a456-426614174000",
      patientId,
      reason: "Surveillance",
      ward: null,
      dailyRateXof: 10000,
      admittedAt: "2026-12-31T22:30:00.000Z",
      notes: null,
      status: "discharged",
      dischargedAt: "2027-01-02T00:30:00.000Z",
      dischargeReason: "Amélioration",
      dischargeNotes: null,
      accommodationItemId: "923e4567-e89b-12d3-a456-426614174000",
      charges: [
        {
          id: localChargeId,
          serviceId: null,
          label: "Injection",
          note: null,
          unitPriceXof: 2500,
          quantity: 1,
          chargedAt: "2026-12-31T23:00:00.000Z",
        },
      ],
    };
    const overlay: LocalStayOverlay = {
      snapshot,
      patient: base.patients[0],
      updatedAt: 10,
      baseGeneratedAt: base.generatedAt,
      queueEntryId: "queue-2",
      synced: false,
      error: null,
    };

    const merged = mergeHospitalizationWorkspace(base, [overlay]);
    expect(merged.pendingOverlayIds).toEqual([snapshot.id]);
    const stay = merged.data.stays[0];
    expect(stay.status).toBe("discharged");
    expect(stay.invoiceId).toBe(`local:${snapshot.id}`);
    const invoice = merged.data.invoices[0];
    expect(invoice.id).toBe(`local:${snapshot.id}`);
    expect(invoice.invoiceNumber).toBe("En attente de synchronisation");
    expect(invoice.totalXof).toBe(22500);
    expect(invoice.balanceXof).toBe(22500);
    expect(merged.data.charges[0].lineTotalXof).toBe(2500);
  });

  it("ignore un overlay déjà reflété par le serveur", () => {
    const base = sampleWorkspace();
    const overlay: LocalStayOverlay = {
      snapshot: {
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
        accommodationItemId: null,
        charges: [
          {
            id: chargeId,
            serviceId: "623e4567-e89b-12d3-a456-426614174000",
            label: "Perfusion",
            note: null,
            unitPriceXof: 10000,
            quantity: 2,
            chargedAt: "2026-12-31T23:00:00.000Z",
          },
        ],
      },
      patient: base.patients[0],
      updatedAt: 10,
      baseGeneratedAt: base.generatedAt,
      queueEntryId: null,
      synced: true,
      error: null,
    };

    const merged = mergeHospitalizationWorkspace(base, [overlay]);
    expect(merged.pendingOverlayIds).toEqual([]);
    expect(merged.data).toEqual(base);
  });
});
