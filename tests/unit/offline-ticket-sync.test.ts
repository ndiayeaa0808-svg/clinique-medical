import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearOfflineQueue,
  enqueueOfflineReceptionAction,
  flushOfflineQueueEntry,
  getOfflineQueueSnapshot,
  refreshOfflineQueueFromStorage,
} from "@/lib/offline/queue";
import {
  clearOfflineTickets,
  createOfflineTicket,
  listOfflineTickets,
  listVisibleOfflineTicketItems,
} from "@/lib/offline/tickets";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
}

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("cycle de synchronisation des tickets hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearOfflineQueue();
    clearOfflineTickets();
    refreshOfflineQueueFromStorage();
    setOnline(true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    clearOfflineQueue();
    clearOfflineTickets();
    setOnline(true);
  });

  it("passe le ticket en synchronisé après confirmation serveur et évite les doublons", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "guichet_check_in",
      entries: [["firstName", "Awa"]],
    });
    const ticket = createOfflineTicket({ patientName: "Awa Diop", services: ["Consultation"] }, entry.id);
    const serverTicketId = "11111111-1111-4111-8111-111111111111";
    setOnline(true);
    const fetchMock = mockFetchResponse(200, {
      ok: true,
      redirectTo: `/reception/guichet/etape-2?patientId=p1&facture=f1&ticket=${serverTicketId}&paiement=1`,
    });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result.ok).toBe(true);
    const stored = listOfflineTickets().find((candidate) => candidate.id === ticket.id);
    expect(stored?.status).toBe("synced");
    expect(stored?.serverTicketId).toBe(serverTicketId);
    expect(stored?.syncedAt).toBeTruthy();

    const visibleWithoutServer = listVisibleOfflineTicketItems(listOfflineTickets(), []);
    expect(visibleWithoutServer.map((item) => item.syncState)).toEqual(["synced"]);
    const visibleWithServer = listVisibleOfflineTicketItems(
      listOfflineTickets(),
      [],
      new Set([serverTicketId]),
    );
    expect(visibleWithServer).toEqual([]);

    await flushOfflineQueueEntry(entry.id);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("conserve un échec définitif visible et signale les erreurs temporaires", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [["patientId", "p1"]],
    });
    const ticket = createOfflineTicket({ patientName: "Moussa Ndiaye", services: [] }, entry.id);
    setOnline(true);
    mockFetchResponse(200, {
      ok: false,
      retryable: false,
      error: "Patient introuvable.",
    });

    await flushOfflineQueueEntry(entry.id);

    const failed = listVisibleOfflineTicketItems(listOfflineTickets(), []);
    expect(failed).toHaveLength(1);
    expect(failed[0]?.ticket.id).toBe(ticket.id);
    expect(failed[0]?.syncState).toBe("failed");
    expect(failed[0]?.error).toBe("Patient introuvable.");

    vi.unstubAllGlobals();
    setOnline(false);
    const retryEntry = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [["patientId", "p2"]],
    });
    const retryTicket = createOfflineTicket({ patientName: "Fatou Sow", services: [] }, retryEntry.id);
    setOnline(true);
    mockFetchResponse(503, { error: "Indisponible" });

    await flushOfflineQueueEntry(retryEntry.id);

    const visible = listVisibleOfflineTicketItems(
      listOfflineTickets(),
      getOfflineQueueSnapshot(),
    );
    const pendingItem = visible.find((item) => item.ticket.id === retryTicket.id);
    expect(pendingItem?.syncState).toBe("failed");
    expect(pendingItem?.error).toBe("Indisponible");
  });

  it("masque un ticket orphelin resté en attente sans entrée de file", () => {
    const ticket = createOfflineTicket({ patientName: "Sans file", services: [] }, "entree-disparue");
    expect(
      listVisibleOfflineTicketItems(listOfflineTickets(), []).some(
        (item) => item.ticket.id === ticket.id,
      ),
    ).toBe(false);
  });
});
