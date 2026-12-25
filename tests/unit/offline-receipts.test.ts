import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildOfflineReceiptDraft,
  createOfflineReceipt,
  listOfflineReceipts,
} from "@/lib/offline/receipts";

describe("reçus provisoires hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("attribue des numéros provisoires croissants et conserve le reçu", () => {
    const first = createOfflineReceipt({
      patientName: "Awa Diop",
      clinicName: "Clinique du Plateau",
      items: [{ label: "Consultation générale", quantity: 1, amountXof: 10_000 }],
      totalXof: 10_000,
      balanceBeforeXof: 10_000,
      amountXof: 10_000,
      method: "wave",
    });
    const second = createOfflineReceipt({
      patientName: "Moussa Ndiaye",
      amountXof: 5_000,
    });

    expect(first.number).toBe("R-001");
    expect(second.number).toBe("R-002");
    expect(first.createdAt).toBe("2026-03-10T10:00:00.000Z");
    expect(listOfflineReceipts().map((receipt) => receipt.number)).toEqual(["R-001", "R-002"]);
    expect(first.balanceBeforeXof).toBe(10_000);
  });

  it("réinitialise le compteur au changement de jour (heure de Dakar)", () => {
    createOfflineReceipt({ patientName: "Awa Diop", amountXof: 5_000 });
    vi.setSystemTime(new Date("2026-03-11T00:30:00.000Z"));

    const nextDay = createOfflineReceipt({ patientName: "Awa Diop", amountXof: 5_000 });

    expect(nextDay.number).toBe("R-001");
    expect(nextDay.receiptDate).toBe("2026-03-11");
  });

  it("lit le montant et le moyen de paiement depuis le formulaire", () => {
    const formData = new FormData();
    formData.set("amountXof", "4000");
    formData.set("method", "orange_money");
    formData.set("reference", "OM-123");

    const draft = buildOfflineReceiptDraft(formData, {
      patientName: "Fatou Sow",
      totalXof: 10_000,
      balanceBeforeXof: 10_000,
      amountXof: 10_000,
      method: "cash",
    });

    expect(draft).not.toBeNull();
    const receipt = createOfflineReceipt(
      {
        ...draft!,
        items: [{ label: "Échographie", quantity: 1, amountXof: 10_000 }],
      },
      "queue-entry-1",
    );
    expect(receipt.amountXof).toBe(4_000);
    expect(receipt.method).toBe("orange_money");
    expect(receipt.reference).toBe("OM-123");
    expect(receipt.balanceBeforeXof).toBe(10_000);
    expect(receipt.queueEntryId).toBe("queue-entry-1");
  });

  it("refuse un montant nul ou invalide", () => {
    const formData = new FormData();
    formData.set("amountXof", "0");

    expect(
      buildOfflineReceiptDraft(formData, {
        patientName: "Fatou Sow",
        amountXof: 10_000,
      }),
    ).toBeNull();
  });
});
