import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { decryptJson, encryptJson, type Envelope } from "@/lib/offline/crypto";
import {
  idbClear,
  idbDelete,
  idbGetAll,
  idbPut,
  isIndexedDbAvailable,
  OFFLINE_STORES,
} from "@/lib/offline/idb";
import {
  OFFLINE_OPERATION_LABELS,
  type OfflineOperation,
} from "@/lib/offline/operations";
import { getOfflineScopeKey } from "@/lib/offline/scope";

const LEGACY_STORAGE_KEY = "clinique-medicale:offline-reception-queue:v1";
const SYNC_ENDPOINT = "/api/offline/reception";
const SYNC_TIMEOUT_MS = 8000;
const MAX_QUEUE_ENTRIES = 500;
const BASE_RETRY_BACKOFF_MS = 4000;
const MAX_RETRY_BACKOFF_MS = 5 * 60 * 1000;

export type OfflineQueueEntryStatus = "pending" | "syncing";

export type OfflineQueueEntry = {
  id: string;
  operation: OfflineOperation;
  label: string;
  entries: [string, string][];
  createdAt: number;
  attempts: number;
  lastError: string | null;
  status?: OfflineQueueEntryStatus;
  nextAttemptAt?: number | null;
  scope?: string | null;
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
  errors: string[];
  results: Record<string, OfflineSyncResult>;
};

export const EMPTY_OFFLINE_QUEUE: OfflineQueueEntry[] = [];

type StoredQueueRecord = {
  id: string;
  operation: string;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  status: OfflineQueueEntryStatus;
  nextAttemptAt: number | null;
  scope: string | null;
  payload: Envelope | null;
};

type StoredQueuePayload = {
  label: string;
  entries: [string, string][];
};

let queueEntries: OfflineQueueEntry[] = EMPTY_OFFLINE_QUEUE;
let loaded = false;
let storageListenerAttached = false;
let activeFlush: Promise<OfflineSyncSummary> | null = null;
const listeners = new Set<() => void>();

let hydration: Promise<void> | null = null;
const persistWrites: Promise<unknown>[] = [];

function idbMode(): boolean {
  return isIndexedDbAvailable();
}

function canUseBrowserStorage(): boolean {
  return typeof window !== "undefined";
}

function emit() {
  listeners.forEach((listener) => listener());
}

function sortEntries(entries: OfflineQueueEntry[]): OfflineQueueEntry[] {
  return [...entries].sort((a, b) => a.createdAt - b.createdAt);
}

function isQueueEntry(value: unknown): value is OfflineQueueEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Partial<OfflineQueueEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.operation === "string" &&
    entry.operation in OFFLINE_OPERATION_LABELS &&
    typeof entry.createdAt === "number" &&
    Array.isArray(entry.entries)
  );
}

function normalizeEntry(entry: OfflineQueueEntry): OfflineQueueEntry {
  return {
    ...entry,
    label:
      typeof entry.label === "string" ? entry.label : OFFLINE_OPERATION_LABELS[entry.operation],
    attempts: typeof entry.attempts === "number" ? entry.attempts : 0,
    lastError: typeof entry.lastError === "string" ? entry.lastError : null,
    status: entry.status === "syncing" ? "syncing" : "pending",
    nextAttemptAt: typeof entry.nextAttemptAt === "number" ? entry.nextAttemptAt : null,
    scope: typeof entry.scope === "string" ? entry.scope : null,
  };
}

function readLegacyStorage(): OfflineQueueEntry[] {
  if (!canUseBrowserStorage()) {
    return EMPTY_OFFLINE_QUEUE;
  }
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return EMPTY_OFFLINE_QUEUE;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_OFFLINE_QUEUE;
    }
    return parsed.filter(isQueueEntry).map(normalizeEntry);
  } catch {
    return EMPTY_OFFLINE_QUEUE;
  }
}

function writeLegacyStorage(entries: OfflineQueueEntry[]) {
  if (!canUseBrowserStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Le stockage peut être indisponible (navigation privée saturée).
  }
}

function encryptionScope(entry: OfflineQueueEntry): string {
  return entry.scope || getOfflineScopeKey() || "default";
}

function queuePersist(task: () => Promise<void>): Promise<void> {
  const previous: Promise<unknown> | undefined = persistWrites[persistWrites.length - 1];
  const next = previous ? previous.then(task, task) : task();
  persistWrites.push(next.catch(() => undefined));
  if (persistWrites.length > 50) {
    persistWrites.splice(0, persistWrites.length - 20);
  }
  return next.catch(() => undefined);
}

async function writeEntryToIdb(entry: OfflineQueueEntry): Promise<void> {
  const scope = encryptionScope(entry);
  const payload = await encryptJson(scope, {
    label: entry.label,
    entries: entry.entries,
  } satisfies StoredQueuePayload);
  const record: StoredQueueRecord = {
    id: entry.id,
    operation: entry.operation,
    createdAt: entry.createdAt,
    attempts: entry.attempts,
    lastError: entry.lastError,
    status: entry.status === "syncing" ? "syncing" : "pending",
    nextAttemptAt: entry.nextAttemptAt ?? null,
    scope: entry.scope ?? null,
    payload,
  };
  await idbPut(OFFLINE_STORES.queue, record);
}

