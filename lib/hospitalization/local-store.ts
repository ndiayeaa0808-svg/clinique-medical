import { decryptJson, encryptJson, type Envelope } from "@/lib/offline/crypto";
import {
  idbDelete,
  idbGetAll,
  idbPut,
  OFFLINE_STORES,
} from "@/lib/offline/idb";
import {
  enqueueOfflineReceptionAction,
  flushOfflineQueueEntry,
} from "@/lib/offline/queue";
import { getOfflineScopeKey } from "@/lib/offline/scope";
import type {
  HospitalizationSnapshot,
  HospitalizationWorkspaceData,
  LocalStayOverlay,
} from "@/lib/hospitalization/workspace";

type StoredHospitalizationRecord = {
  key: string;
  kind: "workspace" | "overlay";
  scope: string;
  stayId: string | null;
  updatedAt: number;
  generatedAt: string | null;
  payload: Envelope;
};

function currentScope(): string {
  return getOfflineScopeKey() ?? "default";
}

function workspaceRecordKey(scope: string): string {
  return `${scope}:workspace`;
}

function overlayRecordKey(scope: string, stayId: string): string {
  return `${scope}:overlay:${stayId}`;
}

function isWorkspaceData(value: unknown): value is HospitalizationWorkspaceData {
  if (!value || typeof value !== "object") {
    return false;
  }
  const data = value as Partial<HospitalizationWorkspaceData>;
  return (
    Array.isArray(data.stays) &&
    Array.isArray(data.charges) &&
    Array.isArray(data.invoices) &&
    Array.isArray(data.patients) &&
    Array.isArray(data.services) &&
    typeof data.generatedAt === "string"
  );
}

function isOverlay(value: unknown): value is LocalStayOverlay {
  if (!value || typeof value !== "object") {
    return false;
  }
  const overlay = value as Partial<LocalStayOverlay>;
  if (!overlay.snapshot || typeof overlay.snapshot !== "object") {
    return false;
  }
  const snapshot = overlay.snapshot as Partial<HospitalizationSnapshot>;
  return (
    typeof snapshot.id === "string" &&
    typeof snapshot.patientId === "string" &&
    typeof snapshot.reason === "string" &&
    Array.isArray(snapshot.charges)
  );
}

export async function loadHospitalizationWorkspaceCache(): Promise<HospitalizationWorkspaceData | null> {
  const scope = currentScope();
  const records = await idbGetAll<StoredHospitalizationRecord>(
    OFFLINE_STORES.hospitalizationWorkspace,
  );
  const record = records.find(
    (candidate) => candidate.kind === "workspace" && candidate.scope === scope,
  );
  if (!record) {
    return null;
  }
  const payload = await decryptJson<HospitalizationWorkspaceData>(scope, record.payload);
  return isWorkspaceData(payload) ? payload : null;
}

export async function saveHospitalizationWorkspaceCache(
  data: HospitalizationWorkspaceData,
): Promise<void> {
  const scope = currentScope();
  try {
    const payload = await encryptJson(scope, data);
    await idbPut<StoredHospitalizationRecord>(OFFLINE_STORES.hospitalizationWorkspace, {
      key: workspaceRecordKey(scope),
      kind: "workspace",
      scope,
      stayId: null,
      updatedAt: Date.parse(data.generatedAt) || Date.now(),
      generatedAt: data.generatedAt,
      payload,
    });
  } catch (error) {
    console.error("[hospitalisation] cache local non enregistré", error);
  }
}

export async function loadHospitalizationOverlays(): Promise<LocalStayOverlay[]> {
  const scope = currentScope();
  const records = await idbGetAll<StoredHospitalizationRecord>(
    OFFLINE_STORES.hospitalizationWorkspace,
  );
  const overlays: LocalStayOverlay[] = [];
  for (const record of records) {
    if (record.kind !== "overlay" || record.scope !== scope) {
      continue;
    }
    const payload = await decryptJson<LocalStayOverlay>(scope, record.payload);
    if (isOverlay(payload)) {
      overlays.push({
        ...payload,
        baseGeneratedAt:
          typeof payload.baseGeneratedAt === "string" ? payload.baseGeneratedAt : null,
        queueEntryId: payload.queueEntryId ?? null,
        synced: payload.synced === true,
        error: typeof payload.error === "string" ? payload.error : null,
      });
    }
  }
  return overlays;
}

export async function saveHospitalizationOverlay(
  overlay: LocalStayOverlay,
): Promise<void> {
  const scope = currentScope();
  try {
    const payload = await encryptJson(scope, overlay);
    await idbPut<StoredHospitalizationRecord>(OFFLINE_STORES.hospitalizationWorkspace, {
      key: overlayRecordKey(scope, overlay.snapshot.id),
      kind: "overlay",
      scope,
      stayId: overlay.snapshot.id,
      updatedAt: overlay.updatedAt,
      generatedAt: null,
      payload,
    });
  } catch (error) {
    console.error("[hospitalisation] état local non enregistré", error);
  }
}

export async function deleteHospitalizationOverlay(stayId: string): Promise<void> {
  const scope = currentScope();
  const records = await idbGetAll<StoredHospitalizationRecord>(
    OFFLINE_STORES.hospitalizationWorkspace,
  );
  const record = records.find(
    (candidate) =>
      candidate.kind === "overlay" &&
      candidate.scope === scope &&
      candidate.stayId === stayId,
  );
  if (!record) {
    return;
  }
  await idbDelete(OFFLINE_STORES.hospitalizationWorkspace, record.key);
}

export type HospitalizationSubmitResult = {
  ok: boolean;
  queued: boolean;
  queueEntryId: string | null;
  error: string | null;
};

const MAX_PAYLOAD_LENGTH = 19000;

/**
 * Met en file l'état complet d'un séjour puis tente une synchronisation
 * immédiate si le réseau est disponible. La file existante gère le chiffrement,
 * les tentatives et la reprise automatique.
 */
export async function queueHospitalizationSnapshot(
  snapshot: HospitalizationSnapshot,
  options: { syncNow: boolean },
): Promise<HospitalizationSubmitResult> {
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > MAX_PAYLOAD_LENGTH) {
    return {
      ok: false,
      queued: false,
      queueEntryId: null,
      error: "Ce séjour contient trop d'actes pour être synchronisé en une fois.",
    };
  }

  const entry = enqueueOfflineReceptionAction({
    operation: "sync_hospitalization",
    entries: [
      ["payload", serialized],
      ["patientId", snapshot.patientId],
      ["stayId", snapshot.id],
      ["redirectTo", "/reception/hospitalisations"],
    ],
    label: snapshot.status === "discharged" ? "Sortie d'hospitalisation" : "Séjour d'hospitalisation",
  });

  if (!options.syncNow) {
    return { ok: false, queued: true, queueEntryId: entry.id, error: null };
  }

  const result = await flushOfflineQueueEntry(entry.id);
  if (result.ok) {
    return { ok: true, queued: false, queueEntryId: null, error: null };
  }
  if (result.retryable) {
    return {
      ok: false,
      queued: true,
      queueEntryId: entry.id,
      error: result.error ?? "Connexion indisponible.",
    };
  }
  return {
    ok: false,
    queued: false,
    queueEntryId: null,
    error: result.error ?? "Enregistrement refusé par le serveur.",
  };
}
