import { todayInDakar } from "@/lib/utils/format";

const COUNTER_KEY = "clinique-medicale:offline-ticket-counter:v1";
const TICKETS_KEY = "clinique-medicale:offline-tickets:v1";
const MAX_STORED_TICKETS = 100;

export const OFFLINE_TICKET_PREFIX = "H";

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
