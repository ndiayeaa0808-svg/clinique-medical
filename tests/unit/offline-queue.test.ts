import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  discardBlockedOfflineEntries,
  enqueueOfflineReceptionAction,
  flushOfflineQueue,
  flushOfflineQueueEntry,
  getBlockedOfflineQueueEntries,
  getPendingOfflineQueueCount,
  loadOfflineQueue,
  refreshOfflineQueueFromStorage,
} from "@/lib/offline/queue";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
}

type MockFetchResponse = {
  ok: boolean;
  status: number;
  headers?: { get: (name: string) => string | null };
  json: () => Promise<unknown>;
};
type MockFetch = (
  input: string,
  init?: { body?: string },
) => Promise<MockFetchResponse>;

function mockFetchResponse(status: number, body: unknown) {
  const fetchMock = vi.fn<MockFetch>(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("file hors connexion de la réception", () => {
  beforeEach(() => {
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(true);
  });

  it("persiste une action localement avant toute tentative réseau", () => {
    setOnline(false);

    const entry = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [
        ["patientId", "patient-1"],
        ["visitType", "walk_in"],
      ],
      label: "Ticket d'accueil",
    });

    const raw = window.localStorage.getItem("clinique-medicale:offline-reception-queue:v1");
    expect(raw).toBeTruthy();
    refreshOfflineQueueFromStorage();
    expect(getPendingOfflineQueueCount()).toBe(1);
    expect(raw).toContain(entry.id);
    expect(raw).toContain("patient-1");
  });

  it("synchronise puis vide la file lorsque le serveur répond", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "guichet_check_in",
      entries: [["firstName", "Awa"]],
    });
    setOnline(true);
    const fetchMock = mockFetchResponse(200, { ok: true });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result).toEqual({ ok: true });
    expect(getPendingOfflineQueueCount()).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0];
    expect(call).toBeDefined();
    const payload = JSON.parse(String(call?.[1]?.body));
    expect(payload.operation).toBe("guichet_check_in");
    expect(payload.requestId).toBe(entry.id);
    expect(payload.entries).toEqual([["firstName", "Awa"]]);
  });

  it("conserve l'action et la rejoue si le réseau est indisponible", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [["patientId", "patient-2"]],
    });
    setOnline(true);
    const fetchMock = vi.fn<MockFetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await flushOfflineQueue();
    expect(first.pending).toBe(1);
    expect(first.synced).toBe(0);
    expect(getPendingOfflineQueueCount()).toBe(1);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toContain(entry.id);

    fetchMock.mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }));
    const second = await flushOfflineQueueEntry(entry.id);
    expect(second).toEqual({ ok: true });
    expect(getPendingOfflineQueueCount()).toBe(0);
    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(secondPayload.requestId).toBe(entry.id);
  });

  it("retire une action refusée définitivement par le serveur", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "record_payment",
      entries: [["amountXof", "-10"]],
    });
    setOnline(true);
    mockFetchResponse(200, {
      ok: false,
      retryable: false,
      error: "Montant invalide.",
      redirectTo: "/reception/factures/1?erreur=Montant+invalide.",
    });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result.ok).toBe(false);
    expect(result.error).toBe("Montant invalide.");
    expect(getPendingOfflineQueueCount()).toBe(0);
  });

  it("conserve l'action si la session est expirée (HTTP 401)", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-4"]],
    });
    setOnline(true);
    mockFetchResponse(401, {
      ok: false,
      retryable: true,
      error: "Session expirée. Reconnectez-vous pour synchroniser les actions en attente.",
    });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result.ok).toBe(false);
    expect(result.retryable).toBe(true);
    expect(result.error).toContain("Session expirée");
    expect(getPendingOfflineQueueCount()).toBe(1);
  });

  it("retire une action refusée en HTTP 403", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-5"]],
    });
    setOnline(true);
    mockFetchResponse(403, { ok: false, retryable: false, error: "Accès refusé." });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result.ok).toBe(false);
    expect(result.retryable).toBe(false);
    expect(getPendingOfflineQueueCount()).toBe(0);
  });

  it("garde l'action si le serveur renvoie une erreur temporaire", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-3"]],
    });
    setOnline(true);
    mockFetchResponse(503, { error: "Indisponible" });

    const result = await flushOfflineQueueEntry(entry.id);

    expect(result.ok).toBe(false);
    expect(result.retryable).toBe(true);
    expect(getPendingOfflineQueueCount()).toBe(1);
  });

  it("n'empêche pas les actions suivantes si une action échoue temporairement", async () => {
    setOnline(false);
    const older = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [["patientId", "patient-old"]],
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-new"]],
    });
    setOnline(true);

    const fetchMock = vi.fn<MockFetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as { requestId: string };
      if (payload.requestId === older.id) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ ok: false, retryable: true, error: "Indisponible" }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const summary = await flushOfflineQueue();

    expect(summary.synced).toBe(1);
    expect(summary.failed).toBe(0);
    expect(summary.pending).toBe(1);
    expect(summary.results[older.id]?.retryable).toBe(true);
    expect(summary.results[newer.id]?.ok).toBe(true);
    refreshOfflineQueueFromStorage();
    expect(getPendingOfflineQueueCount()).toBe(1);
  });

  it("synchronise une nouvelle action même si une ancienne action reste en échec", async () => {
    setOnline(false);
    const older = enqueueOfflineReceptionAction({
      operation: "issue_queue_ticket",
      entries: [["patientId", "patient-old"]],
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    setOnline(true);

    const fetchMock = vi.fn<MockFetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as { requestId: string };
      if (payload.requestId === older.id) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ ok: false, retryable: true, error: "Indisponible" }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    setOnline(false);
    const newer = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-new"]],
    });
    setOnline(true);
    const result = await flushOfflineQueueEntry(newer.id);

    expect(result).toEqual({ ok: true });
    expect(getPendingOfflineQueueCount()).toBe(1);
    refreshOfflineQueueFromStorage();
    expect(getPendingOfflineQueueCount()).toBe(1);
  });

  it("met une action en conflit de version en statut bloqué sans la supprimer ni la rejouer", async () => {
    setOnline(false);
    const blocked = enqueueOfflineReceptionAction({
      operation: "save_consultation",
      entries: [
        ["consultationId", "c1"],
        ["expectedVersion", "2"],
      ],
    });
    const other = enqueueOfflineReceptionAction({
      operation: "save_consultation",
      entries: [
        ["consultationId", "c2"],
        ["expectedVersion", "1"],
      ],
    });
    setOnline(true);
    const fetchMock = mockFetchResponse(200, {
      ok: false,
      retryable: false,
      blocked: true,
      error: "Conflit de version : une modification plus récente existe.",
      redirectTo:
        "/medecin/consultations/c1?conflit=1&entite=consultation&id=c1&versionAttendue=2&versionServeur=3&action=save_consultation",
    });

    const first = await flushOfflineQueueEntry(blocked.id);
    expect(first.ok).toBe(false);
    expect(first.blocked).toBe(true);
    expect(first.retryable).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getPendingOfflineQueueCount()).toBe(2);
    expect(getBlockedOfflineQueueEntries().map((entry) => entry.id).sort()).toEqual(
      [blocked.id, other.id].sort(),
    );

    refreshOfflineQueueFromStorage();
    expect(getBlockedOfflineQueueEntries()).toHaveLength(2);
    expect(getBlockedOfflineQueueEntries().every((entry) => entry.status === "blocked")).toBe(true);

    // Un balayage ultérieur ne rejoue jamais les actions bloquées.
    await flushOfflineQueue({ force: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // La résolution ne retire que le conflit de la fiche concernée.
    expect(
      discardBlockedOfflineEntries({
        operations: ["save_consultation"],
        recordId: "c1",
      }),
    ).toBe(1);
    expect(loadOfflineQueue().map((entry) => entry.id)).toEqual([other.id]);
  });

  it("respecte Retry-After lors d'une réponse HTTP 429", async () => {
    setOnline(false);
    const entry = enqueueOfflineReceptionAction({
      operation: "quick_pay",
      entries: [["patientId", "patient-retry"]],
    });
    setOnline(true);
    const fetchMock = vi.fn<MockFetch>(async () => ({
      ok: false,
      status: 429,
      headers: { get: (name: string) => (name.toLowerCase() === "retry-after" ? "120" : null) },
      json: async () => ({ error: "Trop de requêtes" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const before = Date.now();
    const result = await flushOfflineQueueEntry(entry.id);
    expect(result.ok).toBe(false);
    expect(result.retryable).toBe(true);
    const stored = loadOfflineQueue().find((candidate) => candidate.id === entry.id);
    expect(stored?.nextAttemptAt).toBeGreaterThanOrEqual(before + 119_000);
    expect(getPendingOfflineQueueCount()).toBe(1);

    await flushOfflineQueue();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
