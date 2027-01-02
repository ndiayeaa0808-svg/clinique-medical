import type { HospitalizationStatus, InvoiceStatus } from "@/types/database";

export type WorkspaceStay = {
  id: string;
  patientId: string;
  invoiceId: string | null;
  admittedAt: string;
  dischargedAt: string | null;
  status: HospitalizationStatus;
  ward: string | null;
  dailyRateXof: number;
  reason: string;
  notes: string | null;
  dischargeReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
};

export type WorkspaceCharge = {
  id: string;
  hospitalizationId: string;
  invoiceId: string | null;
  serviceId: string | null;
  label: string;
  note: string | null;
  quantity: number;
  unitPriceXof: number;
  lineTotalXof: number;
  chargedAt: string;
};

export type WorkspaceInvoice = {
  id: string;
  invoiceNumber: string;
  patientId: string;
  status: InvoiceStatus;
  subtotalXof: number;
  discountXof: number;
  totalXof: number;
  amountPaidXof: number;
  balanceXof: number;
  issuedAt: string;
};

export type WorkspacePatient = {
  id: string;
  firstName: string;
  lastName: string;
  patientNumber: string;
  phone: string | null;
};

export type WorkspaceService = {
  id: string;
  name: string;
  priceXof: number;
  category: string;
};

export type HospitalizationWorkspaceData = {
  stays: WorkspaceStay[];
  charges: WorkspaceCharge[];
  invoices: WorkspaceInvoice[];
  patients: WorkspacePatient[];
  services: WorkspaceService[];
  canManage: boolean;
  canCancel: boolean;
  generatedAt: string;
};

export type ChargeDraft = {
  key: string;
  serviceId: string;
  label: string;
  quantity: string;
  unitPriceXof: string;
  note: string;
};

export type PreparedCharge = {
  serviceId: string | null;
  label: string;
  note: string | null;
  quantity: number;
  unitPriceXof: number;
};

export type HospitalizationSnapshotCharge = {
  id: string;
  serviceId: string | null;
  label: string;
  note: string | null;
  unitPriceXof: number;
  quantity: number;
  chargedAt: string;
};

export function isBlankChargeDraft(draft: ChargeDraft): boolean {
  return (
    !draft.serviceId && !draft.label.trim() && !draft.unitPriceXof.trim() && !draft.note.trim()
  );
}

export function prepareChargeDrafts(
  drafts: readonly ChargeDraft[],
  services: readonly WorkspaceService[],
): { ok: true; items: PreparedCharge[] } | { ok: false; error: string } {
  const items: PreparedCharge[] = [];

  for (const draft of drafts) {
    if (isBlankChargeDraft(draft)) {
      continue;
    }

    const quantity = Number(draft.quantity.trim() || "1");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return { ok: false, error: "Quantité invalide (1 à 100)." };
    }

    const note = draft.note.trim() ? draft.note.trim() : null;
    if (note && note.length > 300) {
      return { ok: false, error: "Note trop longue (300 caractères max)." };
    }

    if (draft.serviceId) {
      const service = services.find((candidate) => candidate.id === draft.serviceId);
      if (!service) {
        return { ok: false, error: "Prestation introuvable dans le catalogue." };
      }
      items.push({
        serviceId: service.id,
        label: service.name,
        note,
        quantity,
        unitPriceXof: service.priceXof,
      });
      continue;
    }

    const label = draft.label.trim();
    if (label.length < 2) {
      return { ok: false, error: "Libellé de l'acte requis (2 caractères minimum)." };
    }
    if (label.length > 200) {
      return { ok: false, error: "Libellé de l'acte trop long (200 caractères max)." };
    }

    const unitPriceXof = Number(draft.unitPriceXof.trim() || "0");
    if (!Number.isInteger(unitPriceXof) || unitPriceXof < 0 || unitPriceXof > 10_000_000) {
      return { ok: false, error: "Montant d'acte invalide." };
    }

    items.push({
      serviceId: null,
      label,
      note,
      quantity,
      unitPriceXof,
    });
  }

  if (items.length === 0) {
    return { ok: false, error: "Ajoutez au moins un acte." };
  }
  if (items.length > 30) {
    return { ok: false, error: "Sélectionnez au maximum 30 actes." };
  }

  return { ok: true, items };
}

