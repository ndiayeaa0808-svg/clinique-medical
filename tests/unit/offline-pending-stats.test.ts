import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { computePendingOfflineStats, dateInDakar } from "@/lib/offline/pending-stats";
import type { OfflineQueueRecord } from "@/lib/offline/pending-stats";

function record(
  operation: string,
  entries: [string, string][],
  createdAt: number,
): OfflineQueueRecord {
  return {
    id: `${operation}-${createdAt}`,
    operation,
    entries,
    createdAt,
    attempts: 0,
    lastError: null,
    status: "pending",
  };
}

describe("statistiques optimistes hors ligne", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("compte les patients, tickets, encaissements, dépenses et factures en attente", () => {
    const now = Date.parse("2026-03-10T10:00:00.000Z");
    const queue: OfflineQueueRecord[] = [
      record(
        "guichet_check_in",
        [
          ["firstName", "Awa"],
          ["serviceId", "s1"],
          ["quantity", "1"],
          ["unitPriceXof", "5000"],
          ["paymentOption", "now"],
        ],
        now,
      ),
      record(
        "guichet_check_in",
        [
          ["firstName", "Moussa"],
          ["serviceId", "s2"],
          ["quantity", "2"],
          ["unitPriceXof", "7500"],
          ["paymentOption", "later"],
        ],
        now + 1000,
      ),
      record("issue_queue_ticket", [["patientId", "p1"]], now + 2000),
      record("create_patient", [["firstName", "Fatou"]], now + 3000),
      record("quick_pay", [["amountXof", "12000"]], now + 4000),
      record("record_payment", [["amountXof", "3000"]], now + 5000),
      record("create_invoice", [["serviceId", "s3"], ["quantity", "1"], ["unitPriceXof", "4000"]], now + 6000),
      record("create_expense", [["amountXof", "2500"]], now + 7000),
      record("finalize_consultation", [["consultationId", "c1"]], now + 8000),
    ];
    const range = { startDate: "2026-03-10", endDate: "2026-03-11" };

    const stats = computePendingOfflineStats(queue, range);

    expect(stats).toEqual({
      newPatients: 3,
      appointments: 0,
      completedAppointments: 0,
      consultations: 1,
      tickets: 3,
      paymentsCount: 3,
      revenue: 20000,
      expenses: 2500,
      openInvoices: 2,
      outstanding: 19000,
    });
  });

  it("filtre par date de Dakar et par date de rendez-vous", () => {
    const yesterday = Date.parse("2026-03-09T10:00:00.000Z");
    const today = Date.parse("2026-03-10T10:00:00.000Z");
    const queue: OfflineQueueRecord[] = [
      record("create_patient", [["firstName", "Hier"]], yesterday),
      record("create_patient", [["firstName", "Aujourd'hui"]], today),
      record("book_appointment", [["startsAt", "2026-03-10T14:30"]], yesterday),
      record("book_appointment", [["startsAt", "2026-03-11T09:00"]], today),
      record("update_appointment_status", [["status", "completed"]], today),
    ];
    const range = { startDate: "2026-03-10", endDate: "2026-03-11" };

    const stats = computePendingOfflineStats(queue, range);

    expect(stats.newPatients).toBe(1);
    expect(stats.appointments).toBe(1);
    expect(stats.completedAppointments).toBe(1);
    expect(computePendingOfflineStats(queue).newPatients).toBe(2);
    expect(dateInDakar("2026-03-09T23:30:00.000Z")).toBe("2026-03-09");
    expect(dateInDakar("2026-03-10T00:30:00.000Z")).toBe("2026-03-10");
  });
});
