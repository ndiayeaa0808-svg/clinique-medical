import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorLabRequests } from "@/lib/services/doctor";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Analyses",
};

export default async function DoctorLabRequestsPage() {
  await requirePermission("lab_requests.view");
  const doctor = await getCurrentDoctor();
  const requests = doctor ? await getDoctorLabRequests(doctor.id) : [];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ClipboardList className="text-primary size-5" />
          Demandes d&apos;analyses
        </h1>
        <p className="text-muted-foreground text-sm">
          Vos demandes d&apos;examens récentes, imprimables au format A4.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique</CardTitle>
          <CardDescription>
            {requests.length} demande{requests.length > 1 ? "s" : ""} sur les 50 dernières.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune demande. Émettez-en depuis une consultation finalisée.
            </p>
          ) : (
            <ul className="divide-y">
              {requests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid gap-0.5">
                    <span className="text-sm font-medium">
                      {request.request_number}
                      {request.priority === "urgent" ? (
                        <span className="text-destructive"> · Urgent</span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {request.patient
                        ? `${request.patient.first_name} ${request.patient.last_name} · ${request.patient.patient_number}`
                        : "Patient"}{" "}
                      · {formatDateTime(request.requested_at)}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/medecin/analyses/${request.id}`}>
                      <Printer className="size-4" />
                      Voir / imprimer
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