export type HospitalizationSnapshot = {
  id: string;
  patientId: string;
  reason: string;
  ward: string | null;
  dailyRateXof: number;
  admittedAt: string;
  notes: string | null;
  status: "admitted" | "discharged";
  dischargedAt: string | null;
  dischargeReason: string | null;
  dischargeNotes: string | null;
  accommodationItemId: string | null;
  charges: HospitalizationSnapshotCharge[];
};

export type LocalStayOverlay = {
  snapshot: HospitalizationSnapshot;
  patient: WorkspacePatient | null;
  updatedAt: number;
  baseGeneratedAt: string | null;
  queueEntryId: string | null;
  synced: boolean;
  error: string | null;
};

const DAY_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Dakar",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dayKeyInDakar(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return DAY_KEY_FORMATTER.format(date);
}

export function hospitalizationDays(admittedAt: string, dischargedAt: string): number {
  const start = dayKeyInDakar(admittedAt);
  const end = dayKeyInDakar(dischargedAt);
  if (!start || !end) {
    return 1;
  }
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const startDay = Date.UTC(sy, sm - 1, sd);
  const endDay = Date.UTC(ey, em - 1, ed);
  const diff = Math.round((endDay - startDay) / 86_400_000);
  return Math.min(3650, Math.max(1, diff));
}

export function estimateAccommodationXof(
  admittedAt: string,
  dischargedAt: string,
  dailyRateXof: number,
): number {
  if (dailyRateXof <= 0) {
    return 0;
  }
  return hospitalizationDays(admittedAt, dischargedAt) * dailyRateXof;
}

export function createLocalUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function chargeDescription(charge: Pick<WorkspaceCharge, "label" | "note">): string {
  const label = charge.label.trim();
  const note = charge.note?.trim();
  return note ? `${label} — ${note}` : label;
}

export function chargeLineTotal(
  charge: Pick<WorkspaceCharge, "quantity" | "unitPriceXof">,
): number {
  return Math.max(0, Math.round(charge.quantity * charge.unitPriceXof));
}

export function isAccommodationCharge(item: {
  description: string;
  service_id: string | null;
  hospitalization_kind?: string | null;
}): boolean {
  if (item.hospitalization_kind === "accommodation") {
    return true;
  }
  if (item.hospitalization_kind === "care") {
    return false;
  }
  return item.service_id === null && /^hebergement hospitalier/i.test(item.description.trim());
}

export function patientDisplayName(
  patient: Pick<WorkspacePatient, "firstName" | "lastName"> | null | undefined,
): string {
  if (!patient) {
    return "Patient introuvable";
  }
  return `${patient.firstName} ${patient.lastName}`.trim();
}

export function stayCharges(
  data: Pick<HospitalizationWorkspaceData, "charges">,
  stayId: string,
): WorkspaceCharge[] {
  return data.charges
    .filter((charge) => charge.hospitalizationId === stayId)
    .sort((a, b) => a.chargedAt.localeCompare(b.chargedAt));
}

