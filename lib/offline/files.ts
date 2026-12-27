import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { decryptBytes, decryptJson, encryptBytes, encryptJson, type Envelope } from "@/lib/offline/crypto";
import {
  idbClear,
  idbDelete,
  idbGetAll,
  idbPut,
  isIndexedDbAvailable,
  OFFLINE_STORES,
} from "@/lib/offline/idb";
import { setSyncError } from "@/lib/offline/journal";
import { getOfflineScopeKey } from "@/lib/offline/scope";

const SYNC_TIMEOUT_MS = 30000;
const BASE_RETRY_BACKOFF_MS = 5000;
const MAX_RETRY_BACKOFF_MS = 10 * 60 * 1000;
const MAX_UPLOADS = 50;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type OfflineUploadStatus = "pending" | "syncing";

export type OfflineFileUpload = {
  id: string;
  label: string;
  endpoint: string;
  fields: [string, string][];
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  status: OfflineUploadStatus;
  nextAttemptAt: number | null;
  scope: string | null;
};

/**
 * Format chiffré actuel : les métadonnées (patient, libellé, champs) sont dans
 * `payload` et le contenu du fichier dans `fileCipher`. Les champs historiques
 * en clair restent lus pour migrer les enregistrements existants.
 */
type StoredUploadRecord = {
  id: string;
  createdAt: number;
  scope: string | null;
  payload?: Envelope;
  fileIv?: number[];
  fileCipher?: ArrayBuffer;
  fileRaw?: ArrayBuffer;
  label?: string;
  endpoint?: string;
  fields?: [string, string][];
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  attempts?: number;
  lastError?: string | null;
  status?: OfflineUploadStatus;
  nextAttemptAt?: number | null;
};

type UploadPayload = {
  entry: OfflineFileUpload;
  file: Blob;
};

let uploads: OfflineFileUpload[] = [];
const payloads = new Map<string, Blob>();
const listeners = new Set<() => void>();
let hydration: Promise<void> | null = null;
let hydrated = false;
let activeFlush: Promise<OfflineUploadSyncSummary> | null = null;
let storageEpoch = 0;

class StaleStorageOperationError extends Error {
  constructor() {
    super("Opération de stockage obsolète.");
  }
}

export const EMPTY_OFFLINE_UPLOADS: OfflineFileUpload[] = [];

export type OfflineUploadSyncSummary = {
  uploaded: number;
  failed: number;
  pending: number;
  errors: string[];
};

function idbMode(): boolean {
  return isIndexedDbAvailable();
}

function emit() {
  listeners.forEach((listener) => listener());
}

function canUseWindow(): boolean {
  return typeof window !== "undefined";
}

function normalizeUpload(entry: OfflineFileUpload): OfflineFileUpload {
  return {
    ...entry,
    attempts: typeof entry.attempts === "number" ? entry.attempts : 0,
    lastError: typeof entry.lastError === "string" ? entry.lastError : null,
    status: entry.status === "syncing" ? "syncing" : "pending",
    nextAttemptAt: typeof entry.nextAttemptAt === "number" ? entry.nextAttemptAt : null,
    scope: typeof entry.scope === "string" ? entry.scope : null,
  };
}

function encryptionScope(entry: Pick<OfflineFileUpload, "scope">): string {
  return entry.scope || getOfflineScopeKey() || "default";
}

async function buildStoredRecord(entry: OfflineFileUpload, buffer: ArrayBuffer): Promise<StoredUploadRecord> {
  const scope = encryptionScope(entry);
  const payload = await encryptJson(scope, entry);
  const encrypted = await encryptBytes(scope, buffer);
  if (!encrypted) {
    throw new Error("Chiffrement local indisponible : le fichier ne peut pas être enregistré.");
  }
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    scope,
    payload,
    fileIv: encrypted.iv,
    fileCipher: encrypted.data,
  };
}

function reportStorageFailure(error: unknown) {
  console.error("[offline] stockage local des fichiers impossible", error);
  setSyncError(
    "Stockage local chiffré indisponible : un fichier en attente n'a pas pu être sauvegardé sur l'appareil.",
  );
}