async function migrateLegacyStorage(): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  const legacy = readLegacyStorage();
  if (legacy.length > 0) {
    const existing = await loadIdbRecords();
    const existingIds = new Set(existing.map((entry) => entry.id));
    const scopeKey = getOfflineScopeKey();
    for (const entry of legacy) {
      if (existingIds.has(entry.id)) {
        continue;
      }
      const scoped = { ...entry, scope: entry.scope ?? scopeKey };
      await writeEntryToIdb(scoped);
    }
  }
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function loadIdbRecords(): Promise<OfflineQueueEntry[]> {
  const records = await idbGetAll<StoredQueueRecord>(OFFLINE_STORES.queue);
  const entries: OfflineQueueEntry[] = [];
  for (const record of records) {
    const scope = record.scope || getOfflineScopeKey() || "default";
    const payload = await decryptJson<StoredQueuePayload>(scope, record.payload);
    if (!payload || !Array.isArray(payload.entries)) {
      // Charge illisible (clé absente après purge) : on retire l'enregistrement.
      await idbDelete(OFFLINE_STORES.queue, record.id);
      continue;
    }
    entries.push(
      normalizeEntry({
        id: record.id,
        operation: record.operation as OfflineOperation,
        label: payload.label,
        entries: payload.entries,
        createdAt: record.createdAt,
        attempts: record.attempts,
        lastError: record.lastError,
        status: record.status === "syncing" ? "pending" : "pending",
        nextAttemptAt: record.nextAttemptAt,
        scope: record.scope,
      }),
    );
  }
  return sortEntries(entries);
}

/**
 * Charge la file persistée (IndexedDB chiffré en navigateur, repli
 * localStorage pour les environnements sans IndexedDB comme les tests).
 */
export function hydrateOfflineQueue(): Promise<void> {
  if (hydration) {
    return hydration;
  }
  if (!idbMode()) {
    loadOfflineQueue();
    hydration = Promise.resolve();
    return hydration;
  }
  hydration = (async () => {
    attachStorageListener();
    const stored = await loadIdbRecords();
    const storedIds = new Set(stored.map((entry) => entry.id));
    const inMemory = queueEntries.filter((entry) => !storedIds.has(entry.id));
    queueEntries = sortEntries([...stored, ...inMemory]);
    loaded = true;
    await migrateLegacyStorage();
    // Les entrées restées "syncing" après une coupure sont rejouables.
    await Promise.all(
      queueEntries
        .filter((entry) => entry.status === "syncing")
        .map((entry) => queuePersist(() => writeEntryToIdb({ ...entry, status: "pending" }))),
    );
    emit();
  })().catch(() => {
    loaded = true;
  });
  return hydration;
}

function attachStorageListener() {
  if (!canUseBrowserStorage() || storageListenerAttached) {
    return;
  }
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== LEGACY_STORAGE_KEY || idbMode()) {
      return;
    }
    queueEntries = readLegacyStorage();
    loaded = true;
    emit();
  });
}

export function loadOfflineQueue(): OfflineQueueEntry[] {
  if (idbMode()) {
    if (!hydration) {
      void hydrateOfflineQueue();
    }
    return queueEntries;
  }
  attachStorageListener();
  if (!loaded) {
    queueEntries = readLegacyStorage();
    loaded = true;
  }
  return queueEntries;
}

export function refreshOfflineQueueFromStorage(): OfflineQueueEntry[] {
  if (!canUseBrowserStorage()) {
    return EMPTY_OFFLINE_QUEUE;
  }
  if (idbMode()) {
    void loadIdbRecords()
      .then((stored) => {
        const storedIds = new Set(stored.map((entry) => entry.id));
        const localOnly = queueEntries.filter(
          (entry) => !storedIds.has(entry.id) && entry.status === "pending",
        );
        queueEntries = sortEntries([...stored, ...localOnly]);
        loaded = true;
        emit();
      })
      .catch(() => undefined);
    return queueEntries;
  }
  queueEntries = readLegacyStorage();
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

function persistEntry(entry: OfflineQueueEntry) {
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  void queuePersist(async () => {
    await hydrateOfflineQueue();
    await writeEntryToIdb(entry);
  });
}

function persistRemoval(id: string) {
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  void queuePersist(async () => {
    await hydrateOfflineQueue();
    await idbDelete(OFFLINE_STORES.queue, id);
  });
}

function persistAll() {
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  void queuePersist(async () => {
    await hydrateOfflineQueue();
    await idbClear(OFFLINE_STORES.queue);
    for (const entry of queueEntries) {
      await writeEntryToIdb(entry);
    }
  });
}

function persistEntries(next: OfflineQueueEntry[]) {
  queueEntries = next;
  loaded = true;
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
  operation: OfflineOperation;
  entries: [string, string][];
  label?: string;
}): OfflineQueueEntry {
  const current = loadOfflineQueue();
  const entry: OfflineQueueEntry = {
    id: newEntryId(),
    operation: input.operation,
    label: input.label ?? OFFLINE_OPERATION_LABELS[input.operation],
    entries: input.entries,
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
    status: "pending",
    nextAttemptAt: null,
    scope: getOfflineScopeKey(),
  };
  const next = sortEntries([...current, entry]).slice(-MAX_QUEUE_ENTRIES);
  queueEntries = next;
  loaded = true;
  emit();
  persistEntry(entry);
  return entry;
}

