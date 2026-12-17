import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getClinicLabRequests, parseLabExams } from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Analyses",
};

export default async function ReceptionLabRequestsPage() {
  await requirePermission("lab_requests.view");
  const requests = await getClinicLabRequests();
  const pendingResults = requests.filter(
    (request) =>
      request.status === "requested" ||
      request.status === "collected" ||
      request.status === "in_progress",
  ).length;
  const available = requests.filter(
    (request) => request.status === "results_available" || request.status === "validated",
  ).length;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ClipboardList className="text-primary size-5" />
          Demandes d&apos;analyses
        </h1>
        <p className="text-muted-foreground text-sm">
          Demandes transmises par les médecins : impression, suivi des prélèvements et résultats.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-xs">Demandes récentes</p>
            <p className="text-2xl font-semibold">{requests.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-xs">En attente de résultats</p>
            <p className="text-2xl font-semibold">{pendingResults}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-xs">Résultats disponibles / validés</p>
            <p className="text-2xl font-semibold">{available}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dernières demandes</CardTitle>
          <CardDescription>
            {requests.length} demande{requests.length > 1 ? "s" : ""} sur les 100 dernières. Les
            brouillons des médecins ne sont pas affichés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune demande d&apos;analyses.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les demandes transmises par les médecins apparaîtront ici.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {requests.map((request) => {
                const exams = parseLabExams(request.exams);
                return (
                  <li
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {request.request_number}
                        {request.priority === "urgent" ? (
                          <span className="text-destructive text-xs font-semibold uppercase">
                            Urgent
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            LAB_REQUEST_STATUS_CLASS[request.status],
                          )}
                        >
                          {LAB_REQUEST_STATUS_LABEL[request.status]}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {request.patient
                          ? `${request.patient.first_name} ${request.patient.last_name} · ${request.patient.patient_number}`
                          : "Patient"}{" "}
                        · {formatDateTime(request.requested_at)}
                      </span>
                      {exams.length > 0 ? (
                        <span className="text-muted-foreground truncate text-xs">
                          {exams.map((exam) => exam.name).join(", ")}
                        </span>
                      ) : null}
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/reception/analyses/${request.id}`}>Ouvrir</Link>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
