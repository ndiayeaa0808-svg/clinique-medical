import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import {
  OFFLINE_RECEPTION_OPERATION_LABELS,
  type OfflineReceptionOperation,
} from "@/lib/offline/operations";

const STORAGE_KEY = "clinique-medicale:offline-reception-queue:v1";
const SYNC_ENDPOINT = "/api/offline/reception";
const SYNC_TIMEOUT_MS = 8000;
const MAX_QUEUE_ENTRIES = 500;

export type OfflineQueueEntry = {
  id: string;
  operation: OfflineReceptionOperation;
  label: string;
  entries: [string, string][];
  createdAt: number;
  attempts: number;
  lastError: string | null;
};

export type OfflineSyncResult = {
  ok: boolean;
  retryable?: boolean;
  error?: string;
  redirectTo?: string;
};

export type OfflineSyncSummary = {
  synced: number;
  failed: number;
  pending: number;
  results: Record<string, OfflineSyncResult>;
};

export const EMPTY_OFFLINE_QUEUE: OfflineQueueEntry[] = [];

let queueEntries: OfflineQueueEntry[] = EMPTY_OFFLINE_QUEUE;
let loaded = false;
let storageListenerAttached = false;
let activeFlush: Promise<OfflineSyncSummary> | null = null;
const listeners = new Set<() => void>();

function canUseBrowserStorage(): boolean {
  return typeof window !== "undefined";
}

function emit() {
  listeners.forEach((listener) => listener());
}

function isQueueEntry(value: unknown): value is OfflineQueueEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Partial<OfflineQueueEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.operation === "string" &&
    entry.operation in OFFLINE_RECEPTION_OPERATION_LABELS &&
    typeof entry.createdAt === "number" &&
    Array.isArray(entry.entries)
  );
}

function readStorage(): OfflineQueueEntry[] {
  if (!canUseBrowserStorage()) {
    return EMPTY_OFFLINE_QUEUE;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return EMPTY_OFFLINE_QUEUE;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_OFFLINE_QUEUE;
    }
    return parsed.filter(isQueueEntry).map((entry) => ({
      ...entry,
      label:
        typeof entry.label === "string"
          ? entry.label
          : OFFLINE_RECEPTION_OPERATION_LABELS[entry.operation],
      attempts: typeof entry.attempts === "number" ? entry.attempts : 0,
      lastError: typeof entry.lastError === "string" ? entry.lastError : null,
    }));
  } catch {
    return EMPTY_OFFLINE_QUEUE;
  }
}

function writeStorage(entries: OfflineQueueEntry[]) {
  if (!canUseBrowserStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Le stockage peut être indisponible (navigation privée saturée).
  }
}

function attachStorageListener() {
  if (!canUseBrowserStorage() || storageListenerAttached) {
    return;
  }
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) {
      return;
    }
    queueEntries = readStorage();
    loaded = true;
    emit();
  });
}

export function loadOfflineQueue(): OfflineQueueEntry[] {
  attachStorageListener();
  if (!loaded) {
    queueEntries = readStorage();
    loaded = true;
  }
  return queueEntries;
}

export function refreshOfflineQueueFromStorage(): OfflineQueueEntry[] {
  if (!canUseBrowserStorage()) {
    return EMPTY_OFFLINE_QUEUE;
  }
  queueEntries = readStorage();
  loaded = true;
  emit();
  return queueEntries;
}

export function getOfflineQueueSnapshot(): OfflineQueueEntry[] {
  return loadOfflineQueue();
}

