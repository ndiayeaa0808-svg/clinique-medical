import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ClipboardList, History, Stethoscope } from "lucide-react";

import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { CONSULTATION_STATUS_CLASS, CONSULTATION_STATUS_LABEL } from "@/lib/consultations/status";
import { getCurrentDoctor, getDoctorConsultations } from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Consultations",
};

export default async function DoctorConsultationsPage() {
  await requirePermission("consultations.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Consultations"
        description="Toutes les consultations de la clinique, des plus récentes aux plus anciennes."
        icon={Stethoscope}
      />
    );
  }

  const consultations = await getDoctorConsultations(doctor.id);
  const finalized = consultations.filter(
    (consultation) => consultation.status === "finalized",
  ).length;
  const drafts = consultations.filter((consultation) => consultation.status === "draft").length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Stethoscope className="text-primary size-5" />
            Consultations
          </h1>
          <p className="text-muted-foreground text-sm">
            Toutes les consultations de la clinique, des plus récentes aux plus anciennes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/agenda">Agenda commun</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/historique">
              <History className="size-4" />
              Historique complet
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Total</p>
              <p className="text-2xl font-semibold">{consultations.length}</p>
            </div>
            <ClipboardList className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Finalisées</p>
              <p className="text-2xl font-semibold">{finalized}</p>
            </div>
            <ClipboardList className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Brouillons</p>
              <p className="text-2xl font-semibold">{drafts}</p>
            </div>
            <ClipboardList className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste des consultations</CardTitle>
          <CardDescription>
            {consultations.length === 0
              ? "Aucune consultation enregistrée."
              : `${consultations.length} consultation${consultations.length > 1 ? "s" : ""} sur les 100 dernières.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {consultations.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune consultation pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Ouvrez un rendez-vous du jour depuis l&apos;agenda commun pour démarrer une consultation.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {consultations.map((consultation) => (
                <li key={consultation.id}>
                  <Link
                    href={`/medecin/consultations/${consultation.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="text-sm font-medium">
                        {consultation.patient
                          ? `${consultation.patient.first_name} ${consultation.patient.last_name}`
                          : "Patient"}
                        <span className="text-muted-foreground ml-2 text-xs font-normal">
                          {consultation.patient?.patient_number ?? ""}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(consultation.consultation_date)}
                        {consultation.chief_complaint ? ` · ${consultation.chief_complaint}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          CONSULTATION_STATUS_CLASS[consultation.status],
                        )}
                      >
                        {CONSULTATION_STATUS_LABEL[consultation.status]}
                      </span>
                      <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
