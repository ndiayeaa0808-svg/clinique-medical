import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { decryptJson, encryptJson, type Envelope } from "@/lib/offline/crypto";
import { notifyOfflinePendingChanged } from "@/lib/offline/events";
import { setSyncError } from "@/lib/offline/journal";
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
import {
  markOfflineTicketFailed,
  markOfflineTicketSynced,
} from "@/lib/offline/tickets";

const LEGACY_STORAGE_KEY = "clinique-medicale:offline-reception-queue:v1";
const SYNC_ENDPOINT = "/api/offline/reception";
const SYNC_TIMEOUT_MS = 8000;
const MAX_QUEUE_ENTRIES = 500;
const BASE_RETRY_BACKOFF_MS = 4000;
const MAX_RETRY_BACKOFF_MS = 5 * 60 * 1000;

export type OfflineQueueEntryStatus = "pending" | "syncing" | "blocked";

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
  blocked?: boolean;
  retryAfterMs?: number;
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
const envelopeCache = new Map<string, Envelope>();
let storageEpoch = 0;

class StaleStorageOperationError extends Error {
  constructor() {
    super("Opération de stockage obsolète.");
  }
}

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
    status:
      entry.status === "blocked" ? "blocked" : entry.status === "syncing" ? "syncing" : "pending",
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
  const guarded = next.catch((error) => {
    if (error instanceof StaleStorageOperationError) {
      return;
    }
    console.error("[offline] Écriture de la file locale impossible", error);
    setSyncError(
      "Stockage local chiffré indisponible : une action en attente n'a pas pu être sauvegardée sur l'appareil.",
    );
  });
  persistWrites.push(guarded);
  if (persistWrites.length > 50) {
    persistWrites.splice(0, persistWrites.length - 20);
  }
  return guarded;
}

async function writeEntryToIdb(
  entry: OfflineQueueEntry,
  epoch = storageEpoch,
  options: { reusePayload?: boolean } = {},
): Promise<void> {
  if (epoch !== storageEpoch) {
    throw new StaleStorageOperationError();
  }
  const scope = encryptionScope(entry);
  let payload = options.reusePayload ? envelopeCache.get(entry.id) : undefined;
  if (!payload) {
    payload = await encryptJson(scope, {
      label: entry.label,
      entries: entry.entries,
    } satisfies StoredQueuePayload);
    if (epoch !== storageEpoch) {
      throw new StaleStorageOperationError();
    }
    envelopeCache.set(entry.id, payload);
  }
  const record: StoredQueueRecord = {
    id: entry.id,
    operation: entry.operation,
    createdAt: entry.createdAt,
    attempts: entry.attempts,
    lastError: entry.lastError,
    status:
      entry.status === "blocked" ? "blocked" : entry.status === "syncing" ? "syncing" : "pending",
    nextAttemptAt: entry.nextAttemptAt ?? null,
    scope,
    payload,
  };
  const saved = await idbPut(OFFLINE_STORES.queue, record);
  if (!saved) {
    throw new Error("Écriture IndexedDB de la file impossible.");
  }
}

