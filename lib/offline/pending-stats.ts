import type { OfflineQueueEntryLike } from "@/lib/offline/tickets";

export type OfflineStatsOperation = string;

export type OfflineQueueRecord = OfflineQueueEntryLike & {
  operation: OfflineStatsOperation;
  entries: readonly [string, string][];
  createdAt: number;
};

export type PendingOfflineRange = { startDate: string; endDate: string };

export type PendingOfflineStats = {
  newPatients: number;
  appointments: number;
  completedAppointments: number;
  consultations: number;
  tickets: number;
  paymentsCount: number;
  revenue: number;
  expenses: number;
  openInvoices: number;
  outstanding: number;
};

export const EMPTY_PENDING_OFFLINE_STATS: PendingOfflineStats = {
  newPatients: 0,
  appointments: 0,
  completedAppointments: 0,
  consultations: 0,
  tickets: 0,
  paymentsCount: 0,
  revenue: 0,
  expenses: 0,
  openInvoices: 0,
  outstanding: 0,
};

const DAKAR_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Dakar",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dateInDakar(value: Date | number | string = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return DAKAR_DATE_FORMATTER.format(date);
}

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

function entryDateInDakar(record: OfflineQueueRecord): string {
  return dateInDakar(record.createdAt);
}

function appointmentDateInDakar(record: OfflineQueueRecord): string {
  const startsAt = readFirst(record.entries, "startsAt")?.trim();
  if (startsAt) {
    const isoDateMatch = startsAt.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoDateMatch) {
      return isoDateMatch[1];
    }
    const parsed = Date.parse(startsAt);
    if (Number.isFinite(parsed)) {
      return dateInDakar(parsed);
    }
  }
  return entryDateInDakar(record);
}

function isWithinRange(date: string, range?: PendingOfflineRange): boolean {
  if (!range) {
    return true;
  }
  return date >= range.startDate && date < range.endDate;
}

/**
 * Calcule l'impact optimiste des opérations locales encore en attente de
 * synchronisation, afin que le tableau de bord et les statistiques reflètent
 * immédiatement l'activité réalisée hors ligne.
 */
export function computePendingOfflineStats(
  queueEntries: readonly OfflineQueueRecord[],
  range?: PendingOfflineRange,
): PendingOfflineStats {
  const stats: PendingOfflineStats = { ...EMPTY_PENDING_OFFLINE_STATS };
  for (const entry of queueEntries) {
    const operationDate = entryDateInDakar(entry);
    const inRangeEntry = isWithinRange(operationDate, range);
    switch (entry.operation) {
      case "guichet_check_in": {
        if (inRangeEntry) {
          stats.newPatients += 1;
          stats.tickets += 1;
          const total = serviceItemsTotal(entry.entries);
          const paymentOption = readFirst(entry.entries, "paymentOption") === "later" ? "later" : "now";
          if (paymentOption === "later") {
            stats.openInvoices += 1;
            stats.outstanding += total;
          } else {
            stats.paymentsCount += 1;
            stats.revenue += total;
          }
        }
        break;
      }
      case "issue_queue_ticket": {
        if (inRangeEntry) {
          stats.tickets += 1;
        }
        break;
      }
      case "create_patient": {
        if (inRangeEntry) {
          stats.newPatients += 1;
        }
        break;
      }
      case "book_appointment": {
        if (isWithinRange(appointmentDateInDakar(entry), range)) {
          stats.appointments += 1;
        }
        break;
      }
      case "update_appointment_status":
      case "doctor_update_appointment_status": {
        if (inRangeEntry && readFirst(entry.entries, "status") === "completed") {
          stats.completedAppointments += 1;
        }
        break;
      }
      case "finalize_consultation": {
        if (inRangeEntry) {
          stats.consultations += 1;
        }
        break;
      }
      case "record_payment":
      case "pay_invoice_balance": {
        if (inRangeEntry) {
          const amount = parsePositiveInt(readFirst(entry.entries, "amountXof"), 0);
          stats.paymentsCount += 1;
          stats.revenue += amount;
        }
        break;
      }
      case "quick_pay": {
        if (inRangeEntry) {
          const rawAmount = parsePositiveInt(readFirst(entry.entries, "amountXof"), 0);
          const amount = rawAmount > 0 ? rawAmount : serviceItemsTotal(entry.entries);
          stats.paymentsCount += 1;
          stats.revenue += amount;
        }
        break;
      }
      case "create_invoice": {
        if (inRangeEntry) {
          const total = serviceItemsTotal(entry.entries);
          stats.openInvoices += 1;
          stats.outstanding += total;
        }
        break;
      }
      case "create_expense": {
        if (inRangeEntry) {
          stats.expenses += parsePositiveInt(readFirst(entry.entries, "amountXof"), 0);
        }
        break;
      }
      default:
        break;
    }
  }
  return stats;
}
