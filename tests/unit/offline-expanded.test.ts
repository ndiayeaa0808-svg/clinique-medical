import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  enqueueOfflineFileUpload,
  flushOfflineUploads,
  getPendingOfflineUploadCount,
  wipeOfflineUploads,
} from "@/lib/offline/files";
import {
  getSyncJournal,
  resetSyncJournal,
  setSyncFinished,
  setSyncStarted,
} from "@/lib/offline/journal";
import {
  isOfflineOperation,
  OFFLINE_OPERATION_LABELS,
  OFFLINE_OPERATIONS,
  OFFLINE_RECEPTION_OPERATION_LABELS,
} from "@/lib/offline/operations";
import {
  clearOfflineQueue,
  enqueueOfflineReceptionAction,
  getPendingOfflineQueueCount,
  refreshOfflineQueueFromStorage,
} from "@/lib/offline/queue";
import { clearOfflineScope, getOfflineScopeKey, setOfflineScope } from "@/lib/offline/scope";

const LEGACY_RECEPTION_OPERATIONS = [
  "issue_queue_ticket",
  "set_queue_status",
  "complete_queue_ticket",
  "guichet_check_in",
  "create_patient",
  "book_appointment",
  "update_appointment_status",
  "quick_pay",
  "create_invoice",
  "pay_invoice_balance",
  "record_payment",
  "cancel_invoice",
  "update_invoice",
  "cancel_cash_receipt",
  "archive_patient",
  "log_appointment_reminder",
  "record_lab_results",
  "update_lab_request_status",
  "admit_hospitalization",
  "add_hospitalization_charge",
  "discharge_hospitalization",
  "cancel_hospitalization",
];

describe("catalogue d'opérations hors ligne étendu", () => {
  it("conserve les 22 opérations historiques de la réception", () => {
    for (const operation of LEGACY_RECEPTION_OPERATIONS) {
      expect(isOfflineOperation(operation)).toBe(true);
      expect(OFFLINE_OPERATION_LABELS[operation as keyof typeof OFFLINE_OPERATION_LABELS]).toBeTruthy();
    }
  });

  it("couvre les espaces médecin, laboratoire et administration", () => {
    const expected = [
      "save_consultation",
      "finalize_consultation",
      "issue_prescription",
      "submit_lab_request",
      "create_expense",
      "update_clinic_settings",
      "set_user_role",
      "decide_leave",
      "sync_hospitalization",
    ];
    for (const operation of expected) {
      expect(isOfflineOperation(operation)).toBe(true);
    }
    expect(OFFLINE_RECEPTION_OPERATION_LABELS).toBe(OFFLINE_OPERATION_LABELS);
  });

  it("refuse les opérations inconnues ou réservées au réseau", () => {
    expect(isOfflineOperation("set_clinic_pin")).toBe(false);
    expect(isOfflineOperation("create_user")).toBe(false);
    expect(isOfflineOperation(42)).toBe(false);
    expect(new Set(OFFLINE_OPERATIONS).size).toBe(OFFLINE_OPERATIONS.length);
  });
});

describe("périmètre de session hors ligne", () => {
  afterEach(() => {
    clearOfflineScope();
    window.localStorage.clear();
  });

  it("persiste et efface le périmètre utilisateur/clinique", () => {
    setOfflineScope({
      userId: "user-1",
      clinicId: "clinic-a",
      role: "admin",
      fullName: "Awa Diop",
      permissions: ["patients.view"],
    });
    expect(getOfflineScopeKey()).toBe("user-1:clinic-a");
    clearOfflineScope();
    expect(getOfflineScopeKey()).toBeNull();
  });
});

describe("journal de synchronisation", () => {
  afterEach(() => {
    resetSyncJournal();
  });

  it("enregistre les compteurs et la dernière erreur", () => {
    setSyncStarted();
    expect(getSyncJournal().syncing).toBe(true);
    setSyncFinished({ synced: 2, rejected: 1, errors: ["Patient introuvable"], pending: 1 });
    const journal = getSyncJournal();
    expect(journal.syncing).toBe(false);
    expect(journal.lastSyncedCount).toBe(2);
    expect(journal.lastRejectedCount).toBe(1);
    expect(journal.totalSynced).toBe(2);
    expect(journal.lastError).toBe("Patient introuvable");
  });
});