async function migrateLegacyStorage(epoch: number): Promise<void> {
  if (!canUseBrowserStorage() || epoch !== storageEpoch) {
    return;
  }
  const legacy = readLegacyStorage();
  if (legacy.length > 0) {
    const existing = await loadIdbRecords(epoch);
    if (epoch !== storageEpoch) {
      return;
    }
    const existingIds = new Set(existing.map((entry) => entry.id));
    const scopeKey = getOfflineScopeKey();
    for (const entry of legacy) {
      if (epoch !== storageEpoch) {
        return;
      }
      if (existingIds.has(entry.id)) {
        continue;
      }
      const scoped = { ...entry, scope: entry.scope ?? scopeKey };
      await writeEntryToIdb(scoped, epoch);
    }
  }
  if (epoch !== storageEpoch) {
    return;
  }
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function loadIdbRecords(epoch?: number): Promise<OfflineQueueEntry[]> {
  const records = await idbGetAll<StoredQueueRecord>(OFFLINE_STORES.queue);
  if (epoch !== undefined && epoch !== storageEpoch) {
    return [];
  }
  const entries: OfflineQueueEntry[] = [];
  const currentScope = getOfflineScopeKey();
  // Chaque enveloppe est déchiffrée indépendamment : un déchiffrement WebCrypto
  // ne bloque pas les suivants, ce qui réduit fortement l'hydratation d'une
  // file volumineuse.
  const decrypted = await Promise.all(
    records.map(async (record) => {
      // Une entrée créée avant l'initialisation du périmètre a été chiffrée avec
      // la clé "default" : il faut la relire avec cette même clé (et non avec le
      // périmètre courant, ce qui la rendrait illisible puis la supprimerait).
      const scope = record.scope ?? "default";
      const payload = await decryptJson<StoredQueuePayload>(scope, record.payload);
      return { record, payload };
    }),
  );
  if (epoch !== undefined && epoch !== storageEpoch) {
    return [];
  }
  const unreadableIds: string[] = [];
  for (const { record, payload } of decrypted) {
    if (!payload || !Array.isArray(payload.entries)) {
      // Charge illisible (clé absente après purge) : on retire l'enregistrement.
      unreadableIds.push(record.id);
      continue;
    }
    if (record.payload) {
      envelopeCache.set(record.id, record.payload);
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
        status: record.status === "blocked" ? "blocked" : "pending",
        nextAttemptAt: record.nextAttemptAt,
        scope:
          record.scope === null || record.scope === "default"
            ? (currentScope ?? record.scope)
            : record.scope,
      }),
    );
  }
  if (unreadableIds.length > 0) {
    await Promise.all(
      unreadableIds.map(async (id) => {
        envelopeCache.delete(id);
        markOfflineTicketFailed(id, "Données locales illisibles : synchronisation impossible.");
        await idbDelete(OFFLINE_STORES.queue, id);
      }),
    );
  }
  return sortEntries(entries);
}