async function storeUpload(
  entry: OfflineFileUpload,
  file: Blob,
  epoch = storageEpoch,
): Promise<void> {
  if (!idbMode()) {
    return;
  }
  if (epoch !== storageEpoch) {
    throw new StaleStorageOperationError();
  }
  const buffer = await file.arrayBuffer();
  if (epoch !== storageEpoch) {
    throw new StaleStorageOperationError();
  }
  const record = await buildStoredRecord(entry, buffer);
  if (epoch !== storageEpoch) {
    throw new StaleStorageOperationError();
  }
  const saved = await idbPut(OFFLINE_STORES.uploads, record);
  if (epoch !== storageEpoch) {
    throw new StaleStorageOperationError();
  }
  if (!saved) {
    throw new Error("Écriture IndexedDB du fichier impossible.");
  }
}

async function deleteStoredUpload(id: string): Promise<boolean> {
  if (!idbMode()) {
    return true;
  }
  return idbDelete(OFFLINE_STORES.uploads, id);
}

async function readLegacyBuffer(record: StoredUploadRecord): Promise<ArrayBuffer | null> {
  if (record.fileCipher && record.fileIv) {
    const scope = record.scope || getOfflineScopeKey() || "default";
    return decryptBytes(scope, record.fileIv, record.fileCipher);
  }
  return record.fileRaw ?? null;
}

async function readStoredUploads(epoch: number): Promise<UploadPayload[]> {
  const records = await idbGetAll<StoredUploadRecord>(OFFLINE_STORES.uploads);
  if (epoch !== storageEpoch) {
    return [];
  }
  const result: UploadPayload[] = [];
  const currentScope = getOfflineScopeKey();

  for (const record of records) {
    if (epoch !== storageEpoch) {
      return [];
    }
    let entry: OfflineFileUpload | null = null;
    let buffer: ArrayBuffer | null = null;
    let decryptedScope: string | null = null;
    let legacyPlaintext = false;

    if (record.payload) {
      decryptedScope = record.scope ?? "default";
      const decoded = await decryptJson<OfflineFileUpload>(decryptedScope, record.payload);
      if (!decoded || typeof decoded !== "object" || typeof decoded.id !== "string") {
        if (epoch !== storageEpoch) {
          return [];
        }
        await idbDelete(OFFLINE_STORES.uploads, record.id);
        continue;
      }
      entry = normalizeUpload(decoded);
      if (record.fileCipher && record.fileIv) {
        buffer = await decryptBytes(decryptedScope, record.fileIv, record.fileCipher);
      }
    } else if (typeof record.fileName === "string") {
      legacyPlaintext = true;
      decryptedScope = record.scope ?? (currentScope || "default");
      entry = normalizeUpload({
        id: record.id,
        label: record.label ?? "Fichier hors ligne",
        endpoint: record.endpoint ?? "",
        fields: Array.isArray(record.fields) ? record.fields : [],
        fileName: record.fileName,
        fileType: record.fileType ?? "application/octet-stream",
        fileSize: typeof record.fileSize === "number" ? record.fileSize : 0,
        createdAt: record.createdAt,
        attempts: typeof record.attempts === "number" ? record.attempts : 0,
        lastError: record.lastError ?? null,
        status: "pending",
        nextAttemptAt: record.nextAttemptAt ?? null,
        scope: record.scope ?? currentScope,
      });
      buffer = await readLegacyBuffer(record);
    }

    if (epoch !== storageEpoch) {
      return [];
    }
    if (!entry || !buffer) {
      await idbDelete(OFFLINE_STORES.uploads, record.id);
      continue;
    }

    const shouldAdoptScope =
      Boolean(currentScope) &&
      (decryptedScope === "default" || entry.scope === null || entry.scope === "default");
    const targetEntry = shouldAdoptScope ? { ...entry, scope: currentScope } : entry;

    // Chiffre les anciens enregistrements en clair et rattache au périmètre
    // courant les éléments créés avant l'initialisation de la session.
    if (legacyPlaintext || shouldAdoptScope) {
      try {
        const migrated = await buildStoredRecord(targetEntry, buffer);
        if (epoch !== storageEpoch) {
          return [];
        }
        const saved = await idbPut(OFFLINE_STORES.uploads, migrated);
        if (epoch !== storageEpoch) {
          return [];
        }
        if (saved) {
          entry = targetEntry;
        } else {
          reportStorageFailure(new Error("Migration IndexedDB refusée."));
        }
      } catch (error) {
        if (epoch !== storageEpoch || error instanceof StaleStorageOperationError) {
          return [];
        }
        reportStorageFailure(error);
      }
    }

    result.push({
      entry,
      file: new Blob([buffer], { type: entry.fileType || "application/octet-stream" }),
    });
  }
  return result.sort((a, b) => a.entry.createdAt - b.entry.createdAt);
}