describe("file d'envoi de fichiers hors ligne", () => {
  beforeEach(() => {
    setOfflineScope({
      userId: "doctor-1",
      clinicId: "clinic-a",
      role: "doctor",
      fullName: "Dr Test",
      permissions: [],
    });
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await wipeOfflineUploads();
    clearOfflineScope();
  });

  it("met un fichier en file puis le synchronise", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(init?.body instanceof FormData).toBe(true);
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    const queued = await enqueueOfflineFileUpload({
      label: "Compte rendu d'analyses",
      endpoint: "/api/lab-requests/lab-1/result",
      fields: [],
      file: new File(["contenu pdf"], "resultat.pdf", { type: "application/pdf" }),
    });
    expect("error" in queued).toBe(false);
    expect(getPendingOfflineUploadCount()).toBe(1);

    const summary = await flushOfflineUploads({ force: true });
    expect(summary.uploaded).toBe(1);
    expect(getPendingOfflineUploadCount()).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/lab-requests/lab-1/result",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("conserve le fichier en cas d'échec réseau pour un nouvel essai", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    await enqueueOfflineFileUpload({
      label: "Document du dossier patient",
      endpoint: "/api/documents/upload",
      fields: [["patientId", "patient-1"]],
      file: new File(["scan"], "scan.png", { type: "image/png" }),
    });

    const summary = await flushOfflineUploads({ force: true });
    expect(summary.uploaded).toBe(0);
    expect(summary.pending).toBe(1);
    expect(getPendingOfflineUploadCount()).toBe(1);
  });

  it("conserve un fichier si la session est expirée (401)", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ ok: false, message: "Session expirée." }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await enqueueOfflineFileUpload({
      label: "Document du dossier patient",
      endpoint: "/api/documents/upload",
      fields: [["patientId", "patient-1"]],
      file: new File(["scan"], "scan.png", { type: "image/png" }),
    });

    const summary = await flushOfflineUploads({ force: true });
    expect(summary.uploaded).toBe(0);
    expect(summary.pending).toBe(1);
    expect(summary.errors[0]).toContain("Session expirée");
    expect(getPendingOfflineUploadCount()).toBe(1);
  });

  it("retire un fichier refusé définitivement (403)", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ ok: false, message: "Accès refusé." }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await enqueueOfflineFileUpload({
      label: "Document du dossier patient",
      endpoint: "/api/documents/upload",
      fields: [["patientId", "patient-1"]],
      file: new File(["scan"], "scan.png", { type: "image/png" }),
    });

    const summary = await flushOfflineUploads({ force: true });
    expect(summary.uploaded).toBe(0);
    expect(summary.failed).toBe(1);
    expect(summary.pending).toBe(0);
    expect(getPendingOfflineUploadCount()).toBe(0);
  });

  it("refuse un fichier vide", async () => {
    const result = await enqueueOfflineFileUpload({
      label: "Vide",
      endpoint: "/api/documents/upload",
      fields: [],
      file: new File([], "vide.pdf", { type: "application/pdf" }),
    });
    expect(result).toEqual({ error: "Fichier vide." });
  });
});

describe("enregistrement d'opérations étendues dans la file", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearOfflineScope();
    clearOfflineQueue();
    refreshOfflineQueueFromStorage();
  });

  it("accepte une action médecin avec sa clé de périmètre", () => {
    setOfflineScope({
      userId: "doctor-1",
      clinicId: "clinic-a",
      role: "doctor",
      fullName: "Dr Test",
      permissions: [],
    });
    const entry = enqueueOfflineReceptionAction({
      operation: "save_consultation",
      entries: [["consultationId", "c-1"]],
      label: OFFLINE_OPERATION_LABELS.save_consultation,
    });
    expect(getPendingOfflineQueueCount()).toBe(1);
    expect(entry.operation).toBe("save_consultation");
  });
});
