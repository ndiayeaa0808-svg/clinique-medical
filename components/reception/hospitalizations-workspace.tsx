"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  ClipboardList,
  CloudOff,
  LogOut,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelHospitalizationFormAction } from "@/lib/actions/hospitalization";
import {
  chargeDescription,
  createLocalUuid,
  estimateAccommodationXof,
  hospitalizationDays,
  isBlankChargeDraft,
  mergeHospitalizationWorkspace,
  nowIso,
  patientDisplayName,
  prepareChargeDrafts,
  snapshotFromWorkspace,
  stayCharges,
  type ChargeDraft,
  type HospitalizationSnapshot,
  type HospitalizationSnapshotCharge,
  type HospitalizationWorkspaceData,
  type LocalStayOverlay,
  type PreparedCharge,
  type WorkspaceCharge,
  type WorkspacePatient,
  type WorkspaceService,
  type WorkspaceStay,
} from "@/lib/hospitalization/workspace";
import {
  deleteHospitalizationOverlay,
  loadHospitalizationOverlays,
  loadHospitalizationWorkspaceCache,
  queueHospitalizationSnapshot,
  saveHospitalizationOverlay,
  saveHospitalizationWorkspaceCache,
} from "@/lib/hospitalization/local-store";
import {
  getServerReachableSnapshot,
  getServerReachableServerSnapshot,
  isEffectivelyOffline,
  probeServerConnectivity,
  subscribeServerReachable,
} from "@/lib/offline/connectivity";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";
import {
  getOfflineQueueSnapshot,
  hydrateOfflineQueue,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";
import { cn } from "@/lib/utils";
import { formatDateTime, formatXof } from "@/lib/utils/format";

const STATUS_LABEL: Record<WorkspaceStay["status"], string> = {
  admitted: "En cours",
  discharged: "Sortie",
  cancelled: "Annulé",
};

const STATUS_CLASS: Record<WorkspaceStay["status"], string> = {
  admitted: "border-primary/30 bg-primary/10 text-primary",
  discharged: "border-border bg-muted text-muted-foreground",
  cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
};

const SELECT_CLASS =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full rounded-md border px-3 py-1 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm disabled:cursor-not-allowed disabled:opacity-50";

function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dateTimeLocalToIso(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

let chargeDraftCounter = 0;

function createChargeDraft(service?: WorkspaceService): ChargeDraft {
  chargeDraftCounter += 1;
  return {
    key: `charge-draft-${chargeDraftCounter}`,
    serviceId: service?.id ?? "",
    label: service?.name ?? "",
    quantity: "1",
    unitPriceXof: service ? String(service.priceXof) : "",
    note: "",
  };
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function patientMatches(patient: WorkspacePatient | null, term: string): boolean {
  if (!patient) {
    return false;
  }
  if (!term) {
    return true;
  }
  return normalizeSearch(
    `${patient.firstName} ${patient.lastName} ${patient.patientNumber} ${patient.phone ?? ""}`,
  ).includes(term);
}

function StatusBadge({ status }: { status: WorkspaceStay["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        STATUS_CLASS[status],
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

type SubmitOutcome = {
  kept: boolean;
  error: string | null;
};

export function HospitalizationsWorkspace({
  initialData,
}: {
  initialData: HospitalizationWorkspaceData;
}) {
  const router = useRouter();
  const [cachedBase, setCachedBase] = useState<HospitalizationWorkspaceData | null>(null);
  const [overlays, setOverlays] = useState<LocalStayOverlay[]>([]);
  const [removedOverlayIds, setRemovedOverlayIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listSearch, setListSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const [showAdmission, setShowAdmission] = useState(false);
  const [patientQuery, setPatientQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [reason, setReason] = useState("");
  const [ward, setWard] = useState("");
  const [dailyRate, setDailyRate] = useState("0");
  const [admittedAtLocal, setAdmittedAtLocal] = useState(() => toDateTimeLocalValue(new Date()));
  const [admissionNotes, setAdmissionNotes] = useState("");
  const [admissionError, setAdmissionError] = useState<string | null>(null);

  const [chargeDrafts, setChargeDrafts] = useState<ChargeDraft[]>(() => [createChargeDraft()]);
  const [chargeError, setChargeError] = useState<string | null>(null);

  const [showDischarge, setShowDischarge] = useState(false);
  const [dischargedAtLocal, setDischargedAtLocal] = useState(() =>
    toDateTimeLocalValue(new Date()),
  );
  const [dischargeReason, setDischargeReason] = useState("");
  const [dischargeNotes, setDischargeNotes] = useState("");
  const [dischargeError, setDischargeError] = useState<string | null>(null);

  const serverReachable = useSyncExternalStore(
    subscribeServerReachable,
    getServerReachableSnapshot,
    getServerReachableServerSnapshot,
  );
  const queueIdsKey = useSyncExternalStore(
    subscribeOfflineQueue,
    () =>
      getOfflineQueueSnapshot()
        .map((entry) => entry.id)
        .sort()
        .join("|"),
    () => "",
  );
  const queueIds = useMemo(() => new Set(queueIdsKey ? queueIdsKey.split("|") : []), [queueIdsKey]);
  const offline = !browserOnline || !serverReachable;
  const base =
    cachedBase && cachedBase.generatedAt > initialData.generatedAt ? cachedBase : initialData;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [cache, storedOverlays] = await Promise.all([
        loadHospitalizationWorkspaceCache(),
        loadHospitalizationOverlays(),
        hydrateOfflineQueue(),
      ]);
      if (cancelled) {
        return;
      }
      if (cache) {
        setCachedBase(cache);
      }
      if (storedOverlays.length > 0) {
        setOverlays(storedOverlays);
      }
      setHydrated(true);
    })().catch(() => {
      if (!cancelled) {
        setHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    void saveHospitalizationWorkspaceCache(base);
  }, [base, hydrated]);

  useEffect(() => {
    const update = () => setBrowserOnline(navigator.onLine);
    update();
    void probeServerConnectivity();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const prunedOverlays = useMemo(() => {
    if (!hydrated || overlays.length === 0) {
      return { remaining: overlays, removedIds: [] as string[] };
    }
    const offlineNow = isEffectivelyOffline();
    const removedIds: string[] = [];
    const remaining = overlays.filter((overlay) => {
      const serverStay = base.stays.find((stay) => stay.id === overlay.snapshot.id);
      const serverCharges = base.charges.filter(
        (charge) => charge.hospitalizationId === overlay.snapshot.id,
      );
      const matches =
        serverStay !== undefined &&
        serverStay.status !== "cancelled" &&
        (overlay.snapshot.status === "discharged"
          ? serverStay.status === "discharged"
          : serverStay.status === "admitted") &&
        overlay.snapshot.charges.every((charge) =>
          serverCharges.some((serverCharge) => serverCharge.id === charge.id),
        );
      if (matches) {
        removedIds.push(overlay.snapshot.id);
        return false;
      }
      const queueAbsent = overlay.queueEntryId !== null && !queueIds.has(overlay.queueEntryId);
      const baseRefreshed =
        overlay.baseGeneratedAt !== null
          ? base.generatedAt !== overlay.baseGeneratedAt
          : Date.parse(base.generatedAt) > overlay.updatedAt;
      const rejected = queueAbsent && !offlineNow && baseRefreshed;
      const staleSynced = overlay.synced && !offlineNow && baseRefreshed;
      if (rejected || staleSynced) {
        removedIds.push(overlay.snapshot.id);
        return false;
      }
      return true;
    });
    return removedIds.length > 0
      ? { remaining, removedIds }
      : { remaining: overlays, removedIds: [] as string[] };
  }, [base, hydrated, queueIds, overlays]);

  if (prunedOverlays.removedIds.length > 0) {
    setOverlays(prunedOverlays.remaining);
    setRemovedOverlayIds(prunedOverlays.removedIds);
  }

  useEffect(() => {
    if (removedOverlayIds.length === 0) {
      return;
    }
    for (const stayId of removedOverlayIds) {
      void deleteHospitalizationOverlay(stayId);
    }
  }, [removedOverlayIds]);

  const mergedResult = useMemo(
    () => mergeHospitalizationWorkspace(base, overlays),
    [base, overlays],
  );
  const data = mergedResult.data;
  const pendingOverlayIds = useMemo(
    () => new Set(mergedResult.pendingOverlayIds),
    [mergedResult.pendingOverlayIds],
  );
  const overlayById = useMemo(
    () => new Map(overlays.map((overlay) => [overlay.snapshot.id, overlay])),
    [overlays],
  );
  const patientById = useMemo(
    () => new Map(data.patients.map((patient) => [patient.id, patient])),
    [data.patients],
  );
  const invoiceById = useMemo(
    () => new Map(data.invoices.map((invoice) => [invoice.id, invoice])),
    [data.invoices],
  );
  const activeStays = useMemo(
    () =>
      data.stays
        .filter((stay) => stay.status === "admitted")
        .sort((a, b) => a.admittedAt.localeCompare(b.admittedAt)),
    [data.stays],
  );
  const historyStays = useMemo(
    () =>
      data.stays
        .filter((stay) => stay.status !== "admitted")
        .sort((a, b) => b.admittedAt.localeCompare(a.admittedAt)),
    [data.stays],
  );
  const selectedStay =
    (selectedId ? data.stays.find((stay) => stay.id === selectedId) : null) ??
    activeStays[0] ??
    historyStays[0] ??
    null;
  const selectedPatient = selectedStay ? (patientById.get(selectedStay.patientId) ?? null) : null;
  const selectedCharges = selectedStay ? stayCharges(data, selectedStay.id) : [];
  const selectedInvoice = selectedStay?.invoiceId
    ? (invoiceById.get(selectedStay.invoiceId) ?? null)
    : null;
  const selectedOverlay =
    selectedStay && pendingOverlayIds.has(selectedStay.id)
      ? (overlayById.get(selectedStay.id) ?? null)
      : null;
  const selectedPending = selectedStay ? pendingOverlayIds.has(selectedStay.id) : false;

  const listTerm = normalizeSearch(listSearch);
  const filteredActiveStays = activeStays.filter((stay) => {
    if (!listTerm) {
      return true;
    }
    const patient = patientById.get(stay.patientId);
    return (
      patientMatches(patient ?? null, listTerm) ||
      normalizeSearch(`${stay.reason} ${stay.ward ?? ""}`).includes(listTerm)
    );
  });
  const filteredHistoryStays = historyStays.filter((stay) => {
    if (!listTerm) {
      return true;
    }
    const patient = patientById.get(stay.patientId);
    return (
      patientMatches(patient ?? null, listTerm) ||
      normalizeSearch(`${stay.reason} ${stay.ward ?? ""}`).includes(listTerm)
    );
  });

  const filteredAdmissionPatients = data.patients
    .filter((patient) => patientMatches(patient, normalizeSearch(patientQuery)))
    .slice(0, 30);
  const admissionPatient = selectedPatientId ? (patientById.get(selectedPatientId) ?? null) : null;
  const admissionPatientActiveStay = selectedPatientId
    ? activeStays.find((stay) => stay.patientId === selectedPatientId)
    : undefined;

  const chargeServices = data.services;
  const chargeDraftCount = chargeDrafts.filter((draft) => !isBlankChargeDraft(draft)).length;
  const chargeDraftTotal = chargeDrafts.reduce((sum, draft) => {
    if (isBlankChargeDraft(draft)) {
      return sum;
    }
    const service = draft.serviceId
      ? chargeServices.find((candidate) => candidate.id === draft.serviceId)
      : undefined;
    const quantity = Number(draft.quantity);
    const unitPrice = service ? service.priceXof : Number(draft.unitPriceXof);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) {
      return sum;
    }
    return sum + Math.max(0, Math.trunc(quantity)) * Math.max(0, Math.trunc(unitPrice));
  }, 0);
  const careTotalXof = selectedCharges.reduce((sum, charge) => sum + charge.lineTotalXof, 0);
  const pendingCount = overlays.filter(
    (overlay) => pendingOverlayIds.has(overlay.snapshot.id) && !overlay.synced,
  ).length;

  async function submitOverlay(
    snapshot: HospitalizationSnapshot,
    patient: WorkspacePatient | null,
  ): Promise<SubmitOutcome> {
    const overlay: LocalStayOverlay = {
      snapshot,
      patient,
      updatedAt: Date.now(),
      baseGeneratedAt: base.generatedAt,
      queueEntryId: null,
      synced: false,
      error: null,
    };
    setOverlays((previous) => [
      ...previous.filter((item) => item.snapshot.id !== snapshot.id),
      overlay,
    ]);
    await saveHospitalizationOverlay(overlay);

    const result = await queueHospitalizationSnapshot(snapshot, {
      syncNow: !isEffectivelyOffline(),
    });

    if (result.ok) {
      const updated: LocalStayOverlay = {
        ...overlay,
        synced: true,
        queueEntryId: null,
        error: null,
      };
      setOverlays((previous) =>
        previous.map((item) => (item.snapshot.id === snapshot.id ? updated : item)),
      );
      await saveHospitalizationOverlay(updated);
      notifyOfflineDataRefreshed();
      router.refresh();
      return { kept: true, error: null };
    }

    if (result.queued) {
      const updated: LocalStayOverlay = {
        ...overlay,
        synced: false,
        queueEntryId: result.queueEntryId,
        error: result.error,
      };
      setOverlays((previous) =>
        previous.map((item) => (item.snapshot.id === snapshot.id ? updated : item)),
      );
      await saveHospitalizationOverlay(updated);
      return { kept: true, error: result.error };
    }

    setOverlays((previous) => previous.filter((item) => item.snapshot.id !== snapshot.id));
    await deleteHospitalizationOverlay(snapshot.id);
    return { kept: false, error: result.error };
  }

  function openAdmission() {
    setShowAdmission(true);
    setPatientQuery("");
    setSelectedPatientId("");
    setReason("");
    setWard("");
    setDailyRate("0");
    setAdmittedAtLocal(toDateTimeLocalValue(new Date()));
    setAdmissionNotes("");
    setAdmissionError(null);
  }

  async function handleAdmissionSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdmissionError(null);
    if (!admissionPatient) {
      setAdmissionError("Sélectionnez un patient.");
      return;
    }
    if (admissionPatientActiveStay) {
      setAdmissionError("Ce patient a déjà une hospitalisation en cours.");
      return;
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setAdmissionError("Le motif d'hospitalisation est requis (3 caractères minimum).");
      return;
    }
    if (trimmedReason.length > 300) {
      setAdmissionError("Motif trop long (300 caractères max).");
      return;
    }
    const rate = Number(dailyRate || "0");
    if (!Number.isInteger(rate) || rate < 0 || rate > 10_000_000) {
      setAdmissionError("Tarif journalier invalide.");
      return;
    }
    const admittedIso = dateTimeLocalToIso(admittedAtLocal) ?? nowIso();
    if (admissionNotes.trim().length > 1000) {
      setAdmissionError("Notes trop longues (1000 caractères max).");
      return;
    }
    const snapshot: HospitalizationSnapshot = {
      id: createLocalUuid(),
      patientId: admissionPatient.id,
      reason: trimmedReason,
      ward: ward.trim() ? ward.trim() : null,
      dailyRateXof: rate,
      admittedAt: admittedIso,
      notes: admissionNotes.trim() ? admissionNotes.trim() : null,
      status: "admitted",
      dischargedAt: null,
      dischargeReason: null,
      dischargeNotes: null,
      accommodationItemId: createLocalUuid(),
      charges: [],
    };
    setBusy("admission");
    try {
      const outcome = await submitOverlay(snapshot, admissionPatient);
      if (!outcome.kept) {
        setAdmissionError(outcome.error ?? "Admission impossible.");
        toast.error("Admission impossible", { description: outcome.error ?? undefined });
        return;
      }
      setSelectedId(snapshot.id);
      setShowAdmission(false);
      if (outcome.error) {
        toast.info("Admission enregistrée localement", {
          description: "Elle sera synchronisée dès que le serveur sera joignable.",
        });
      } else {
        toast.success("Patient admis en hospitalisation");
      }
    } finally {
      setBusy(null);
    }
  }

  function baseSnapshotForStay(
    stay: WorkspaceStay,
    charges: readonly WorkspaceCharge[],
  ): HospitalizationSnapshot {
    const existingOverlay = overlayById.get(stay.id);
    if (existingOverlay) {
      return existingOverlay.snapshot;
    }
    return snapshotFromWorkspace(stay, charges, {
      accommodationItemId: createLocalUuid(),
    });
  }

  async function addCharges(prepared: PreparedCharge[]): Promise<boolean> {
    if (!selectedStay || selectedStay.status !== "admitted" || prepared.length === 0) {
      return false;
    }
    const baseSnapshot = baseSnapshotForStay(selectedStay, selectedCharges);
    const chargedAt = nowIso();
    const charges: HospitalizationSnapshotCharge[] = prepared.map((item) => ({
      id: createLocalUuid(),
      serviceId: item.serviceId,
      label: item.label,
      note: item.note,
      unitPriceXof: item.unitPriceXof,
      quantity: item.quantity,
      chargedAt,
    }));
    const snapshot: HospitalizationSnapshot = {
      ...baseSnapshot,
      status: "admitted",
      dischargedAt: null,
      dischargeReason: null,
      dischargeNotes: null,
      charges: [...baseSnapshot.charges, ...charges],
    };
    setBusy("charge");
    try {
      const outcome = await submitOverlay(
        snapshot,
        patientById.get(selectedStay.patientId) ?? null,
      );
      if (!outcome.kept) {
        setChargeError(outcome.error ?? "Acte refusé.");
        toast.error("Actes non enregistrés", { description: outcome.error ?? undefined });
        return false;
      }
      setChargeError(null);
      const plural = charges.length > 1 ? "s" : "";
      if (outcome.error) {
        toast.info(`${charges.length} acte${plural} enregistré${plural} localement`, {
          description: "Synchronisation automatique dès que possible.",
        });
      } else {
        toast.success(`${charges.length} acte${plural} ajouté${plural} au séjour`);
      }
      return true;
    } finally {
      setBusy(null);
    }
  }

  function handleQuickCharge(service: WorkspaceService) {
    setChargeError(null);
    setChargeDrafts((previous) => {
      const filled = previous.filter((draft) => !isBlankChargeDraft(draft));
      if (filled.length >= 30) {
        return previous;
      }
      return [...filled, createChargeDraft(service)];
    });
  }

  function updateChargeDraft(key: string, patch: Partial<ChargeDraft>) {
    setChargeDrafts((previous) =>
      previous.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  function handleChargeServiceChange(key: string, serviceId: string) {
    const service = chargeServices.find((candidate) => candidate.id === serviceId) ?? null;
    updateChargeDraft(key, {
      serviceId,
      label: service ? service.name : "",
      unitPriceXof: service ? String(service.priceXof) : "",
    });
  }

  function addEmptyChargeDraft() {
    setChargeError(null);
    setChargeDrafts((previous) => {
      const filled = previous.filter((draft) => !isBlankChargeDraft(draft));
      if (filled.length >= 30) {
        return previous;
      }
      return [...filled, createChargeDraft()];
    });
  }

  function removeChargeDraft(key: string) {
    setChargeDrafts((previous) =>
      previous.length <= 1 ? previous : previous.filter((draft) => draft.key !== key),
    );
  }

  async function handleChargeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChargeError(null);
    if (!selectedStay || selectedStay.status !== "admitted") {
      return;
    }
    const prepared = prepareChargeDrafts(chargeDrafts, chargeServices);
    if (!prepared.ok) {
      setChargeError(prepared.error);
      return;
    }
    const saved = await addCharges(prepared.items);
    if (saved) {
      setChargeDrafts([createChargeDraft()]);
    }
  }

  function openDischarge() {
    setShowDischarge(true);
    setDischargedAtLocal(toDateTimeLocalValue(new Date()));
    setDischargeReason("");
    setDischargeNotes("");
    setDischargeError(null);
  }

  const dischargePreview = (() => {
    if (!selectedStay) {
      return { valid: false, iso: null as string | null, days: 1, accommodationXof: 0 };
    }
    const iso = dateTimeLocalToIso(dischargedAtLocal);
    if (!iso || Date.parse(iso) < Date.parse(selectedStay.admittedAt)) {
      return { valid: false, iso, days: 1, accommodationXof: 0 };
    }
    const days = hospitalizationDays(selectedStay.admittedAt, iso);
    return {
      valid: true,
      iso,
      days,
      accommodationXof: estimateAccommodationXof(
        selectedStay.admittedAt,
        iso,
        selectedStay.dailyRateXof,
      ),
    };
  })();

  async function handleDischargeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDischargeError(null);
    if (!selectedStay || selectedStay.status !== "admitted") {
      return;
    }
    if (!dischargePreview.valid || !dischargePreview.iso) {
      setDischargeError("Date de sortie invalide (elle doit suivre l'admission).");
      return;
    }
    if (dischargeReason.trim().length > 300) {
      setDischargeError("Motif de sortie trop long (300 caractères max).");
      return;
    }
    if (dischargeNotes.trim().length > 1000) {
      setDischargeError("Notes trop longues (1000 caractères max).");
      return;
    }
    const baseSnapshot = baseSnapshotForStay(selectedStay, selectedCharges);
    const snapshot: HospitalizationSnapshot = {
      ...baseSnapshot,
      status: "discharged",
      dischargedAt: dischargePreview.iso,
      dischargeReason: dischargeReason.trim() ? dischargeReason.trim() : null,
      dischargeNotes: dischargeNotes.trim() ? dischargeNotes.trim() : null,
      accommodationItemId: baseSnapshot.accommodationItemId ?? createLocalUuid(),
    };
    setBusy("discharge");
    try {
      const outcome = await submitOverlay(
        snapshot,
        patientById.get(selectedStay.patientId) ?? null,
      );
      if (!outcome.kept) {
        setDischargeError(outcome.error ?? "Sortie impossible.");
        toast.error("Sortie non enregistrée", { description: outcome.error ?? undefined });
        return;
      }
      setShowDischarge(false);
      if (outcome.error) {
        toast.info("Sortie enregistrée localement", {
          description: "Elle sera synchronisée automatiquement.",
        });
      } else {
        toast.success("Sortie enregistrée");
      }
    } finally {
      setBusy(null);
    }
  }

  function selectStay(stayId: string) {
    setSelectedId(stayId);
    setShowDischarge(false);
    setDischargeError(null);
    setChargeError(null);
    setChargeDrafts([createChargeDraft()]);
  }

  const selectedIsHistory = selectedStay ? selectedStay.status !== "admitted" : false;
  const canCancelSelected = Boolean(
    selectedStay &&
    selectedStay.status === "admitted" &&
    selectedStay.invoiceId &&
    selectedInvoice &&
    !selectedInvoice.id.startsWith("local:") &&
    selectedInvoice.amountPaidXof <= 0 &&
    data.canCancel &&
    !selectedPending,
  );

  return (
    <div className="grid gap-4">
      {offline ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-medium text-amber-900 dark:text-amber-300">Mode hors connexion</p>
            <p className="text-muted-foreground text-xs">
              Admissions, actes et sorties restent disponibles : ils sont enregistrés sur cet
              appareil puis synchronisés automatiquement.
            </p>
          </div>
        </div>
      ) : pendingCount > 0 ? (
        <div className="border-primary/30 bg-primary/5 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <RefreshCw className="text-primary size-4 shrink-0" />
          <span>
            {pendingCount} séjour{pendingCount > 1 ? "s" : ""} en attente de synchronisation.
          </span>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Séjours en cours</p>
            <p className="text-2xl font-semibold">{activeStays.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Restant à encaisser</p>
            <p className="text-2xl font-semibold">
              {formatXof(
                activeStays.reduce(
                  (sum, stay) =>
                    sum + (stay.invoiceId ? (invoiceById.get(stay.invoiceId)?.balanceXof ?? 0) : 0),
                  0,
                ),
              )}
            </p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Patients concernés</p>
            <p className="text-2xl font-semibold">
              {new Set(activeStays.map((stay) => stay.patientId)).size}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid gap-1">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BedDouble className="text-primary size-4" />
                    Séjours en cours
                  </CardTitle>
                  <CardDescription>
                    Sélectionnez un patient pour ajouter des actes ou enregistrer la sortie.
                  </CardDescription>
                </div>
                {data.canManage ? (
                  <Button size="sm" onClick={openAdmission} disabled={busy !== null}>
                    <Plus className="size-4" />
                    Nouvelle admission
                  </Button>
                ) : null}
              </div>
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                <Input
                  value={listSearch}
                  onChange={(event) => setListSearch(event.target.value)}
                  placeholder="Rechercher un patient, un motif, un service…"
                  className="pl-8"
                  aria-label="Rechercher un séjour"
                />
              </div>
            </CardHeader>
            <CardContent className="grid gap-3">
              {showAdmission ? (
                <form
                  onSubmit={handleAdmissionSubmit}
                  className="bg-muted/30 grid gap-3 rounded-lg border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <UserRound className="text-primary size-4" />
                      Admettre un patient
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowAdmission(false)}
                    >
                      Fermer
                    </Button>
                  </div>

                  <div className="grid gap-1">
                    <Label htmlFor="hospitalization-patient-search">Patient</Label>
                    <Input
                      id="hospitalization-patient-search"
                      value={patientQuery}
                      onChange={(event) => setPatientQuery(event.target.value)}
                      placeholder="Nom, numéro de dossier ou téléphone"
                      autoComplete="off"
                    />
                    {admissionPatient ? (
                      <p className="text-xs font-medium">
                        Sélectionné : {admissionPatient.firstName} {admissionPatient.lastName} ·{" "}
                        {admissionPatient.patientNumber}
                        {admissionPatientActiveStay ? (
                          <span className="text-destructive ml-2">(déjà hospitalisé)</span>
                        ) : null}
                      </p>
                    ) : null}
                    <div className="bg-background max-h-44 overflow-y-auto rounded-md border">
                      {filteredAdmissionPatients.length === 0 ? (
                        <p className="text-muted-foreground p-3 text-xs">
                          Aucun patient trouvé dans le cache local.
                        </p>
                      ) : (
                        <ul className="divide-y">
                          {filteredAdmissionPatients.map((patient) => {
                            const isActive = activeStays.some(
                              (stay) => stay.patientId === patient.id,
                            );
                            const isSelected = patient.id === selectedPatientId;
                            return (
                              <li key={patient.id}>
                                <button
                                  type="button"
                                  disabled={isActive || busy !== null}
                                  onClick={() => setSelectedPatientId(patient.id)}
                                  className={cn(
                                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                                    isSelected ? "bg-primary/10" : "hover:bg-muted/60",
                                  )}
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate font-medium">
                                      {patient.firstName} {patient.lastName}
                                    </span>
                                    <span className="text-muted-foreground block text-xs">
                                      {patient.patientNumber}
                                      {patient.phone ? ` · ${patient.phone}` : ""}
                                    </span>
                                  </span>
                                  {isActive ? (
                                    <span className="text-muted-foreground shrink-0 text-[11px]">
                                      En cours
                                    </span>
                                  ) : isSelected ? (
                                    <span className="text-primary shrink-0 text-[11px] font-medium">
                                      Sélectionné
                                    </span>
                                  ) : null}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-1">
                    <Label htmlFor="hospitalization-reason">Motif d&apos;hospitalisation</Label>
                    <Input
                      id="hospitalization-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={300}
                      required
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="grid gap-1">
                      <Label htmlFor="hospitalization-ward">Service / chambre</Label>
                      <Input
                        id="hospitalization-ward"
                        value={ward}
                        onChange={(event) => setWard(event.target.value)}
                        maxLength={120}
                        placeholder="Optionnel"
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="hospitalization-rate">Tarif journalier (FCFA)</Label>
                      <Input
                        id="hospitalization-rate"
                        type="number"
                        min={0}
                        max={10000000}
                        step={500}
                        value={dailyRate}
                        onChange={(event) => setDailyRate(event.target.value)}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="hospitalization-admitted-at">Date d&apos;admission</Label>
                      <Input
                        id="hospitalization-admitted-at"
                        type="datetime-local"
                        value={admittedAtLocal}
                        onChange={(event) => setAdmittedAtLocal(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="hospitalization-notes">Notes (optionnel)</Label>
                    <Textarea
                      id="hospitalization-notes"
                      value={admissionNotes}
                      onChange={(event) => setAdmissionNotes(event.target.value)}
                      rows={2}
                      maxLength={1000}
                    />
                  </div>
                  {admissionError ? (
                    <p className="text-destructive text-sm">{admissionError}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" size="sm" disabled={busy !== null}>
                      {busy === "admission" ? "Admission…" : "Admettre le patient"}
                    </Button>
                    <span className="text-muted-foreground text-[11px]">
                      Une facture provisoire est créée automatiquement.
                    </span>
                  </div>
                </form>
              ) : null}

              {filteredActiveStays.length === 0 ? (
                <div className="bg-muted/40 rounded-lg border border-dashed p-5 text-center">
                  <p className="text-sm font-medium">Aucune hospitalisation en cours.</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Utilisez « Nouvelle admission » pour hospitaliser un patient.
                  </p>
                </div>
              ) : (
                <ul className="grid gap-2">
                  {filteredActiveStays.map((stay) => {
                    const patient = patientById.get(stay.patientId) ?? null;
                    const invoice = stay.invoiceId
                      ? (invoiceById.get(stay.invoiceId) ?? null)
                      : null;
                    const overlay = pendingOverlayIds.has(stay.id)
                      ? overlayById.get(stay.id)
                      : undefined;
                    const isSelected = selectedStay?.id === stay.id;
                    const days = hospitalizationDays(stay.admittedAt, nowIso());
                    return (
                      <li key={stay.id}>
                        <button
                          type="button"
                          onClick={() => selectStay(stay.id)}
                          className={cn(
                            "grid w-full gap-1.5 rounded-lg border p-3 text-left transition-colors",
                            isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/40",
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {patientDisplayName(patient)}
                              </span>
                              <span className="text-muted-foreground block text-xs">
                                {patient?.patientNumber ?? "—"} · Admis le{" "}
                                {formatDateTime(stay.admittedAt)}
                                {stay.ward ? ` · ${stay.ward}` : ""}
                              </span>
                            </span>
                            <StatusBadge status={stay.status} />
                          </div>
                          <p className="text-muted-foreground line-clamp-1 text-xs">
                            {stay.reason}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs">
                              Jour {days} · Reste{" "}
                              <span className="font-medium">
                                {formatXof(invoice?.balanceXof ?? 0)}
                              </span>
                            </span>
                            {overlay ? (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                  overlay.synced
                                    ? "border-success/30 bg-success/10 text-success"
                                    : "border-amber-500/40 bg-amber-500/10 text-amber-700",
                                )}
                              >
                                {overlay.synced ? "Synchronisé" : "En attente de synchro"}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historique des séjours</CardTitle>
              <CardDescription>Sorties et séjours annulés.</CardDescription>
            </CardHeader>
            <CardContent>
              {filteredHistoryStays.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun séjour clôturé pour l&apos;instant.
                </p>
              ) : (
                <ul className="divide-y">
                  {filteredHistoryStays.slice(0, 30).map((stay) => {
                    const patient = patientById.get(stay.patientId) ?? null;
                    const isSelected = selectedStay?.id === stay.id;
                    return (
                      <li key={stay.id}>
                        <button
                          type="button"
                          onClick={() => selectStay(stay.id)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors",
                            isSelected ? "bg-primary/5" : "hover:bg-muted/40",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">
                              {patientDisplayName(patient)}
                            </span>
                            <span className="text-muted-foreground block truncate text-xs">
                              {formatDateTime(stay.admittedAt)}
                              {stay.dischargedAt
                                ? ` → ${formatDateTime(stay.dischargedAt)}`
                                : ""} · {stay.reason}
                            </span>
                          </span>
                          <StatusBadge status={stay.status} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4">
          {!selectedStay ? (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-sm font-medium">Aucun séjour sélectionné</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Sélectionnez un patient ou créez une nouvelle admission.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="grid gap-0.5">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      {patientDisplayName(selectedPatient)}
                      <StatusBadge status={selectedStay.status} />
                    </CardTitle>
                    <CardDescription>
                      {selectedPatient?.patientNumber ?? "—"}
                      {selectedPatient?.phone ? ` · ${selectedPatient.phone}` : ""} · Admis le{" "}
                      {formatDateTime(selectedStay.admittedAt)}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/reception/patients/${selectedStay.patientId}`}>
                        <UserRound className="size-4" />
                        Dossier
                      </Link>
                    </Button>
                    {selectedInvoice && !selectedInvoice.id.startsWith("local:") ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reception/factures/${selectedInvoice.id}`}>
                          <ReceiptText className="size-4" />
                          Facture
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </div>
                {selectedOverlay ? (
                  <p
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 text-xs",
                      selectedOverlay.synced
                        ? "border-success/30 bg-success/10 text-success"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700",
                    )}
                  >
                    {selectedOverlay.synced
                      ? "Modifications synchronisées — actualisation de l'affichage serveur."
                      : "Modifications enregistrées sur cet appareil, en attente de synchronisation."}
                    {selectedOverlay.error ? ` Dernier essai : ${selectedOverlay.error}` : ""}
                  </p>
                ) : null}
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="bg-muted/40 grid gap-0.5 rounded-md border p-2.5">
                    <span className="text-muted-foreground text-[11px]">Motif</span>
                    <span className="text-sm">{selectedStay.reason}</span>
                    {selectedStay.notes ? (
                      <span className="text-muted-foreground mt-1 text-xs whitespace-pre-line">
                        {selectedStay.notes}
                      </span>
                    ) : null}
                  </div>
                  <div className="bg-muted/40 grid gap-1 rounded-md border p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground text-[11px]">Tarif journalier</span>
                      <span className="text-sm font-medium">
                        {formatXof(selectedStay.dailyRateXof)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground text-[11px]">
                        {selectedStay.ward ? "Service / chambre" : "Durée"}
                      </span>
                      <span className="text-sm font-medium">
                        {selectedStay.ward ?? ""}
                        {selectedStay.ward ? " · " : ""}
                        {selectedStay.status === "admitted"
                          ? `${hospitalizationDays(selectedStay.admittedAt, nowIso())} jour(s)`
                          : selectedStay.dischargedAt
                            ? `${hospitalizationDays(selectedStay.admittedAt, selectedStay.dischargedAt)} jour(s)`
                            : "—"}
                      </span>
                    </div>
                    {selectedStay.status === "discharged" ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-muted-foreground text-[11px]">Sortie</span>
                        <span className="text-sm font-medium">
                          {selectedStay.dischargedAt
                            ? formatDateTime(selectedStay.dischargedAt)
                            : "—"}
                        </span>
                      </div>
                    ) : null}
                    {selectedStay.status === "cancelled" && selectedStay.cancelledAt ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-muted-foreground text-[11px]">Annulé le</span>
                        <span className="text-sm font-medium">
                          {formatDateTime(selectedStay.cancelledAt)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {selectedStay.dischargeReason ? (
                  <p className="text-muted-foreground text-xs">
                    Motif de sortie : {selectedStay.dischargeReason}
                  </p>
                ) : null}

                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="bg-muted/40 rounded-md border p-2.5">
                    <p className="text-muted-foreground text-[11px]">Actes de soins</p>
                    <p className="text-sm font-semibold">{formatXof(careTotalXof)}</p>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">
                      {selectedCharges.length} acte{selectedCharges.length > 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="bg-muted/40 rounded-md border p-2.5">
                    <p className="text-muted-foreground text-[11px]">
                      {selectedStay.status === "admitted" ? "Hébergement estimé" : "Total facture"}
                    </p>
                    <p className="text-sm font-semibold">
                      {formatXof(
                        selectedStay.status === "admitted"
                          ? estimateAccommodationXof(
                              selectedStay.admittedAt,
                              nowIso(),
                              selectedStay.dailyRateXof,
                            )
                          : (selectedInvoice?.totalXof ?? 0),
                      )}
                    </p>
                    {selectedStay.status === "admitted" && selectedInvoice ? (
                      <p className="text-muted-foreground mt-0.5 text-[11px]">
                        Facture actuelle {formatXof(selectedInvoice.totalXof)}
                      </p>
                    ) : null}
                  </div>
                  <div className="bg-muted/40 rounded-md border p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <p className="text-muted-foreground text-[11px]">Reste à encaisser</p>
                      {selectedInvoice ? (
                        <InvoiceStatusBadge status={selectedInvoice.status} />
                      ) : null}
                    </div>
                    <p className="text-sm font-semibold">
                      {formatXof(selectedInvoice?.balanceXof ?? 0)}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">
                      Payé {formatXof(selectedInvoice?.amountPaidXof ?? 0)}
                      {selectedInvoice ? ` · ${selectedInvoice.invoiceNumber}` : ""}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <ClipboardList className="text-primary size-4" />
                    Actes facturés ({selectedCharges.length})
                  </span>
                  {selectedCharges.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      Aucun acte ajouté pour l&apos;instant.
                      {selectedStay.dailyRateXof === 0
                        ? " Définissez un tarif journalier pour facturer l'hébergement à la sortie."
                        : ""}
                    </p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {selectedCharges.map((charge) => (
                        <li
                          key={charge.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5"
                        >
                          <div className="grid min-w-0 gap-0.5">
                            <span className="truncate text-sm font-medium">
                              {chargeDescription(charge)}
                            </span>
                            <span className="text-muted-foreground text-xs">
                              {charge.quantity} × {formatXof(charge.unitPriceXof)} ·{" "}
                              {formatDateTime(charge.chargedAt)}
                            </span>
                          </div>
                          <span className="text-sm font-medium">
                            {formatXof(charge.lineTotalXof)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {data.canManage && selectedStay.status === "admitted" && !selectedIsHistory ? (
                  <div className="grid gap-3 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">Ajouter des actes</span>
                      <span className="text-muted-foreground text-[11px]">
                        Préparez plusieurs actes puis validez-les en une fois.
                      </span>
                    </div>
                    {chargeServices.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        Aucun acte de soin actif dans le catalogue.
                      </p>
                    ) : (
                      <div className="grid gap-1.5">
                        <span className="text-muted-foreground text-xs">
                          Ajout rapide depuis le catalogue
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {chargeServices.slice(0, 18).map((service) => (
                            <Button
                              key={service.id}
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={() => handleQuickCharge(service)}
                              title={`Ajouter ${service.name} à la liste (${formatXof(service.priceXof)})`}
                            >
                              <Plus className="size-3.5" />
                              {service.name}
                              <span className="text-muted-foreground text-[11px]">
                                {formatXof(service.priceXof)}
                              </span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                    <form onSubmit={handleChargeSubmit} className="grid gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          Actes à ajouter ({chargeDraftCount})
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={addEmptyChargeDraft}
                          disabled={busy !== null || chargeDrafts.length >= 30}
                        >
                          <Plus className="size-3.5" />
                          Ajouter une ligne
                        </Button>
                      </div>
                      {chargeDrafts.map((draft, index) => {
                        const service = draft.serviceId
                          ? (chargeServices.find((candidate) => candidate.id === draft.serviceId) ??
                            null)
                          : null;
                        const quantity = Number(draft.quantity);
                        const unitPrice = service ? service.priceXof : Number(draft.unitPriceXof);
                        const lineTotal =
                          Number.isFinite(quantity) && Number.isFinite(unitPrice)
                            ? Math.max(0, Math.trunc(quantity)) * Math.max(0, Math.trunc(unitPrice))
                            : 0;

                        return (
                          <div
                            key={draft.key}
                            className="bg-muted/30 grid gap-2 rounded-lg border p-2.5"
                          >
                            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_auto] sm:items-end">
                              <div className="grid gap-1">
                                <Label htmlFor={`charge-service-${draft.key}`}>
                                  Acte {index + 1}
                                </Label>
                                <select
                                  id={`charge-service-${draft.key}`}
                                  value={draft.serviceId}
                                  onChange={(event) =>
                                    handleChargeServiceChange(draft.key, event.target.value)
                                  }
                                  className={SELECT_CLASS}
                                >
                                  <option value="">Montant libre</option>
                                  {chargeServices.map((candidate) => (
                                    <option key={candidate.id} value={candidate.id}>
                                      {candidate.name} — {formatXof(candidate.priceXof)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="grid gap-1">
                                <Label htmlFor={`charge-quantity-${draft.key}`}>Qté</Label>
                                <Input
                                  id={`charge-quantity-${draft.key}`}
                                  type="number"
                                  min={1}
                                  max={100}
                                  step={1}
                                  value={draft.quantity}
                                  onChange={(event) =>
                                    updateChargeDraft(draft.key, {
                                      quantity: event.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="grid gap-1">
                                <Label htmlFor={`charge-price-${draft.key}`}>
                                  {service ? "Prix unitaire" : "Montant unitaire"}
                                </Label>
                                {service ? (
                                  <Input
                                    id={`charge-price-${draft.key}`}
                                    value={formatXof(service.priceXof)}
                                    readOnly
                                    disabled
                                    tabIndex={-1}
                                  />
                                ) : (
                                  <Input
                                    id={`charge-price-${draft.key}`}
                                    type="number"
                                    min={0}
                                    max={10000000}
                                    step={100}
                                    placeholder="FCFA"
                                    value={draft.unitPriceXof}
                                    onChange={(event) =>
                                      updateChargeDraft(draft.key, {
                                        unitPriceXof: event.target.value,
                                      })
                                    }
                                  />
                                )}
                              </div>
                              <div className="flex items-end justify-between gap-2 sm:flex-col sm:items-end">
                                <span className="text-sm font-medium tabular-nums">
                                  {formatXof(lineTotal)}
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => removeChargeDraft(draft.key)}
                                  disabled={chargeDrafts.length <= 1 || busy !== null}
                                  aria-label={`Retirer l'acte ${index + 1}`}
                                  className="text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </div>
                            {!service ? (
                              <div className="grid gap-1">
                                <Label htmlFor={`charge-label-${draft.key}`}>
                                  Libellé de l&apos;acte
                                </Label>
                                <Input
                                  id={`charge-label-${draft.key}`}
                                  value={draft.label}
                                  onChange={(event) =>
                                    updateChargeDraft(draft.key, { label: event.target.value })
                                  }
                                  maxLength={200}
                                  placeholder="Ex. : pansement, oxygène…"
                                />
                              </div>
                            ) : null}
                            <div className="grid gap-1">
                              <Label htmlFor={`charge-note-${draft.key}`}>Note (optionnel)</Label>
                              <Input
                                id={`charge-note-${draft.key}`}
                                value={draft.note}
                                onChange={(event) =>
                                  updateChargeDraft(draft.key, { note: event.target.value })
                                }
                                maxLength={300}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {chargeError ? (
                        <p className="text-destructive text-sm">{chargeError}</p>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-muted-foreground text-xs">
                          Total à ajouter :{" "}
                          <strong className="text-foreground">{formatXof(chargeDraftTotal)}</strong>
                        </span>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            busy !== null ||
                            chargeDrafts.every((draft) => isBlankChargeDraft(draft))
                          }
                        >
                          {busy === "charge"
                            ? "Ajout…"
                            : chargeDraftCount > 1
                              ? `Ajouter les ${chargeDraftCount} actes`
                              : "Ajouter l'acte"}
                        </Button>
                      </div>
                    </form>
                  </div>
                ) : null}

                {data.canManage && selectedStay.status === "admitted" ? (
                  <div className="grid gap-2 rounded-lg border p-3">
                    {showDischarge ? (
                      <form onSubmit={handleDischargeSubmit} className="grid gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-medium">
                            <LogOut className="text-primary size-4" />
                            Sortie du patient
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setShowDischarge(false)}
                          >
                            Fermer
                          </Button>
                        </div>
                        <div className="bg-muted/40 grid gap-1 rounded-md border p-2.5 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-muted-foreground text-xs">
                              Jours d&apos;hospitalisation (jours calendaires, min. 1)
                            </span>
                            <span className="font-medium">{dischargePreview.days} jour(s)</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-muted-foreground text-xs">Hébergement</span>
                            <span className="font-medium">
                              {dischargePreview.days} × {formatXof(selectedStay.dailyRateXof)} ={" "}
                              {formatXof(dischargePreview.accommodationXof)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-1">
                            <span className="text-muted-foreground text-xs">
                              Total estimé (actes + hébergement)
                            </span>
                            <span className="font-semibold">
                              {formatXof(careTotalXof + dischargePreview.accommodationXof)}
                            </span>
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="grid gap-1">
                            <Label htmlFor="discharge-at">Date et heure de sortie</Label>
                            <Input
                              id="discharge-at"
                              type="datetime-local"
                              value={dischargedAtLocal}
                              onChange={(event) => setDischargedAtLocal(event.target.value)}
                              required
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label htmlFor="discharge-reason">Motif de sortie (optionnel)</Label>
                            <Input
                              id="discharge-reason"
                              value={dischargeReason}
                              onChange={(event) => setDischargeReason(event.target.value)}
                              maxLength={300}
                              placeholder="Ex. : amélioration clinique"
                            />
                          </div>
                        </div>
                        <div className="grid gap-1">
                          <Label htmlFor="discharge-notes">Notes de sortie (optionnel)</Label>
                          <Textarea
                            id="discharge-notes"
                            value={dischargeNotes}
                            onChange={(event) => setDischargeNotes(event.target.value)}
                            rows={2}
                            maxLength={1000}
                          />
                        </div>
                        {dischargeError ? (
                          <p className="text-destructive text-sm">{dischargeError}</p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="submit" size="sm" disabled={busy !== null}>
                            {busy === "discharge" ? "Sortie…" : "Valider la sortie"}
                          </Button>
                          <span className="text-muted-foreground text-[11px]">
                            L&apos;hébergement est ajouté à la facture du séjour.
                          </span>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="grid gap-0.5">
                          <span className="text-sm font-medium">Fin d&apos;hospitalisation</span>
                          <span className="text-muted-foreground text-xs">
                            Facture l&apos;hébergement en jours calendaires puis clôture le séjour.
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={openDischarge}
                          disabled={busy !== null}
                        >
                          <LogOut className="size-4" />
                          Enregistrer la sortie
                        </Button>
                      </div>
                    )}
                  </div>
                ) : null}

                {selectedStay.status === "admitted" && data.canCancel ? (
                  <div className="border-destructive/30 grid gap-2 rounded-lg border p-3">
                    <span className="text-sm font-medium">Annulation du séjour</span>
                    {selectedPending || selectedInvoice?.id.startsWith("local:") ? (
                      <p className="text-muted-foreground text-xs">
                        L&apos;annulation sera disponible après synchronisation du séjour.
                      </p>
                    ) : offline ? (
                      <p className="text-muted-foreground text-xs">
                        L&apos;annulation nécessite une connexion (vérification du code PIN).
                      </p>
                    ) : selectedInvoice && selectedInvoice.amountPaidXof > 0 ? (
                      <p className="text-muted-foreground text-xs">
                        Des paiements ont déjà été encaissés : remboursez-les depuis la facture
                        avant de pouvoir annuler le séjour.
                      </p>
                    ) : canCancelSelected ? (
                      <details>
                        <summary className="text-destructive cursor-pointer text-sm">
                          Annuler ce séjour et sa facture provisoire
                        </summary>
                        <form action={cancelHospitalizationFormAction} className="mt-3 grid gap-3">
                          <input type="hidden" name="patientId" value={selectedStay.patientId} />
                          <input type="hidden" name="hospitalizationId" value={selectedStay.id} />
                          <input
                            type="hidden"
                            name="redirectTo"
                            value="/reception/hospitalisations?sejour=annule"
                          />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="grid gap-1">
                              <Label htmlFor="cancel-reason">Motif (optionnel)</Label>
                              <Input id="cancel-reason" name="reason" maxLength={300} />
                            </div>
                            <div className="grid gap-1">
                              <Label htmlFor="cancel-pin">Code PIN</Label>
                              <Input
                                id="cancel-pin"
                                name="pin"
                                type="password"
                                inputMode="numeric"
                                autoComplete="off"
                                minLength={4}
                                maxLength={6}
                                pattern="\d{4,6}"
                                required
                              />
                            </div>
                          </div>
                          <div>
                            <ConfirmSubmitButton
                              size="sm"
                              variant="destructive"
                              message="Annuler ce séjour et sa facture provisoire ?"
                              pendingLabel="Annulation…"
                            >
                              Annuler le séjour
                            </ConfirmSubmitButton>
                          </div>
                        </form>
                      </details>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          {selectedStay?.status === "discharged" && !selectedPending ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Wallet className="text-primary size-4" />
                  Encaissement
                </CardTitle>
                <CardDescription>
                  Le règlement et les reçus se gèrent depuis la facture du séjour.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selectedInvoice && !selectedInvoice.id.startsWith("local:") ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/reception/factures/${selectedInvoice.id}`}>
                      <ReceiptText className="size-4" />
                      Ouvrir la facture {selectedInvoice.invoiceNumber}
                    </Link>
                  </Button>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Facture en cours de synchronisation.
                  </p>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
