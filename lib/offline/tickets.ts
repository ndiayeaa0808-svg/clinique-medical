import { getOfflineClinicLogo } from "@/lib/offline/clinic-logo";
import { decryptJson, encryptJson, type Envelope } from "@/lib/offline/crypto";
import {
  idbClear,
  idbGetAll,
  idbPut,
  isIndexedDbAvailable,
  OFFLINE_STORES,
} from "@/lib/offline/idb";
import { getOfflineScopeKey } from "@/lib/offline/scope";
import { todayInDakar } from "@/lib/utils/format";

const COUNTER_KEY = "clinique-medicale:offline-ticket-counter:v1";
const TICKETS_KEY = "clinique-medicale:offline-tickets:v1";
const MAX_STORED_TICKETS = 100;
const SYNCED_RETENTION_MS = 10 * 60 * 1000;

export const OFFLINE_TICKET_PREFIX = "H";
export const EMPTY_OFFLINE_TICKETS: OfflineTicket[] = [];

export type OfflineTicketDraft = {
  patientName: string;
  services: string[];
  doctorName?: string | null;
  visitType?: string;
  notes?: string | null;
  clinicName?: string | null;
  logoUrl?: string | null;
};

export type OfflineTicketSyncStatus = "pending" | "syncing" | "synced" | "failed";

export type OfflineTicket = {
  id: string;
  number: string;
  patientName: string;
  services: string[];
  doctorName: string | null;
  visitType: string;
  notes: string | null;
  clinicName: string | null;
  logoUrl?: string | null;
  createdAt: string;
  ticketDate: string;
  queueEntryId: string | null;
  status?: OfflineTicketSyncStatus;
  serverTicketId?: string | null;
  syncedAt?: string | null;
  lastError?: string | null;
  updatedAt?: string;
};

export type OfflineTicketItem = {
  ticket: OfflineTicket;
  syncState: OfflineTicketSyncStatus;
  error: string | null;
};

export type OfflineQueueEntryLike = {
  id: string;
  status?: string;
  lastError?: string | null;
  attempts?: number;
};

type StoredTicketRecord = {
  id: string;
  createdAt: number;
  scope: string;
  payload: Envelope;
};

type Counter = { date: string; count: number };

let memoryCounter: Counter = { date: "", count: 0 };
let snapshot: OfflineTicket[] | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

let hydration: Promise<void> | null = null;
let storageEpoch = 0;
let idbWriteChain: Promise<void> = Promise.resolve();

function emitTicketsChange() {
  snapshot = null;
  listeners.forEach((listener) => listener());
}

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

function readCounter(): Counter {
  if (!canUseStorage()) {
    return memoryCounter;
  }
  try {
    const raw = window.localStorage.getItem(COUNTER_KEY);
    if (!raw) {
      return { date: "", count: 0 };
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as Counter).date === "string" &&
      typeof (parsed as Counter).count === "number"
    ) {
      return parsed as Counter;
    }
  } catch {
    // Stockage indisponible : compteur en mémoire.
  }
  return memoryCounter;
}

function writeCounter(counter: Counter) {
  memoryCounter = counter;
  if (!canUseStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(COUNTER_KEY, JSON.stringify(counter));
  } catch {
    // Ignore : le numéro reste cohérent pour la session en cours.
  }
}

function nextTicketNumber(ticketDate: string): string {
  const current = readCounter();
  const count = current.date === ticketDate ? current.count + 1 : 1;
  writeCounter({ date: ticketDate, count });
  return `${OFFLINE_TICKET_PREFIX}-${String(count).padStart(3, "0")}`;
}

function newTicketId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function listOfflineTickets(): OfflineTicket[] {
  if (!canUseStorage()) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(TICKETS_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineTicket[]) : [];
  } catch {
    return [];
  }
}

function writeTicketsToLocalStorage(tickets: OfflineTicket[]) {
  if (!canUseStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(
      TICKETS_KEY,
      JSON.stringify(tickets.slice(-MAX_STORED_TICKETS)),
    );
  } catch {
    // Le ticket reste imprimable même si l'historique local est saturé.
  }
}

