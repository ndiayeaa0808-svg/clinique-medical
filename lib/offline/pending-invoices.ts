import type { OfflineQueueRecord } from "@/lib/offline/pending-stats";
import type { OfflineTicket } from "@/lib/offline/tickets";

export type OfflineInvoiceFilter = "unpaid" | "paid";

export type PendingOfflineInvoiceStatus = "pending" | "syncing" | "blocked";

export type PendingOfflineInvoice = {
  id: string;
  queueEntryId: string;
  ticketNumber: string | null;
  patientName: string;
  services: string[];
  totalXof: number;
  amountPaidXof: number;
  balanceXof: number;
  paymentMethod: string | null;
  status: PendingOfflineInvoiceStatus;
  error: string | null;
  createdAt: number;
};

export type PendingOfflineInvoiceTotals = {
  count: number;
  outstanding: number;
  paid: number;
};

function readValues(entries: readonly [string, string][], key: string): string[] {
  const values: string[] = [];
  for (const [entryKey, value] of entries) {
    if (entryKey === key) {
      values.push(value);
    }
  }
  return values;
}

function readFirst(entries: readonly [string, string][], key: string): string | null {
  for (const [entryKey, value] of entries) {
    if (entryKey === key) {
      return value;
    }
  }
  return null;
}

function parsePositiveInt(value: string | null | undefined, fallback = 0): number {
  if (value === null || value === undefined) {
    return fallback;
  }
  const trimmed = String(value).trim();
  if (!trimmed) {
    return fallback;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function serviceItemsTotal(entries: readonly [string, string][]): number {
  const serviceIds = readValues(entries, "serviceId");
  const quantities = readValues(entries, "quantity");
  const unitPrices = readValues(entries, "unitPriceXof");
  const rowCount = Math.max(serviceIds.length, unitPrices.length);
  let total = 0;
  for (let index = 0; index < rowCount; index += 1) {
    const serviceId = serviceIds[index]?.trim();
    if (!serviceId) {
      continue;
    }
    const quantity = parsePositiveInt(quantities[index], 1);
    const unitPrice = parsePositiveInt(unitPrices[index], 0);
    total += quantity * unitPrice;
  }
  return total;
}

function resolveStatus(entry: OfflineQueueRecord): PendingOfflineInvoiceStatus {
  if (entry.status === "blocked") {
    return "blocked";
  }
  if (entry.status === "syncing") {
    return "syncing";
  }
  return "pending";
}

/**
 * Construit les factures provisoires issues des enregistrements d'arrivants
 * encore en attente de synchronisation. Dès que la file est vidée, la facture
 * officielle prend le relais sans doublon.
 */
export function listPendingOfflineInvoices(
  queueEntries: readonly OfflineQueueRecord[],
  tickets: readonly OfflineTicket[],
): PendingOfflineInvoice[] {
  const byQueueEntry = new Map<string, OfflineTicket>();
  for (const ticket of tickets) {
    if (ticket.queueEntryId) {
      byQueueEntry.set(ticket.queueEntryId, ticket);
    }
  }

  const pending: PendingOfflineInvoice[] = [];
  for (const entry of queueEntries) {
    if (entry.operation !== "guichet_check_in") {
      continue;
    }
    const ticket = byQueueEntry.get(entry.id);
    const totalXof = serviceItemsTotal(entry.entries);
    const paymentOption = readFirst(entry.entries, "paymentOption") === "later" ? "later" : "now";
    const amountPaidXof = paymentOption === "later" ? 0 : totalXof;
    const patientName =
      [readFirst(entry.entries, "firstName"), readFirst(entry.entries, "lastName")]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(" ") ||
      ticket?.patientName ||
      "Patient";

    pending.push({
      id: entry.id,
      queueEntryId: entry.id,
      ticketNumber: ticket?.number ?? null,
      patientName,
      services: ticket?.services ?? [],
      totalXof,
      amountPaidXof,
      balanceXof: Math.max(0, totalXof - amountPaidXof),
      paymentMethod:
        paymentOption === "later" ? null : readFirst(entry.entries, "paymentMethod") ?? "cash",
      status: resolveStatus(entry),
      error: entry.lastError ?? null,
      createdAt: entry.createdAt,
    });
  }

  return pending.sort((a, b) => b.createdAt - a.createdAt);
}

export function filterPendingOfflineInvoices(
  invoices: readonly PendingOfflineInvoice[],
  filter?: OfflineInvoiceFilter,
): PendingOfflineInvoice[] {
  if (!filter) {
    return [...invoices];
  }
  if (filter === "unpaid") {
    return invoices.filter((invoice) => invoice.balanceXof > 0);
  }
  return invoices.filter((invoice) => invoice.balanceXof <= 0);
}

export function pendingOfflineInvoiceTotals(
  invoices: readonly PendingOfflineInvoice[],
): PendingOfflineInvoiceTotals {
  return invoices.reduce<PendingOfflineInvoiceTotals>(
    (totals, invoice) => ({
      count: totals.count + 1,
      outstanding: totals.outstanding + invoice.balanceXof,
      paid: totals.paid + invoice.amountPaidXof,
    }),
    { count: 0, outstanding: 0, paid: 0 },
  );
}
