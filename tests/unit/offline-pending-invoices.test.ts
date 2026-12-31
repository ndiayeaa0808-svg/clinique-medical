import { describe, expect, it } from "vitest";

import {
  filterPendingOfflineInvoices,
  listPendingOfflineInvoices,
  pendingOfflineInvoiceTotals,
} from "@/lib/offline/pending-invoices";
import type { OfflineQueueRecord } from "@/lib/offline/pending-stats";
import type { OfflineTicket } from "@/lib/offline/tickets";

function queueRecord(
  id: string,
  operation: string,
  entries: [string, string][],
  createdAt: number,
  overrides: Partial<OfflineQueueRecord> = {},
): OfflineQueueRecord {
  return {
    id,
    operation,
    entries,
    createdAt,
    attempts: 0,
    lastError: null,
    status: "pending",
    ...overrides,
  };
}

function ticket(number: string, queueEntryId: string, services: string[]): OfflineTicket {
  return {
    id: `ticket-${number}`,
    number,
    patientName: "Patient",
    services,
    doctorName: null,
    visitType: "walk_in",
    notes: null,
    clinicName: null,
    createdAt: new Date(1_000).toISOString(),
    ticketDate: "2026-03-10",
    queueEntryId,
    status: "pending",
  };
}

describe("factures provisoires hors ligne", () => {
  it("dérive les factures des enregistrements d'arrivants en attente", () => {
    const queue: OfflineQueueRecord[] = [
      queueRecord(
        "entry-paid",
        "guichet_check_in",
        [
          ["firstName", "Awa"],
          ["lastName", "Diop"],
          ["serviceId", "s1"],
          ["quantity", "2"],
          ["unitPriceXof", "5000"],
          ["paymentOption", "now"],
          ["paymentMethod", "wave"],
        ],
        1_000,
      ),
      queueRecord(
        "entry-unpaid",
        "guichet_check_in",
        [
          ["firstName", "Moussa"],
          ["lastName", "Ndiaye"],
          ["serviceId", "s2"],
          ["quantity", "1"],
          ["unitPriceXof", "7500"],
          ["paymentOption", "later"],
        ],
        2_000,
        { status: "syncing" },
      ),
      queueRecord("entry-other", "create_invoice", [["serviceId", "s3"]], 3_000),
    ];
    const tickets = [
      ticket("H-001", "entry-paid", ["Consultation générale ×2"]),
      ticket("H-002", "entry-unpaid", ["Échographie"]),
    ];

    const pending = listPendingOfflineInvoices(queue, tickets);

    expect(pending.map((invoice) => invoice.ticketNumber)).toEqual(["H-002", "H-001"]);

    const paid = pending.find((invoice) => invoice.queueEntryId === "entry-paid");
    expect(paid).toMatchObject({
      patientName: "Awa Diop",
      services: ["Consultation générale ×2"],
      totalXof: 10_000,
      amountPaidXof: 10_000,
      balanceXof: 0,
      paymentMethod: "wave",
      status: "pending",
    });

    const unpaid = pending.find((invoice) => invoice.queueEntryId === "entry-unpaid");
    expect(unpaid).toMatchObject({
      patientName: "Moussa Ndiaye",
      services: ["Échographie"],
      totalXof: 7_500,
      amountPaidXof: 0,
      balanceXof: 7_500,
      paymentMethod: null,
      status: "syncing",
    });

    expect(pendingOfflineInvoiceTotals(pending)).toEqual({
      count: 2,
      outstanding: 7_500,
      paid: 10_000,
    });
  });

  it("filtre par statut de paiement et conserve les conflits", () => {
    const pending = listPendingOfflineInvoices(
      [
        queueRecord(
          "entry-paid",
          "guichet_check_in",
          [
            ["firstName", "Awa"],
            ["serviceId", "s1"],
            ["unitPriceXof", "5000"],
            ["paymentOption", "now"],
          ],
          1_000,
        ),
        queueRecord(
          "entry-blocked",
          "guichet_check_in",
          [
            ["firstName", "Moussa"],
            ["serviceId", "s2"],
            ["unitPriceXof", "7500"],
            ["paymentOption", "later"],
          ],
          2_000,
          { status: "blocked", lastError: "Conflit de version" },
        ),
      ],
      [],
    );

    expect(filterPendingOfflineInvoices(pending, "paid").map((invoice) => invoice.id)).toEqual([
      "entry-paid",
    ]);
    expect(filterPendingOfflineInvoices(pending, "unpaid").map((invoice) => invoice.id)).toEqual([
      "entry-blocked",
    ]);
    expect(filterPendingOfflineInvoices(pending, "unpaid")[0]?.status).toBe("blocked");
    expect(filterPendingOfflineInvoices(pending, "unpaid")[0]?.error).toBe("Conflit de version");
  });
});