function persistTicketToIdb(ticket: OfflineTicket): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve();
  }
  const epoch = storageEpoch;
  const scope = getOfflineScopeKey() || "default";
  const createdAt = Date.parse(ticket.createdAt) || Date.now();
  idbWriteChain = idbWriteChain
    .then(async () => {
      if (epoch !== storageEpoch) {
        return;
      }
      try {
        const payload = await encryptJson(scope, ticket);
        if (epoch !== storageEpoch) {
          return;
        }
        const record: StoredTicketRecord = { id: ticket.id, createdAt, scope, payload };
        const saved = await idbPut(OFFLINE_STORES.tickets, record);
        if (!saved) {
          throw new Error("Écriture IndexedDB du ticket impossible.");
        }
      } catch (error) {
        console.error("[offline] Sauvegarde chiffrée du ticket impossible", error);
      }
    })
    .catch(() => undefined);
  return idbWriteChain;
}

function storeOfflineTicket(ticket: OfflineTicket) {
  writeTicketsToLocalStorage([...listOfflineTickets(), ticket]);
  void persistTicketToIdb(ticket);
  emitTicketsChange();
}

function scoreTicketStatus(ticket: OfflineTicket): number {
  const status = getOfflineTicketStatus(ticket);
  if (status === "synced") {
    return 3;
  }
  if (status === "failed") {
    return 2;
  }
  if (status === "syncing") {
    return 1;
  }
  return 0;
}

function ticketTimestamp(ticket: OfflineTicket): number {
  const value = Date.parse(ticket.updatedAt ?? ticket.createdAt);
  return Number.isFinite(value) ? value : 0;
}

function isStoredTicketNewer(candidate: OfflineTicket, existing: OfflineTicket): boolean {
  const candidateTime = ticketTimestamp(candidate);
  const existingTime = ticketTimestamp(existing);
  if (candidateTime !== existingTime) {
    return candidateTime > existingTime;
  }
  return scoreTicketStatus(candidate) > scoreTicketStatus(existing);
}

function mergeOfflineTickets(
  localTickets: OfflineTicket[],
  storedTickets: OfflineTicket[],
): OfflineTicket[] {
  const byId = new Map<string, OfflineTicket>();
  for (const ticket of localTickets) {
    byId.set(ticket.id, ticket);
  }
  for (const stored of storedTickets) {
    const existing = byId.get(stored.id);
    if (!existing || isStoredTicketNewer(stored, existing)) {
      byId.set(stored.id, stored);
    }
  }
  return [...byId.values()].sort((a, b) => {
    const aTime = Date.parse(a.createdAt) || 0;
    const bTime = Date.parse(b.createdAt) || 0;
    return aTime - bTime;
  });
}

/**
 * Recharge les tickets persistés dans IndexedDB (chiffrés) et les fusionne
 * avec l'historique local synchrone (localStorage) afin que les tickets
 * provisoires restent visibles après fermeture/réouverture de l'application.
 */
export function hydrateOfflineTickets(): Promise<void> {
  if (!canUseStorage() || !isIndexedDbAvailable()) {
    return Promise.resolve();
  }
  if (hydration) {
    return hydration;
  }
  const epoch = storageEpoch;
  hydration = (async () => {
    const records = await idbGetAll<StoredTicketRecord>(OFFLINE_STORES.tickets);
    if (epoch !== storageEpoch) {
      return;
    }
    const decrypted = await Promise.all(
      records.map(async (record) => {
        const scope = record.scope || "default";
        const ticket = await decryptJson<OfflineTicket>(scope, record.payload);
        return ticket && typeof ticket.id === "string" ? ticket : null;
      }),
    );
    if (epoch !== storageEpoch) {
      return;
    }
    const storedTickets = decrypted.filter((ticket): ticket is OfflineTicket => ticket !== null);
    const localTickets = listOfflineTickets();
    const merged = mergeOfflineTickets(localTickets, storedTickets);
    const serializedLocal = JSON.stringify(localTickets);
    if (JSON.stringify(merged) !== serializedLocal) {
      writeTicketsToLocalStorage(merged);
    }
    emitTicketsChange();
  })().catch(() => undefined);
  return hydration;
}

export function getOfflineTicketsSnapshot(): OfflineTicket[] {
  if (snapshot === null) {
    snapshot = listOfflineTickets();
  }
  return snapshot;
}