export const enqueueOfflineAction = enqueueOfflineReceptionAction;

export function removeOfflineQueueEntry(id: string) {
  const current = loadOfflineQueue();
  const next = current.filter((entry) => entry.id !== id);
  if (next.length !== current.length) {
    persistEntries(next);
    persistRemoval(id);
  }
}

function updateOfflineQueueEntry(id: string, patch: Partial<OfflineQueueEntry>) {
  const current = loadOfflineQueue();
  let changed = false;
  let updated: OfflineQueueEntry | null = null;
  const next = current.map((entry) => {
    if (entry.id !== id) {
      return entry;
    }
    changed = true;
    updated = { ...entry, ...patch };
    return updated;
  });
  if (changed && updated) {
    persistEntries(next);
    persistEntry(updated);
  }
}

export function getPendingOfflineQueueCount(): number {
  return loadOfflineQueue().length;
}

export function getOfflineQueueErrors(): OfflineQueueEntry[] {
  return loadOfflineQueue().filter((entry) => Boolean(entry.lastError));
}

export function clearOfflineQueue() {
  if (!canUseBrowserStorage()) {
    return;
  }
  queueEntries = [];
  loaded = true;
  emit();
  if (!idbMode()) {
    if (!window.localStorage.getItem(LEGACY_STORAGE_KEY)) {
      return;
    }
    persistAll();
    return;
  }
  persistAll();
}

function computeBackoffMs(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * 2 ** exponent);
}

function isEntryEligibleForScope(entry: OfflineQueueEntry): boolean {
  const currentScope = getOfflineScopeKey();
  if (!currentScope || !entry.scope) {
    return true;
  }
  return entry.scope === currentScope;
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
        clientCreatedAt: entry.createdAt,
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

async function performFlush(force: boolean): Promise<OfflineSyncSummary> {
  const results: Record<string, OfflineSyncResult> = {};
  const summary: OfflineSyncSummary = {
    synced: 0,
    failed: 0,
    pending: 0,
    errors: [],
    results,
  };

  if (!canUseBrowserStorage() || isEffectivelyOffline()) {
    summary.pending = loadOfflineQueue().length;
    return summary;
  }

  if (idbMode()) {
    await hydrateOfflineQueue();
    await Promise.all(persistWrites);
  }

  const now = Date.now();
  const pending = loadOfflineQueue().sort((a, b) => a.createdAt - b.createdAt);

  for (const entry of pending) {
    if (!isEntryEligibleForScope(entry)) {
      continue;
    }
    if (!force && entry.nextAttemptAt && entry.nextAttemptAt > now) {
      continue;
    }

    updateOfflineQueueEntry(entry.id, { status: "syncing" });
    const result = await sendEntry(entry);
    results[entry.id] = result;

    if (result.ok || result.retryable === false) {
      removeOfflineQueueEntry(entry.id);
      if (result.ok) {
        summary.synced += 1;
      } else {
        summary.failed += 1;
        if (result.error) {
          summary.errors.push(`${entry.label} : ${result.error}`);
        }
      }
      continue;
    }

    // Une action en échec temporaire ne doit pas bloquer les suivantes :
    // la file est rejouée chronologiquement mais chaque entrée reste isolée.
    const attempts = entry.attempts + 1;
    updateOfflineQueueEntry(entry.id, {
      status: "pending",
      attempts,
      lastError: result.error ?? "Connexion indisponible.",
      nextAttemptAt: Date.now() + computeBackoffMs(attempts),
    });
    if (result.error) {
      summary.errors.push(`${entry.label} : ${result.error}`);
    }
  }

  summary.pending = loadOfflineQueue().length;
  return summary;
}

export function flushOfflineQueue(options: { force?: boolean } = {}): Promise<OfflineSyncSummary> {
  if (!activeFlush) {
    const run = performFlush(options.force === true).finally(() => {
      activeFlush = null;
    });
    activeFlush = run;
  }
  return activeFlush;
}

export async function flushOfflineQueueEntry(id: string): Promise<OfflineSyncResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const summary = await flushOfflineQueue({ force: true });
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
  return entry.label || OFFLINE_OPERATION_LABELS[entry.operation];
}

export async function wipeOfflineQueueStorage(): Promise<void> {
  queueEntries = [];
  loaded = true;
  emit();
  if (!idbMode()) {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    return;
  }
  await queuePersist(async () => {
    await idbClear(OFFLINE_STORES.queue);
  });
}