export function snapshotFromWorkspace(
  stay: WorkspaceStay,
  charges: readonly WorkspaceCharge[],
  options: {
    status?: "admitted" | "discharged";
    dischargedAt?: string | null;
    dischargeReason?: string | null;
    dischargeNotes?: string | null;
    accommodationItemId?: string | null;
  } = {},
): HospitalizationSnapshot {
  const status = options.status ?? (stay.status === "discharged" ? "discharged" : "admitted");
  return {
    id: stay.id,
    patientId: stay.patientId,
    reason: stay.reason,
    ward: stay.ward,
    dailyRateXof: stay.dailyRateXof,
    admittedAt: stay.admittedAt,
    notes: stay.notes,
    status,
    dischargedAt:
      status === "discharged" ? (options.dischargedAt ?? stay.dischargedAt ?? nowIso()) : null,
    dischargeReason:
      status === "discharged" ? (options.dischargeReason ?? stay.dischargeReason ?? null) : null,
    dischargeNotes: status === "discharged" ? (options.dischargeNotes ?? null) : null,
    accommodationItemId: options.accommodationItemId ?? null,
    charges: charges
      .filter((charge) => charge.hospitalizationId === stay.id)
      .map((charge) => ({
        id: charge.id,
        serviceId: charge.serviceId,
        label: charge.label,
        note: charge.note,
        unitPriceXof: charge.unitPriceXof,
        quantity: charge.quantity,
        chargedAt: charge.chargedAt,
      })),
  };
}

export function snapshotMatchesServer(
  snapshot: HospitalizationSnapshot,
  stay: WorkspaceStay | undefined,
  charges: readonly WorkspaceCharge[],
): boolean {
  if (!stay) {
    return false;
  }
  if (stay.status === "cancelled") {
    return false;
  }
  if (snapshot.status === "discharged") {
    if (stay.status !== "discharged") {
      return false;
    }
  } else if (stay.status !== "admitted") {
    return false;
  }
  const serverIds = new Set(
    charges.filter((charge) => charge.hospitalizationId === stay.id).map((charge) => charge.id),
  );
  for (const charge of snapshot.charges) {
    if (!serverIds.has(charge.id)) {
      return false;
    }
  }
  return true;
}

type LocalInvoiceDraft = {
  invoice: WorkspaceInvoice;
  provisional: boolean;
};

function buildInvoiceForOverlay(
  stay: WorkspaceStay,
  overlay: LocalStayOverlay,
  existingInvoice: WorkspaceInvoice | undefined,
): LocalInvoiceDraft {
  const careTotal = overlay.snapshot.charges.reduce(
    (sum, charge) => sum + Math.max(0, Math.round(charge.quantity * charge.unitPriceXof)),
    0,
  );
  const accommodationXof =
    overlay.snapshot.status === "discharged"
      ? estimateAccommodationXof(
          overlay.snapshot.admittedAt,
          overlay.snapshot.dischargedAt ?? stay.admittedAt,
          overlay.snapshot.dailyRateXof,
        )
      : 0;
  const discount = existingInvoice?.discountXof ?? 0;
  const subtotal = careTotal + accommodationXof;
  const total = Math.max(0, subtotal - discount);
  const paid = existingInvoice?.amountPaidXof ?? 0;
  const balance = Math.max(0, total - paid);
  const status: InvoiceStatus = paid <= 0 ? "unpaid" : paid >= total ? "paid" : "partially_paid";
  if (existingInvoice) {
    return {
      provisional: false,
      invoice: {
        ...existingInvoice,
        subtotalXof: subtotal,
        totalXof: total,
        balanceXof: balance,
        status,
      },
    };
  }
  return {
    provisional: true,
    invoice: {
      id: `local:${stay.id}`,
      invoiceNumber: "En attente de synchronisation",
      patientId: stay.patientId,
      status,
      subtotalXof: subtotal,
      discountXof: 0,
      totalXof: total,
      amountPaidXof: 0,
      balanceXof: total,
      issuedAt: stay.admittedAt,
    },
  };
}

/**
 * Fusionne les données serveur (ou cache) avec les séjours locaux en attente de
 * synchronisation. Les overlays déjà reflétés par le serveur sont ignorés.
 */