export function getOfflineTicketsServerSnapshot(): OfflineTicket[] {
  return EMPTY_OFFLINE_TICKETS;
}

export function subscribeOfflineTickets(listener: () => void): () => void {
  listeners.add(listener);
  if (canUseStorage()) {
    void hydrateOfflineTickets();
  }
  if (!storageListenerAttached && canUseStorage()) {
    storageListenerAttached = true;
    window.addEventListener("storage", (event) => {
      if (event.key === TICKETS_KEY || event.key === null) {
        emitTicketsChange();
      }
    });
  }
  return () => {
    listeners.delete(listener);
  };
}

export function getOfflineTicketStatus(ticket: OfflineTicket): OfflineTicketSyncStatus {
  if (ticket.status === "synced" || ticket.status === "failed" || ticket.status === "syncing") {
    return ticket.status;
  }
  return "pending";
}

function resolveSyncState(
  ticket: OfflineTicket,
  entry: OfflineQueueEntryLike | undefined,
): { syncState: OfflineTicketSyncStatus; error: string | null } {
  const storedStatus = getOfflineTicketStatus(ticket);
  if (storedStatus === "synced") {
    return { syncState: "synced", error: null };
  }
  if (entry) {
    if (entry.status === "blocked") {
      return {
        syncState: "failed",
        error: entry.lastError ?? ticket.lastError ?? "Conflit de version : résolution requise.",
      };
    }
    if (entry.status === "syncing") {
      return { syncState: "syncing", error: null };
    }
    if ((entry.attempts ?? 0) > 0 && entry.lastError) {
      return { syncState: "failed", error: entry.lastError };
    }
    return { syncState: "pending", error: null };
  }
  if (storedStatus === "failed") {
    return {
      syncState: "failed",
      error: ticket.lastError ?? "Échec de synchronisation.",
    };
  }
  if (storedStatus === "syncing") {
    return { syncState: "syncing", error: null };
  }
  return { syncState: "pending", error: null };
}

/**
 * Retourne les tickets locaux à afficher avec leur état de synchronisation :
 * - en attente / synchronisation / échec tant que l'action locale n'est pas confirmée ;
 * - synchronisé uniquement après confirmation serveur, sans doublon avec le ticket serveur ;
 * - un ticket orphelin (sans action en file) n'est jamais affiché comme en attente.
 */
export function listVisibleOfflineTicketItems(
  tickets: readonly OfflineTicket[],
  queueEntries: readonly OfflineQueueEntryLike[],
  serverTicketIds?: ReadonlySet<string>,
): OfflineTicketItem[] {
  const queueById = new Map(queueEntries.map((entry) => [entry.id, entry]));
  const now = Date.now();
  const items: OfflineTicketItem[] = [];
  for (const ticket of tickets) {
    const entry = ticket.queueEntryId ? queueById.get(ticket.queueEntryId) : undefined;
    const storedStatus = getOfflineTicketStatus(ticket);
    if (storedStatus === "synced") {
      if (!ticket.serverTicketId) {
        continue;
      }
      if (serverTicketIds?.has(ticket.serverTicketId)) {
        continue;
      }
      if (ticket.syncedAt) {
        const syncedAt = Date.parse(ticket.syncedAt);
        if (Number.isFinite(syncedAt) && now - syncedAt > SYNCED_RETENTION_MS) {
          continue;
        }
      }
      items.push({ ticket, syncState: "synced", error: null });
      continue;
    }
    if (!entry && storedStatus !== "failed") {
      continue;
    }
    const resolved = resolveSyncState(ticket, entry);
    items.push({ ticket, ...resolved });
  }
  return items;
}

function updateTicketsWhere(
  predicate: (ticket: OfflineTicket) => boolean,
  updater: (ticket: OfflineTicket) => OfflineTicket,
): number {
  const current = listOfflineTickets();
  const changed: OfflineTicket[] = [];
  const next = current.map((ticket) => {
    if (!predicate(ticket)) {
      return ticket;
    }
    const updated = updater(ticket);
    if (updated !== ticket) {
      changed.push(updated);
    }
    return updated;
  });
  if (changed.length === 0) {
    return 0;
  }
  writeTicketsToLocalStorage(next);
  for (const ticket of changed) {
    void persistTicketToIdb(ticket);
  }
  emitTicketsChange();
  return changed.length;
}

