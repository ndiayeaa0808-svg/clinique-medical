import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, History } from "lucide-react";

import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { CONSULTATION_STATUS_LABEL, PRESCRIPTION_STATUS_LABEL } from "@/lib/consultations/status";
import {
  getCurrentDoctor,
  getDoctorConsultations,
  getDoctorLabRequests,
  getDoctorPrescriptions,
} from "@/lib/services/doctor";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Historique des consultations",
};

type HistoryEvent = {
  id: string;
  at: string;
  kind: "Consultation" | "Ordonnance" | "Analyses";
  title: string;
  detail: string;
  href: string;
};

export default async function DoctorHistoryPage() {
  await requirePermission("consultations.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Historique des consultations"
        description="Chronologie de l'activité de la clinique : consultations, ordonnances et demandes d'analyses."
        icon={History}
      />
    );
  }

  const [consultations, prescriptions, labRequests] = await Promise.all([
    getDoctorConsultations(doctor.id),
    getDoctorPrescriptions(doctor.id),
    getDoctorLabRequests(doctor.id),
  ]);

  const events: HistoryEvent[] = [
    ...consultations.map((consultation) => ({
      id: `consultation-${consultation.id}`,
      at: consultation.consultation_date,
      kind: "Consultation" as const,
      title: consultation.patient
        ? `${consultation.patient.first_name} ${consultation.patient.last_name}`
        : "Patient",
      detail:
        consultation.diagnosis_summary ??
        consultation.chief_complaint ??
        CONSULTATION_STATUS_LABEL[consultation.status],
      href: `/medecin/consultations/${consultation.id}`,
    })),
    ...prescriptions.map((prescription) => ({
      id: `prescription-${prescription.id}`,
      at: prescription.issued_at,
      kind: "Ordonnance" as const,
      title: prescription.prescription_number,
      detail: `${prescription.patient ? `${prescription.patient.first_name} ${prescription.patient.last_name}` : "Patient"} · ${PRESCRIPTION_STATUS_LABEL[prescription.status]}`,
      href: `/medecin/ordonnances/${prescription.id}`,
    })),
    ...labRequests.map((request) => ({
      id: `lab-${request.id}`,
      at: request.requested_at,
      kind: "Analyses" as const,
      title: request.request_number,
      detail: request.patient
        ? `${request.patient.first_name} ${request.patient.last_name}`
        : "Patient",
      href: `/medecin/analyses/${request.id}`,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 100);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <History className="text-primary size-5" />
            Historique des consultations
          </h1>
          <p className="text-muted-foreground text-sm">
            Chronologie de l&apos;activité de la clinique : consultations, ordonnances et demandes
            d&apos;analyses.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/medecin/consultations">Mes consultations</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Activité récente</CardTitle>
          <CardDescription>
            {events.length} événement{events.length > 1 ? "s" : ""} sur les 100 plus récents.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun événement enregistré.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                  Les consultations, ordonnances et analyses de la clinique apparaîtront ici.
              </p>
            </div>
          ) : (
            <ol className="border-border ml-1 grid gap-0 border-l">
              {events.map((event) => (
                <li key={event.id} className="relative py-2.5 pl-4 first:pt-0 last:pb-0">
                  <span className="bg-primary absolute top-4 -left-[3px] size-1.5 rounded-full" />
                  <Link
                    href={event.href}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="text-sm font-medium">
                        <span className="text-primary">{event.kind}</span> · {event.title}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">{event.detail}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-xs whitespace-nowrap">
                        {formatDateTime(event.at)}
                      </span>
                      <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
