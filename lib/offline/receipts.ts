import { getOfflineClinicLogo } from "@/lib/offline/clinic-logo";
import { todayInDakar } from "@/lib/utils/format";

const COUNTER_KEY = "clinique-medicale:offline-receipt-counter:v1";
const RECEIPTS_KEY = "clinique-medicale:offline-receipts:v1";
const MAX_STORED_RECEIPTS = 100;

export const OFFLINE_RECEIPT_PREFIX = "R";

export type OfflineReceiptItem = {
  label: string;
  quantity: number;
  amountXof: number;
};

export type OfflineReceiptDraft = {
  patientName: string;
  patientNumber?: string | null;
  invoiceNumber?: string | null;
  doctorName?: string | null;
  clinicName?: string | null;
  logoUrl?: string | null;
  items?: OfflineReceiptItem[];
  totalXof?: number | null;
  balanceBeforeXof?: number | null;
  amountXof: number;
  method?: string | null;
  reference?: string | null;
  notes?: string | null;
};

export type OfflineReceipt = {
  id: string;
  number: string;
  patientName: string;
  patientNumber: string | null;
  invoiceNumber: string | null;
  doctorName: string | null;
  clinicName: string | null;
  logoUrl?: string | null;
  items: OfflineReceiptItem[];
  totalXof: number | null;
  balanceBeforeXof: number;
  amountXof: number;
  method: string;
  reference: string | null;
  notes: string | null;
  createdAt: string;
  receiptDate: string;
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

function nextReceiptNumber(receiptDate: string): string {
  const current = readCounter();
  const count = current.date === receiptDate ? current.count + 1 : 1;
  writeCounter({ date: receiptDate, count });
  return `${OFFLINE_RECEIPT_PREFIX}-${String(count).padStart(3, "0")}`;
}

function newReceiptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

function finiteAmount(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.trunc(value));
}

export function listOfflineReceipts(): OfflineReceipt[] {
  if (!canUseStorage()) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECEIPTS_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineReceipt[]) : [];
  } catch {
    return [];
  }
}

function storeOfflineReceipt(receipt: OfflineReceipt) {
  if (!canUseStorage()) {
    return;
  }
  try {
    const receipts = [...listOfflineReceipts(), receipt].slice(-MAX_STORED_RECEIPTS);
    window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(receipts));
  } catch {
    // Le reçu reste imprimable même si l'historique local est saturé.
  }
}

export function buildOfflineReceiptDraft(
  formData: FormData,
  base: OfflineReceiptDraft,
): OfflineReceiptDraft | null {
  const rawAmount = formData.get("amountXof");
  const amount =
    rawAmount === null || String(rawAmount).trim() === ""
      ? base.amountXof
      : Number(String(rawAmount).trim());
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const rawMethod = formData.get("method") ?? formData.get("paymentMethod");
  const method = cleanText(rawMethod !== null ? String(rawMethod) : null) ?? base.method ?? "cash";

  const readOptional = (key: string, fallback: string | null | undefined) => {
    const value = formData.get(key);
    if (value === null) {
      return cleanText(fallback);
    }
    return cleanText(String(value));
  };

  return {
    ...base,
    amountXof: Math.trunc(amount),
    method,
    reference: readOptional("reference", base.reference),
    notes: readOptional("notes", base.notes),
  };
}

export function createOfflineReceipt(
  draft: OfflineReceiptDraft,
  queueEntryId: string | null = null,
): OfflineReceipt {
  const now = new Date();
  const receiptDate = todayInDakar();
  const amountXof = Math.max(1, Math.trunc(draft.amountXof));
  const items = (draft.items ?? [])
    .map((item) => ({
      label: item.label.trim(),
      quantity: Math.max(1, Math.trunc(item.quantity)),
      amountXof: Math.max(0, Math.trunc(item.amountXof)),
    }))
    .filter((item) => item.label.length > 0);
  const totalXof = finiteAmount(draft.totalXof);
  const balanceBeforeXof =
    finiteAmount(draft.balanceBeforeXof) ?? finiteAmount(totalXof) ?? amountXof;

  const receipt: OfflineReceipt = {
    id: newReceiptId(),
    number: nextReceiptNumber(receiptDate),
    patientName: draft.patientName.trim() || "Patient",
    patientNumber: cleanText(draft.patientNumber),
    invoiceNumber: cleanText(draft.invoiceNumber),
    doctorName: cleanText(draft.doctorName),
    clinicName: cleanText(draft.clinicName),
    logoUrl: getOfflineClinicLogo(draft.logoUrl),
    items,
    totalXof,
    balanceBeforeXof,
    amountXof,
    method: cleanText(draft.method) ?? "cash",
    reference: cleanText(draft.reference),
    notes: cleanText(draft.notes),
    createdAt: now.toISOString(),
    receiptDate,
    queueEntryId,
  };
  storeOfflineReceipt(receipt);
  return receipt;
}
