import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { decryptBytes, encryptBytes } from "@/lib/offline/crypto";
import {
  idbClear,
  idbDelete,
  idbGetAll,
  idbPut,
  isIndexedDbAvailable,
  OFFLINE_STORES,
} from "@/lib/offline/idb";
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

type StoredUploadRecord = Omit<OfflineFileUpload, "status"> & {
  status: OfflineUploadStatus;
  fileRaw?: ArrayBuffer;
  fileIv?: number[];
  fileCipher?: ArrayBuffer;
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
const writes: Promise<unknown>[] = [];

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

function queueWrite(task: () => Promise<void>): Promise<void> {
  const previous = writes[writes.length - 1] ?? Promise.resolve();
  const next = previous.then(task, task);
  writes.push(next.catch(() => undefined));
  if (writes.length > 40) {
    writes.splice(0, writes.length - 15);
  }
  return next.catch(() => undefined);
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

async function storeUpload(entry: OfflineFileUpload, file: Blob): Promise<void> {
  if (!idbMode()) {
    return;
  }
  await queueWrite(async () => {
    await hydrateOfflineUploads();
    const buffer = await file.arrayBuffer();
    const scope = entry.scope || getOfflineScopeKey() || "default";
    const encrypted = await encryptBytes(scope, buffer);
    const record: StoredUploadRecord = {
      ...entry,
      fileRaw: encrypted ? undefined : buffer,
      fileIv: encrypted?.iv,
      fileCipher: encrypted?.data,
    };
    await idbPut(OFFLINE_STORES.uploads, record);
  });
}

async function deleteStoredUpload(id: string): Promise<void> {
  if (!idbMode()) {
    return;
  }
  await queueWrite(async () => {
    await idbDelete(OFFLINE_STORES.uploads, id);
  });
}

async function readStoredUploads(): Promise<UploadPayload[]> {
  const records = await idbGetAll<StoredUploadRecord>(OFFLINE_STORES.uploads);
  const result: UploadPayload[] = [];
  for (const record of records) {
    let buffer: ArrayBuffer | null = record.fileRaw ?? null;
    if (!buffer && record.fileCipher && record.fileIv) {
      buffer = await decryptBytes(record.scope || getOfflineScopeKey() || "default", record.fileIv, record.fileCipher);
    }
    if (!buffer) {
      await idbDelete(OFFLINE_STORES.uploads, record.id);
      continue;
    }
    const entry = normalizeUpload({
      id: record.id,
      label: record.label,
      endpoint: record.endpoint,
      fields: record.fields,
      fileName: record.fileName,
      fileType: record.fileType,
      fileSize: record.fileSize,
      createdAt: record.createdAt,
      attempts: record.attempts,
      lastError: record.lastError,
      status: "pending",
      nextAttemptAt: record.nextAttemptAt,
      scope: record.scope,
    });
    result.push({
      entry,
      file: new Blob([buffer], { type: record.fileType || "application/octet-stream" }),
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
  hydration = (async () => {
    const stored = await readStoredUploads();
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
  })().catch(() => {
    hydrated = true;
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
  return [];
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

export function enqueueOfflineFileUpload(input: {
  label: string;
  endpoint: string;
  fields: [string, string][];
  file: File | Blob;
  fileName?: string;
}): OfflineFileUpload | { error: string } {
  if (input.file.size <= 0) {
    return { error: "Fichier vide." };
  }
  if (input.file.size > MAX_FILE_BYTES) {
    return { error: "Le fichier doit peser 10 Mo maximum." };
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
  uploads = [...uploads, entry].sort((a, b) => a.createdAt - b.createdAt).slice(-MAX_UPLOADS);
  payloads.set(entry.id, input.file);
  hydrated = true;
  emit();
  void storeUpload(entry, input.file);
  return entry;
}

function updateUpload(id: string, patch: Partial<OfflineFileUpload>) {
  uploads = uploads.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
  emit();
}

function removeUpload(id: string) {
  uploads = uploads.filter((entry) => entry.id !== id);
  payloads.delete(id);
  emit();
  void deleteStoredUpload(id);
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
      response.status === 408 ||
      response.status === 429 ||
      response.status >= 500 ||
      payload === null;
    return {
      ok: false,
      retryable,
      error: payload?.message ?? `Envoi refusé (${response.status}).`,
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
  if (!canUseWindow() || isEffectivelyOffline()) {
    summary.pending = uploads.length;
    return summary;
  }
  if (idbMode()) {
    await hydrateOfflineUploads();
    await Promise.all(writes);
  }
  const currentScope = getOfflineScopeKey();
  const pending = [...uploads].sort((a, b) => a.createdAt - b.createdAt);
  const now = Date.now();
  for (const entry of pending) {
    if (currentScope && entry.scope && entry.scope !== currentScope) {
      continue;
    }
    if (!force && entry.nextAttemptAt && entry.nextAttemptAt > now) {
      continue;
    }
    const blob = payloads.get(entry.id);
    if (!blob) {
      removeUpload(entry.id);
      summary.failed += 1;
      summary.errors.push(`${entry.label} : fichier local introuvable.`);
      continue;
    }
    updateUpload(entry.id, { status: "syncing" });
    const result = await postUpload(entry, blob);
    if (result.ok || result.retryable === false) {
      removeUpload(entry.id);
      if (result.ok) {
        summary.uploaded += 1;
      } else {
        summary.failed += 1;
        if (result.error) {
          summary.errors.push(`${entry.label} : ${result.error}`);
        }
      }
      continue;
    }
    const attempts = entry.attempts + 1;
    updateUpload(entry.id, {
      status: "pending",
      attempts,
      lastError: result.error ?? "Connexion indisponible.",
      nextAttemptAt: Date.now() + computeBackoff(attempts),
    });
    if (result.error) {
      summary.errors.push(`${entry.label} : ${result.error}`);
    }
    // Persist updated metadata.
    if (idbMode()) {
      void storeUpload({ ...entry, status: "pending", attempts, lastError: result.error ?? null, nextAttemptAt: Date.now() + computeBackoff(attempts) }, blob);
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
  uploads = [];
  payloads.clear();
  emit();
  if (idbMode()) {
    await queueWrite(async () => {
      await idbClear(OFFLINE_STORES.uploads);
    });
  }
}