function extractServerTicketId(redirectTo: string | undefined): string | null {
  if (!redirectTo) {
    return null;
  }
  try {
    const url = new URL(redirectTo, "http://localhost");
    const queryTicket = url.searchParams.get("ticket");
    if (queryTicket && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(queryTicket)) {
      return queryTicket;
    }
    const match = url.pathname.match(
      /\/reception\/file-attente\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,
    );
    return match ? match[1] : null;
  } catch {
    return null;
  }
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
  const epoch = storageEpoch;
  hydration = (async () => {
    attachStorageListener();
    const stored = await loadIdbRecords(epoch);
    if (epoch !== storageEpoch) {
      return;
    }
    const storedIds = new Set(stored.map((entry) => entry.id));
    const inMemory = queueEntries.filter((entry) => !storedIds.has(entry.id));
    queueEntries = sortEntries([...stored, ...inMemory]);
    loaded = true;
    await migrateLegacyStorage(epoch);
    if (epoch !== storageEpoch) {
      return;
    }
    // Les entrées restées "syncing" après une coupure sont rejouables.
    // Les entrées "blocked" (conflit de version) restent en attente explicite.
    await Promise.all(
      queueEntries
        .filter((entry) => entry.status === "syncing")
        .map((entry) =>
          queuePersist(async () => {
            if (epoch !== storageEpoch) {
              return;
            }
            await writeEntryToIdb({ ...entry, status: "pending" }, epoch, {
              reusePayload: true,
            });
          }),
        ),
    );
    if (epoch !== storageEpoch) {
      return;
    }
    emit();
  })().catch(() => {
    if (epoch === storageEpoch) {
      loaded = true;
    }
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

function persistEntry(entry: OfflineQueueEntry, options: { reusePayload?: boolean } = {}) {
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  const epoch = storageEpoch;
  void queuePersist(async () => {
    if (epoch !== storageEpoch) {
      return;
    }
    await hydrateOfflineQueue();
    if (epoch !== storageEpoch) {
      return;
    }
    await writeEntryToIdb(entry, epoch, options);
  });
}

function persistRemoval(id: string) {
  envelopeCache.delete(id);
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  const epoch = storageEpoch;
  void queuePersist(async () => {
    if (epoch !== storageEpoch) {
      return;
    }
    await hydrateOfflineQueue();
    if (epoch !== storageEpoch) {
      return;
    }
    const removed = await idbDelete(OFFLINE_STORES.queue, id);
    envelopeCache.delete(id);
    if (epoch !== storageEpoch) {
      return;
    }
    if (!removed) {
      throw new Error("Suppression IndexedDB de l'action impossible.");
    }
  });
}

function persistAll() {
  envelopeCache.clear();
  if (!idbMode()) {
    writeLegacyStorage(queueEntries);
    return;
  }
  const epoch = storageEpoch;
  void queuePersist(async () => {
    if (epoch !== storageEpoch) {
      return;
    }
    const cleared = await idbClear(OFFLINE_STORES.queue);
    if (epoch !== storageEpoch) {
      return;
    }
    if (!cleared) {
      throw new Error("Nettoyage IndexedDB de la file impossible.");
    }
    for (const entry of queueEntries) {
      if (epoch !== storageEpoch) {
        return;
      }
      await writeEntryToIdb(entry, epoch);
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
  notifyOfflinePendingChanged();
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

function updateOfflineQueueEntry(
  id: string,
  patch: Partial<OfflineQueueEntry>,
  options: { persist?: boolean; reusePayload?: boolean } = {},
) {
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
    if (options.persist !== false) {
      persistEntry(updated, { reusePayload: options.reusePayload === true });
    }
  }
}

export function getPendingOfflineQueueCount(): number {
  return loadOfflineQueue().length;
}

/**
 * Retire les actions bloquées (conflit de version) après une décision explicite
 * de l'utilisateur : conserver sa version (nouvelle soumission) ou utiliser
 * la version serveur.
 */
export function discardBlockedOfflineEntries(filter?: {
  operations?: OfflineOperation[];
  recordId?: string;
}): number {
  const current = loadOfflineQueue();
  const blocked = current.filter((entry) => {
    if (entry.status !== "blocked") {
      return false;
    }
    if (filter?.operations && !filter.operations.includes(entry.operation)) {
      return false;
    }
    if (filter?.recordId && !entryReferencesRecord(entry, filter.recordId)) {
      return false;
    }
    return true;
  });
  if (blocked.length === 0) {
    return 0;
  }
  const blockedIds = new Set(blocked.map((entry) => entry.id));
  const next = current.filter((entry) => !blockedIds.has(entry.id));
  persistEntries(next);
  for (const id of blockedIds) {
    persistRemoval(id);
  }
  return blocked.length;
}

export function getOfflineQueueErrors(): OfflineQueueEntry[] {
  return loadOfflineQueue().filter((entry) => Boolean(entry.lastError));
}

export function getBlockedOfflineQueueEntries(): OfflineQueueEntry[] {
  return loadOfflineQueue().filter((entry) => entry.status === "blocked");
}

function entryReferencesRecord(entry: OfflineQueueEntry, recordId: string): boolean {
  for (const [key, value] of entry.entries) {
    if (
      (key === "consultationId" || key === "prescriptionId" || key === "id") &&
      value === recordId
    ) {
      return true;
    }
    if (key === "payload") {
      try {
        const parsed = JSON.parse(value) as {
          prescriptionId?: unknown;
          consultationId?: unknown;
        };
        if (parsed.prescriptionId === recordId || parsed.consultationId === recordId) {
          return true;
        }
      } catch {
        // payload non JSON : ignorer
      }
    }
  }
  return false;
}

export function clearOfflineQueue() {
  if (!canUseBrowserStorage()) {
    return;
  }
  storageEpoch += 1;
  hydration = null;
  envelopeCache.clear();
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

function parseRetryAfterMs(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10) * 1000;
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isFinite(timestamp)) {
    return Math.max(0, timestamp - Date.now());
  }
  return undefined;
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
      // 401 = session expirée : l'action doit rester en attente et sera
      // rejouée après reconnexion, contrairement à un refus métier (400/403).
      const retryable =
        response.status === 401 ||
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;
      let serverError: string | null = null;
      try {
        const body = (await response.json()) as { error?: unknown } | null;
        if (body && typeof body.error === "string") {
          serverError = body.error;
        }
      } catch {
        serverError = null;
      }
      return {
        ok: false,
        retryable,
        retryAfterMs:
          response.status === 429 || response.status === 503
            ? parseRetryAfterMs(response.headers?.get?.("retry-after") ?? null)
            : undefined,
        error:
          serverError ??
          (retryable
            ? `Serveur momentanément indisponible (${response.status}).`
            : `Enregistrement refusé (${response.status}).`),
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
  const epoch = storageEpoch;

  if (!canUseBrowserStorage() || isEffectivelyOffline()) {
    summary.pending = loadOfflineQueue().length;
    return summary;
  }

  if (idbMode()) {
    await hydrateOfflineQueue();
    if (epoch !== storageEpoch) {
      summary.pending = loadOfflineQueue().length;
      return summary;
    }
    await Promise.all(persistWrites);
    if (epoch !== storageEpoch) {
      summary.pending = loadOfflineQueue().length;
      return summary;
    }
  }

  const now = Date.now();
  const pending = loadOfflineQueue().sort((a, b) => a.createdAt - b.createdAt);

  for (const entry of pending) {
    if (epoch !== storageEpoch) {
      summary.pending = loadOfflineQueue().length;
      return summary;
    }
    if (!isEntryEligibleForScope(entry)) {
      continue;
    }
    if (entry.status === "blocked") {
      // Conflit de version / action bloquée : jamais rejouée automatiquement,
      // conservée jusqu'à une décision explicite de l'utilisateur.
      continue;
    }
    if (!force && entry.nextAttemptAt && entry.nextAttemptAt > now) {
      continue;
    }

    updateOfflineQueueEntry(entry.id, { status: "syncing" }, { persist: false });
    const result = await sendEntry(entry);
    if (epoch !== storageEpoch) {
      summary.pending = loadOfflineQueue().length;
      return summary;
    }
    results[entry.id] = result;

    if (result.ok) {
      // La confirmation serveur est enregistrée avant le retrait de la file :
      // le ticket local passe en « synchronisé » puis laisse place au ticket serveur.
      markOfflineTicketSynced(entry.id, extractServerTicketId(result.redirectTo));
      removeOfflineQueueEntry(entry.id);
      summary.synced += 1;
      continue;
    }

    if (result.retryable === false && result.blocked) {
      const attempts = entry.attempts + 1;
      const blockedError = result.error ?? "Conflit de version : résolution requise.";
      updateOfflineQueueEntry(
        entry.id,
        {
          status: "blocked",
          attempts,
          lastError: blockedError,
          nextAttemptAt: null,
        },
        { reusePayload: true },
      );
      markOfflineTicketFailed(entry.id, blockedError);
      summary.failed += 1;
      if (result.error) {
        summary.errors.push(`${entry.label} : ${result.error}`);
      }
      continue;
    }

    if (result.retryable === false) {
      markOfflineTicketFailed(entry.id, result.error ?? "Enregistrement refusé par le serveur.");
      removeOfflineQueueEntry(entry.id);
      summary.failed += 1;
      if (result.error) {
        summary.errors.push(`${entry.label} : ${result.error}`);
      }
      continue;
    }

    // Une action en échec temporaire ne doit pas bloquer les suivantes :
    // la file est rejouée chronologiquement mais chaque entrée reste isolée.
    const attempts = entry.attempts + 1;
    const backoff = computeBackoffMs(attempts);
    const retryAfter = result.retryAfterMs && result.retryAfterMs > 0 ? result.retryAfterMs : 0;
    updateOfflineQueueEntry(
      entry.id,
      {
        status: "pending",
        attempts,
        lastError: result.error ?? "Connexion indisponible.",
        nextAttemptAt: Date.now() + Math.max(backoff, retryAfter),
      },
      { reusePayload: true },
    );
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
  if (entry?.status === "blocked") {
    return {
      ok: false,
      retryable: false,
      blocked: true,
      error: entry.lastError ?? "Conflit de version : résolution requise.",
    };
  }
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
  storageEpoch += 1;
  hydration = null;
  envelopeCache.clear();
  queueEntries = [];
  loaded = true;
  emit();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  if (!idbMode()) {
    return;
  }
  if (typeof indexedDB !== "undefined") {
    await idbClear(OFFLINE_STORES.queue);
  }
}
