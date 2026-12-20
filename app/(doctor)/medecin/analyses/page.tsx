import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";

import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
} from "@/lib/consultations/status";
import {
  getCurrentDoctor,
  getDoctorLabRequests,
  parseLabExams,
} from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Analyses",
};

export default async function DoctorLabRequestsPage() {
  const session = await requirePermission("lab_requests.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Demandes d'analyses"
        description="Suivez les demandes de la clinique : prélèvement, résultats du laboratoire et validation."
        icon={ClipboardList}
      />
    );
  }

  const requests = await getDoctorLabRequests(doctor.id);
  const drafts = requests.filter((request) => request.status === "draft").length;
  const available = requests.filter(
    (request) => request.status === "results_available" || request.status === "validated",
  ).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ClipboardList className="text-primary size-5" />
            Demandes d&apos;analyses
          </h1>
          <p className="text-muted-foreground text-sm">
            Suivez les demandes de la clinique : prélèvement, résultats du laboratoire et validation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.permissions.includes("lab_requests.create") ? (
            <Button asChild size="sm">
              <Link href="/medecin/analyses/nouvelle">
                <Plus className="size-4" />
                Nouvelle analyse
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/consultations">Depuis une consultation</Link>
          </Button>
        </div>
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
            <p className="text-muted-foreground text-xs">Brouillons à transmettre</p>
            <p className="text-2xl font-semibold">{drafts}</p>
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
          <CardTitle className="text-base">Historique</CardTitle>
          <CardDescription>
            {requests.length} demande{requests.length > 1 ? "s" : ""} sur les 100 dernières.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune demande pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Utilisez « Nouvelle analyse » pour créer une demande pour un patient.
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
                      <Link href={`/medecin/analyses/${request.id}`}>
                        {request.status === "draft" ? "Reprendre" : "Ouvrir"}
                      </Link>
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
