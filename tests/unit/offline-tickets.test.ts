import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearOfflineTickets,
  createOfflineTicket,
  filterPendingOfflineTickets,
  getOfflineTicketsSnapshot,
  listOfflineTickets,
  subscribeOfflineTickets,
} from "@/lib/offline/tickets";

describe("tickets provisoires hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("attribue des numéros provisoires croissants et conserve le ticket", () => {
    const first = createOfflineTicket({
      patientName: "Awa Diop",
      services: ["Consultation générale"],
      doctorName: "Dr Fall",
      clinicName: "Clinique du Plateau",
    });
    const second = createOfflineTicket({
      patientName: "Moussa Ndiaye",
      services: [],
    });

    expect(first.number).toBe("H-001");
    expect(second.number).toBe("H-002");
    expect(first.createdAt).toBe("2026-03-10T10:00:00.000Z");
    expect(listOfflineTickets().map((ticket) => ticket.number)).toEqual(["H-001", "H-002"]);
    expect(first.queueEntryId).toBeNull();
    expect(second.doctorName).toBeNull();
    expect(second.visitType).toBe("walk_in");
  });

  it("réinitialise le compteur au changement de jour (heure de Dakar)", () => {
    createOfflineTicket({ patientName: "Awa Diop", services: [] });
    vi.setSystemTime(new Date("2026-03-11T00:30:00.000Z"));

    const nextDay = createOfflineTicket({ patientName: "Awa Diop", services: [] });

    expect(nextDay.number).toBe("H-001");
    expect(nextDay.ticketDate).toBe("2026-03-11");
  });

  it("associe le ticket provisoire à l'entrée de file synchronisée plus tard", () => {
    const ticket = createOfflineTicket(
      { patientName: "  Fatou Sow ", services: ["  ", "Échographie"], notes: "  Contrôle  " },
      "queue-entry-1",
    );

    expect(ticket.queueEntryId).toBe("queue-entry-1");
    expect(ticket.patientName).toBe("Fatou Sow");
    expect(ticket.services).toEqual(["Échographie"]);
    expect(ticket.notes).toBe("Contrôle");
  });

  it("n'expose que les tickets dont l'action locale est encore en attente", () => {
    const pending = createOfflineTicket(
      { patientName: "Awa Diop", services: [] },
      "queue-entry-1",
    );
    createOfflineTicket({ patientName: "Moussa Ndiaye", services: [] }, "queue-entry-2");
    createOfflineTicket({ patientName: "Sans file", services: [] });

    const visible = filterPendingOfflineTickets(listOfflineTickets(), [
      { id: "queue-entry-1" },
      { id: "autre-action" },
    ]);

    expect(visible.map((ticket) => ticket.id)).toEqual([pending.id]);
    expect(filterPendingOfflineTickets(listOfflineTickets(), [])).toEqual([]);
  });

  it("notifie les abonnés et purge l'historique local", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOfflineTickets(listener);

    createOfflineTicket({ patientName: "Awa Diop", services: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getOfflineTicketsSnapshot()).toHaveLength(1);

    clearOfflineTickets();
    expect(listOfflineTickets()).toEqual([]);
    expect(getOfflineTicketsSnapshot()).toEqual([]);

    unsubscribe();
  });
});