export function getOfflineQueueServerSnapshot(): OfflineQueueEntry[] {
  return EMPTY_OFFLINE_QUEUE;
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  loadOfflineQueue();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persistEntries(next: OfflineQueueEntry[]) {
  queueEntries = next;
  loaded = true;
  writeStorage(next);
  emit();
}

function newEntryId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formDataToEntries(formData: FormData): [string, string][] {
  const entries: [string, string][] = [];
  formData.forEach((value, key) => {
    if (typeof value === "string") {
      entries.push([key, value]);
    }
  });
  return entries;
}

export function enqueueOfflineReceptionAction(input: {
  operation: OfflineReceptionOperation;
  entries: [string, string][];
  label?: string;
}): OfflineQueueEntry {
  const current = loadOfflineQueue();
  const entry: OfflineQueueEntry = {
    id: newEntryId(),
    operation: input.operation,
    label: input.label ?? OFFLINE_RECEPTION_OPERATION_LABELS[input.operation],
    entries: input.entries,
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
  };
  const next = [...current, entry].slice(-MAX_QUEUE_ENTRIES);
  persistEntries(next);
  return entry;
}

export function removeOfflineQueueEntry(id: string) {
  const current = loadOfflineQueue();
  const next = current.filter((entry) => entry.id !== id);
  if (next.length !== current.length) {
    persistEntries(next);
  }
}

function updateOfflineQueueEntry(id: string, patch: Partial<OfflineQueueEntry>) {
  const current = loadOfflineQueue();
  let changed = false;
  const next = current.map((entry) => {
    if (entry.id !== id) {
      return entry;
    }
    changed = true;
    return { ...entry, ...patch };
  });
  if (changed) {
    persistEntries(next);
  }
}

export function getPendingOfflineQueueCount(): number {
  return loadOfflineQueue().length;
}

export function clearOfflineQueue() {
  if (!canUseBrowserStorage()) {
    return;
  }
  if (queueEntries.length === 0 && !window.localStorage.getItem(STORAGE_KEY)) {
    return;
  }
  persistEntries([]);
}

async function sendEntry(entry: OfflineQueueEntry): Promise<OfflineSyncResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);
  try {
    const response = await fetch(SYNC_ENDPOINT, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operation: entry.operation,
        entries: entry.entries,
        requestId: entry.id,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const retryable =
        response.status === 408 || response.status === 429 || response.status >= 500;
      return {
        ok: false,
        retryable,
        error: retryable
          ? `Serveur momentanément indisponible (${response.status}).`
          : `Enregistrement refusé (${response.status}).`,
      };
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || typeof (data as { ok?: unknown }).ok !== "boolean") {
      return { ok: false, retryable: true, error: "Réponse de synchronisation invalide." };
    }
    return data as OfflineSyncResult;
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    return {
      ok: false,
      retryable: true,
      error: aborted ? "Délai de synchronisation dépassé." : "Connexion indisponible.",
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function performFlush(): Promise<OfflineSyncSummary> {
  const results: Record<string, OfflineSyncResult> = {};
  const summary: OfflineSyncSummary = { synced: 0, failed: 0, pending: 0, results };

  if (!canUseBrowserStorage() || isEffectivelyOffline()) {
    summary.pending = loadOfflineQueue().length;
    return summary;
  }

  const pending = loadOfflineQueue().sort((a, b) => a.createdAt - b.createdAt);

  for (const entry of pending) {
    const result = await sendEntry(entry);
    results[entry.id] = result;

    if (result.ok || result.retryable === false) {
      removeOfflineQueueEntry(entry.id);
      if (result.ok) {
        summary.synced += 1;
      } else {
        summary.failed += 1;
      }
      continue;
    }

    // Une action en échec temporaire ne doit pas bloquer les suivantes :
    // la file est rejouée chronologiquement mais chaque entrée reste isolée.
    updateOfflineQueueEntry(entry.id, {
      attempts: entry.attempts + 1,
      lastError: result.error ?? "Connexion indisponible.",
    });
  }

  summary.pending = loadOfflineQueue().length;
  return summary;
}

export function flushOfflineQueue(): Promise<OfflineSyncSummary> {
  if (!activeFlush) {
    const run = performFlush().finally(() => {
      activeFlush = null;
    });
    activeFlush = run;
  }
  return activeFlush;
}

export async function flushOfflineQueueEntry(id: string): Promise<OfflineSyncResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const summary = await flushOfflineQueue();
    if (summary.results[id]) {
      return summary.results[id];
    }
    const stillQueued = loadOfflineQueue().find((entry) => entry.id === id);
    if (!stillQueued) {
      return { ok: true };
    }
    if (isEffectivelyOffline()) {
      return { ok: false, retryable: true, error: "Connexion indisponible." };
    }
  }
  const entry = loadOfflineQueue().find((candidate) => candidate.id === id);
  return {
    ok: false,
    retryable: true,
    error: entry?.lastError ?? "Synchronisation en attente.",
  };
}

export function getOfflineQueueOperationLabel(entry: OfflineQueueEntry): string {
  return entry.label || OFFLINE_RECEPTION_OPERATION_LABELS[entry.operation];
}
