"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  filterPendingOfflinePatients,
  listPendingOfflinePatients,
  type PendingOfflinePatientStatus,
} from "@/lib/offline/pending-patients";
import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/utils/format";

export type ReceptionPatientListItem = {
  id: string;
  first_name: string;
  last_name: string;
  patient_number: string;
  phone: string | null;
  email: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<PendingOfflinePatientStatus, string> = {
  pending: "Hors ligne",
  syncing: "Synchronisation…",
  blocked: "Conflit",
};

const STATUS_CLASS: Record<PendingOfflinePatientStatus, string> = {
  pending: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  syncing: "border-sky-500/30 bg-sky-500/10 text-sky-700",
  blocked: "border-rose-500/30 bg-rose-500/10 text-rose-700",
};

export function PatientsResults({
  patients,
  term,
}: {
  patients: ReceptionPatientListItem[];
  term: string;
}) {
  const queue = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const allPending = useMemo(() => listPendingOfflinePatients(queue), [queue]);
  const pending = useMemo(() => filterPendingOfflinePatients(allPending, term), [allPending, term]);
  const total = patients.length + pending.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {term ? `Résultats pour « ${term} »` : "Derniers patients"}
        </CardTitle>
        <CardDescription>
          {total} dossier{total > 1 ? "s" : ""}
          {pending.length > 0
            ? ` · dont ${pending.length} enregistré${pending.length > 1 ? "s" : ""} hors ligne`
            : ""}
          .
        </CardDescription>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm font-medium">Aucun patient trouvé.</p>
            <p className="text-muted-foreground mt-1 text-xs">
              Vérifiez l&apos;orthographe ou créez un nouveau dossier.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {pending.map((patient) => (
              <li key={`offline-${patient.id}`} className="py-3 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {patient.fullName}
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                          STATUS_CLASS[patient.status],
                        )}
                        title="Ce patient sera ajouté à la liste officielle après synchronisation."
                      >
                        {patient.status === "syncing" ? (
                          <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <CloudOff className="size-3" aria-hidden="true" />
                        )}
                        {STATUS_LABEL[patient.status]}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Dossier créé hors ligne
                      {patient.phone ? ` · ${patient.phone}` : ""}
                      {patient.email ? ` · ${patient.email}` : ""}
                    </span>
                    {patient.error ? (
                      <span className="text-xs text-rose-700">{patient.error}</span>
                    ) : null}
                  </div>
                  <span className="text-muted-foreground text-xs">
                    Créé le {formatDateTime(new Date(patient.createdAt))}
                  </span>
                </div>
              </li>
            ))}
            {patients.map((patient) => (
              <li key={patient.id}>
                <Link
                  href={`/reception/patients/${patient.id}`}
                  className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3 transition-colors"
                >
                  <div className="grid gap-0.5">
                    <span className="text-sm font-medium">
                      {patient.first_name} {patient.last_name}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {patient.patient_number}
                      {patient.phone ? ` · ${patient.phone}` : ""}
                      {patient.email ? ` · ${patient.email}` : ""}
                    </span>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    Créé le {formatDate(patient.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