/**
 * Confirme la synchronisation d'un ticket après réponse serveur positive.
 * L'identifiant serveur permet de masquer le ticket provisoire dès que le
 * ticket définitif est présent dans les données serveur (aucun doublon).
 */
export function markOfflineTicketSynced(
  queueEntryId: string | null | undefined,
  serverTicketId?: string | null,
): number {
  if (!queueEntryId) {
    return 0;
  }
  const normalizedServerId = serverTicketId?.trim() || null;
  return updateTicketsWhere(
    (ticket) => ticket.queueEntryId === queueEntryId,
    (ticket) => {
      if (getOfflineTicketStatus(ticket) === "synced" && ticket.serverTicketId === normalizedServerId) {
        return ticket;
      }
      const now = new Date().toISOString();
      return {
        ...ticket,
        status: "synced",
        serverTicketId: normalizedServerId ?? ticket.serverTicketId ?? null,
        syncedAt: now,
        lastError: null,
        updatedAt: now,
      };
    },
  );
}

/**
 * Signale un échec de synchronisation (refus définitif, conflit bloqué ou
 * données locales illisibles) afin de conserver une trace visible.
 */
export function markOfflineTicketFailed(
  queueEntryId: string | null | undefined,
  error: string | null | undefined,
): number {
  if (!queueEntryId) {
    return 0;
  }
  const message = error?.trim() || "Échec de synchronisation.";
  return updateTicketsWhere(
    (ticket) => ticket.queueEntryId === queueEntryId,
    (ticket) => {
      if (getOfflineTicketStatus(ticket) === "synced") {
        return ticket;
      }
      if (ticket.status === "failed" && ticket.lastError === message) {
        return ticket;
      }
      return {
        ...ticket,
        status: "failed",
        lastError: message,
        updatedAt: new Date().toISOString(),
      };
    },
  );
}

/**
 * Ne conserve que les tickets provisoires dont l'action locale est encore en
 * attente de synchronisation. Dès que l'action est synchronisée, le ticket
 * définitif prend le relais.
 */
export function filterPendingOfflineTickets(
  tickets: readonly OfflineTicket[],
  queueEntries: readonly { id: string }[],
): OfflineTicket[] {
  const pendingIds = new Set(queueEntries.map((entry) => entry.id));
  return tickets.filter(
    (ticket) => ticket.queueEntryId !== null && pendingIds.has(ticket.queueEntryId),
  );
}

export function clearOfflineTickets() {
  storageEpoch += 1;
  hydration = null;
  idbWriteChain = Promise.resolve();
  if (canUseStorage()) {
    try {
      window.localStorage.removeItem(TICKETS_KEY);
      window.localStorage.removeItem(COUNTER_KEY);
    } catch {
      // Stockage indisponible : on réinitialise au moins la mémoire.
    }
  }
  memoryCounter = { date: "", count: 0 };
  if (isIndexedDbAvailable()) {
    void idbClear(OFFLINE_STORES.tickets);
  }
  emitTicketsChange();
}

export function createOfflineTicket(
  draft: OfflineTicketDraft,
  queueEntryId: string | null = null,
): OfflineTicket {
  const now = new Date();
  const nowIso = now.toISOString();
  const ticketDate = todayInDakar();
  const ticket: OfflineTicket = {
    id: newTicketId(),
    number: nextTicketNumber(ticketDate),
    patientName: draft.patientName.trim() || "Patient",
    services: draft.services.filter((service) => service.trim().length > 0),
    doctorName: draft.doctorName?.trim() || null,
    visitType: draft.visitType || "walk_in",
    notes: draft.notes?.trim() || null,
    clinicName: draft.clinicName?.trim() || null,
    logoUrl: getOfflineClinicLogo(draft.logoUrl),
    createdAt: nowIso,
    ticketDate,
    queueEntryId,
    status: "pending",
    serverTicketId: null,
    syncedAt: null,
    lastError: null,
    updatedAt: nowIso,
  };
  storeOfflineTicket(ticket);
  return ticket;
}