export function mergeHospitalizationWorkspace(
  base: HospitalizationWorkspaceData,
  overlays: readonly LocalStayOverlay[],
): { data: HospitalizationWorkspaceData; pendingOverlayIds: string[] } {
  if (overlays.length === 0) {
    return { data: base, pendingOverlayIds: [] };
  }

  const stays = base.stays.map((stay) => ({ ...stay }));
  const charges = base.charges.map((charge) => ({ ...charge }));
  const invoices = base.invoices.map((invoice) => ({ ...invoice }));
  const patients = base.patients.map((patient) => ({ ...patient }));
  const stayIndex = new Map(stays.map((stay, index) => [stay.id, index]));
  const invoiceIndex = new Map(invoices.map((invoice, index) => [invoice.id, index]));
  const patientIds = new Set(patients.map((patient) => patient.id));
  const pendingOverlayIds: string[] = [];

  const sortedOverlays = [...overlays].sort((a, b) => a.updatedAt - b.updatedAt);
  for (const overlay of sortedOverlays) {
    const snapshot = overlay.snapshot;
    const existingStay = stays[stayIndex.get(snapshot.id) ?? -1];
    if (snapshotMatchesServer(snapshot, existingStay, charges)) {
      continue;
    }
    pendingOverlayIds.push(snapshot.id);

    if (!patientIds.has(snapshot.patientId) && overlay.patient) {
      patients.push({ ...overlay.patient });
      patientIds.add(snapshot.patientId);
    }

    let localStay: WorkspaceStay;
    if (existingStay) {
      Object.assign(existingStay, {
        status: snapshot.status,
        dischargedAt: snapshot.status === "discharged" ? snapshot.dischargedAt : null,
        dischargeReason: snapshot.status === "discharged" ? snapshot.dischargeReason : null,
        notes: snapshot.dischargeNotes ?? existingStay.notes,
      });
      localStay = existingStay;
    } else {
      localStay = {
        id: snapshot.id,
        patientId: snapshot.patientId,
        invoiceId: null,
        admittedAt: snapshot.admittedAt,
        dischargedAt: snapshot.status === "discharged" ? snapshot.dischargedAt : null,
        status: snapshot.status,
        ward: snapshot.ward,
        dailyRateXof: snapshot.dailyRateXof,
        reason: snapshot.reason,
        notes: snapshot.dischargeNotes ?? snapshot.notes,
        dischargeReason: snapshot.status === "discharged" ? snapshot.dischargeReason : null,
        cancelledAt: null,
        createdAt: snapshot.admittedAt,
      };
      stays.push(localStay);
      stayIndex.set(localStay.id, stays.length - 1);
    }

    for (let index = charges.length - 1; index >= 0; index -= 1) {
      if (charges[index].hospitalizationId === snapshot.id) {
        charges.splice(index, 1);
      }
    }
    for (const charge of snapshot.charges) {
      charges.push({
        id: charge.id,
        hospitalizationId: snapshot.id,
        invoiceId: localStay.invoiceId,
        serviceId: charge.serviceId,
        label: charge.label,
        note: charge.note,
        quantity: charge.quantity,
        unitPriceXof: charge.unitPriceXof,
        lineTotalXof: Math.max(0, Math.round(charge.quantity * charge.unitPriceXof)),
        chargedAt: charge.chargedAt,
      });
    }

    const existingInvoice = localStay.invoiceId
      ? invoices[invoiceIndex.get(localStay.invoiceId) ?? -1]
      : undefined;
    const built = buildInvoiceForOverlay(localStay, overlay, existingInvoice);
    if (existingInvoice) {
      invoices[invoiceIndex.get(existingInvoice.id) ?? -1] = built.invoice;
    } else {
      localStay.invoiceId = built.invoice.id;
      invoices.push(built.invoice);
      invoiceIndex.set(built.invoice.id, invoices.length - 1);
      for (const charge of charges) {
        if (charge.hospitalizationId === snapshot.id) {
          charge.invoiceId = built.invoice.id;
        }
      }
    }
  }

  return {
    data: { ...base, stays, charges, invoices, patients },
    pendingOverlayIds,
  };
}
