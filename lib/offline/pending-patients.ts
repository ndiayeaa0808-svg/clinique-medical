import type { OfflineQueueRecord } from "@/lib/offline/pending-stats";

export type PendingOfflinePatientStatus = "pending" | "syncing" | "blocked";

export type PendingOfflinePatientSource = "check_in" | "create";

export type PendingOfflinePatient = {
  id: string;
  queueEntryId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  patientType: string | null;
  source: PendingOfflinePatientSource;
  status: PendingOfflinePatientStatus;
  error: string | null;
  createdAt: number;
};

function readFirst(entries: readonly [string, string][], key: string): string | null {
  for (const [entryKey, value] of entries) {
    if (entryKey === key) {
      return value;
    }
  }
  return null;
}

function clean(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function resolveStatus(entry: OfflineQueueRecord): PendingOfflinePatientStatus {
  if (entry.status === "blocked") {
    return "blocked";
  }
  if (entry.status === "syncing") {
    return "syncing";
  }
  return "pending";
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Liste les patients créés depuis la réception (guichet ou nouveau dossier)
 * encore en attente de synchronisation, afin de les afficher immédiatement
 * dans la liste des patients même hors connexion.
 */
export function listPendingOfflinePatients(
  queueEntries: readonly OfflineQueueRecord[],
): PendingOfflinePatient[] {
  const patients: PendingOfflinePatient[] = [];

  for (const entry of queueEntries) {
    if (entry.operation !== "guichet_check_in" && entry.operation !== "create_patient") {
      continue;
    }

    const firstName = clean(readFirst(entry.entries, "firstName")) ?? "";
    const lastName = clean(readFirst(entry.entries, "lastName")) ?? "";
    const fullName = [firstName, lastName].filter(Boolean).join(" ") || "Patient sans nom";

    patients.push({
      id: entry.id,
      queueEntryId: entry.id,
      firstName,
      lastName,
      fullName,
      phone: clean(readFirst(entry.entries, "phone")),
      email: clean(readFirst(entry.entries, "email")),
      patientType: clean(readFirst(entry.entries, "patientType")),
      source: entry.operation === "guichet_check_in" ? "check_in" : "create",
      status: resolveStatus(entry),
      error: entry.lastError ?? null,
      createdAt: entry.createdAt,
    });
  }

  return patients.sort((a, b) => b.createdAt - a.createdAt);
}

export function pendingPatientMatchesTerm(patient: PendingOfflinePatient, term: string): boolean {
  const normalizedTerm = normalize(term);
  if (!normalizedTerm) {
    return true;
  }
  return normalize([patient.fullName, patient.phone ?? "", patient.email ?? ""].join(" ")).includes(
    normalizedTerm,
  );
}

export function filterPendingOfflinePatients(
  patients: readonly PendingOfflinePatient[],
  term: string,
): PendingOfflinePatient[] {
  if (!term.trim()) {
    return [...patients];
  }
  return patients.filter((patient) => pendingPatientMatchesTerm(patient, term));
}