export function hydrateOfflineUploads(): Promise<void> {
  if (hydration) {
    return hydration;
  }
  if (!idbMode()) {
    hydrated = true;
    hydration = Promise.resolve();
    return hydration;
  }
  const epoch = storageEpoch;
  hydration = (async () => {
    const stored = await readStoredUploads(epoch);
    if (epoch !== storageEpoch) {
      return;
    }
    const storedIds = new Set(stored.map((item) => item.entry.id));
    const memoryOnly = uploads.filter((entry) => !storedIds.has(entry.id) && payloads.has(entry.id));
    uploads = [...stored.map((item) => item.entry), ...memoryOnly].sort(
      (a, b) => a.createdAt - b.createdAt,
    );
    for (const item of stored) {
      payloads.set(item.entry.id, item.file);
    }
    hydrated = true;
    emit();
  })().catch((error) => {
    if (error instanceof StaleStorageOperationError) {
      return;
    }
    if (epoch === storageEpoch) {
      reportStorageFailure(error);
      hydrated = true;
    }
  });
  return hydration;
}

export function getOfflineUploadsSnapshot(): OfflineFileUpload[] {
  if (!hydrated && idbMode()) {
    void hydrateOfflineUploads();
  }
  return uploads;
}

export function getOfflineUploadsServerSnapshot(): OfflineFileUpload[] {
  return EMPTY_OFFLINE_UPLOADS;
}

