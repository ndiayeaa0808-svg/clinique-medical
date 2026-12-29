import { todayInDakar } from "@/lib/utils/format";

const COUNTER_KEY = "clinique-medicale:offline-ticket-counter:v1";
const TICKETS_KEY = "clinique-medicale:offline-tickets:v1";
const MAX_STORED_TICKETS = 100;

export const OFFLINE_TICKET_PREFIX = "H";
export const EMPTY_OFFLINE_TICKETS: OfflineTicket[] = [];

export type OfflineTicketDraft = {
  patientName: string;
  services: string[];
  doctorName?: string | null;
  visitType?: string;
  notes?: string | null;
  clinicName?: string | null;
};

export type OfflineTicket = {
  id: string;
  number: string;
  patientName: string;
  services: string[];
  doctorName: string | null;
  visitType: string;
  notes: string | null;
  clinicName: string | null;
  createdAt: string;
  ticketDate: string;
  queueEntryId: string | null;
};

type Counter = { date: string; count: number };

let memoryCounter: Counter = { date: "", count: 0 };
let snapshot: OfflineTicket[] | null = null;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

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

function storeOfflineTicket(ticket: OfflineTicket) {
  if (!canUseStorage()) {
    return;
  }
  try {
    const tickets = [...listOfflineTickets(), ticket].slice(-MAX_STORED_TICKETS);
    window.localStorage.setItem(TICKETS_KEY, JSON.stringify(tickets));
  } catch {
    // Le ticket reste imprimable même si l'historique local est saturé.
  }
  emitTicketsChange();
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
  if (!canUseStorage()) {
    return;
  }
  try {
    window.localStorage.removeItem(TICKETS_KEY);
    window.localStorage.removeItem(COUNTER_KEY);
  } catch {
    // Stockage indisponible : on réinitialise au moins la mémoire.
  }
  memoryCounter = { date: "", count: 0 };
  emitTicketsChange();
}

export function createOfflineTicket(
  draft: OfflineTicketDraft,
  queueEntryId: string | null = null,
): OfflineTicket {
  const now = new Date();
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
    createdAt: now.toISOString(),
    ticketDate,
    queueEntryId,
  };
  storeOfflineTicket(ticket);
  return ticket;
}