export function subscribeOfflineUploads(listener: () => void): () => void {
  if (!hydrated && idbMode()) {
    void hydrateOfflineUploads();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingOfflineUploadCount(): number {
  return uploads.length;
}

function newUploadId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueOfflineFileUpload(input: {
  label: string;
  endpoint: string;
  fields: [string, string][];
  file: File | Blob;
  fileName?: string;
}): Promise<OfflineFileUpload | { error: string }> {
  if (input.file.size <= 0) {
    return { error: "Fichier vide." };
  }
  if (input.file.size > MAX_FILE_BYTES) {
    return { error: "Le fichier doit peser 10 Mo maximum." };
  }
  if (idbMode()) {
    await hydrateOfflineUploads();
  }
  if (uploads.length >= MAX_UPLOADS) {
    return { error: "Trop de fichiers en attente de synchronisation." };
  }
  const fileName =
    input.fileName ??
    (typeof File !== "undefined" && input.file instanceof File ? input.file.name : "fichier");
  const entry: OfflineFileUpload = {
    id: newUploadId(),
    label: input.label,
    endpoint: input.endpoint,
    fields: input.fields,
    fileName,
    fileType: input.file.type || "application/octet-stream",
    fileSize: input.file.size,
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
    status: "pending",
    nextAttemptAt: null,
    scope: getOfflineScopeKey(),
  };

  if (idbMode()) {
    try {
      await storeUpload(entry, input.file);
    } catch (error) {
      console.error("[offline] mise en file du fichier impossible", error);
      return {
        error:
          error instanceof Error && error.message.startsWith("Chiffrement")
            ? error.message
            : "Impossible d'enregistrer le fichier sur l'appareil (stockage local indisponible ou saturé).",
      };
    }
  }

  uploads = [...uploads, entry].sort((a, b) => a.createdAt - b.createdAt).slice(-MAX_UPLOADS);
  payloads.set(entry.id, input.file);
  hydrated = true;
  emit();
  return entry;
}

function updateUpload(id: string, patch: Partial<OfflineFileUpload>) {
  uploads = uploads.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
  emit();
}

async function removeUpload(id: string) {
  const epoch = storageEpoch;
  uploads = uploads.filter((entry) => entry.id !== id);
  payloads.delete(id);
  emit();
  if (idbMode() && epoch === storageEpoch) {
    try {
      const deleted = await deleteStoredUpload(id);
      if (epoch !== storageEpoch) {
        return;
      }
      if (!deleted) {
        reportStorageFailure(new Error("Suppression IndexedDB refusée."));
      }
    } catch (error) {
      if (epoch === storageEpoch) {
        reportStorageFailure(error);
      }
    }
  }
}

async function postUpload(entry: OfflineFileUpload, file: Blob): Promise<{ ok: boolean; retryable?: boolean; error?: string }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);
  try {
    const formData = new FormData();
    for (const [key, value] of entry.fields) {
      formData.append(key, value);
    }
    formData.append("file", file, entry.fileName);
    // Identifiant stable permettant au serveur de dédupliquer un renvoi
    // après succès serveur mais avant suppression locale.
    formData.append("offlineUploadId", entry.id);
    const response = await fetch(entry.endpoint, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      body: formData,
      signal: controller.signal,
    });
    let payload: { ok?: boolean; message?: string } | null = null;
    try {
      payload = (await response.json()) as { ok?: boolean; message?: string };
    } catch {
      payload = null;
    }
    if (response.ok && payload?.ok) {
      return { ok: true };
    }
    const retryable =
      response.status === 401 ||
      response.status === 408 ||
      response.status === 429 ||
      response.status >= 500 ||
      payload === null;
    return {
      ok: false,
      retryable,
      error:
        payload?.message ??
        (response.status === 401
          ? "Session expirée. Reconnectez-vous pour synchroniser les fichiers en attente."
          : `Envoi refus? (${response.status}).`),
    };
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    return {
      ok: false,
      retryable: true,
      error: aborted ? "Délai d'envoi dépassé." : "Connexion indisponible.",
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

function computeBackoff(attempts: number): number {
  return Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * 2 ** Math.max(0, attempts - 1));
}

async function performFlushUploads(force: boolean): Promise<OfflineUploadSyncSummary> {
  const summary: OfflineUploadSyncSummary = { uploaded: 0, failed: 0, pending: 0, errors: [] };
  const epoch = storageEpoch;
  if (!canUseWindow() || isEffectivelyOffline()) {
    summary.pending = uploads.length;
    return summary;
  }
  if (idbMode()) {
    await hydrateOfflineUploads();
    if (epoch !== storageEpoch) {
      summary.pending = uploads.length;
      return summary;
    }
  }
  const currentScope = getOfflineScopeKey();
  const pending = [...uploads].sort((a, b) => a.createdAt - b.createdAt);
  const now = Date.now();
  for (const entry of pending) {
    if (epoch !== storageEpoch) {
      summary.pending = uploads.length;
      return summary;
    }
    if (!currentScope || entry.scope !== currentScope) {
      continue;
    }
    if (!force && entry.nextAttemptAt && entry.nextAttemptAt > now) {
      continue;
    }
    const blob = payloads.get(entry.id);
    if (!blob) {
      await removeUpload(entry.id);
      summary.failed += 1;
      summary.errors.push(`${entry.label} : fichier local introuvable.`);
      continue;
    }
    updateUpload(entry.id, { status: "syncing" });
    const result = await postUpload(entry, blob);
    if (epoch !== storageEpoch) {
      summary.pending = uploads.length;
      return summary;
    }
    if (result.ok) {
      await removeUpload(entry.id);
      summary.uploaded += 1;
      continue;
    }
    if (result.retryable === false) {
      await removeUpload(entry.id);
      summary.failed += 1;
      if (result.error) {
        summary.errors.push(`${entry.label} : ${result.error}`);
      }
      continue;
    }
    const attempts = entry.attempts + 1;
    const nextAttemptAt = Date.now() + computeBackoff(attempts);
    const updated: OfflineFileUpload = {
      ...entry,
      status: "pending",
      attempts,
      lastError: result.error ?? "Connexion indisponible.",
      nextAttemptAt,
    };
    updateUpload(entry.id, {
      status: "pending",
      attempts,
      lastError: updated.lastError,
      nextAttemptAt,
    });
    if (result.error) {
      summary.errors.push(`${entry.label} : ${result.error}`);
    }
    if (idbMode()) {
      try {
        await storeUpload(updated, blob, epoch);
      } catch (error) {
        if (epoch !== storageEpoch || error instanceof StaleStorageOperationError) {
          summary.pending = uploads.length;
          return summary;
        }
        reportStorageFailure(error);
      }
    }
  }
  summary.pending = uploads.length;
  return summary;
}

export function flushOfflineUploads(options: { force?: boolean } = {}): Promise<OfflineUploadSyncSummary> {
  if (!activeFlush) {
    const run = performFlushUploads(options.force === true).finally(() => {
      activeFlush = null;
    });
    activeFlush = run;
  }
  return activeFlush;
}

export async function wipeOfflineUploads(): Promise<void> {
  storageEpoch += 1;
  hydration = null;
  uploads = [];
  payloads.clear();
  hydrated = true;
  emit();
  if (idbMode()) {
    await idbClear(OFFLINE_STORES.uploads);
  }
}
