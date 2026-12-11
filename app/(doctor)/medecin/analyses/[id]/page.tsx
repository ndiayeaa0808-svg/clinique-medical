import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import {
  getCurrentDoctor,
  getLabRequestDetail,
  parseLabExams,
} from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Demande d'analyses",
};

export default async function LabRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requireRole("doctor");
  const { id } = await params;
  const [detail, clinic, doctor] = await Promise.all([
    getLabRequestDetail(id),
    getClinicSettings(),
    getCurrentDoctor(),
  ]);

  if (!detail || !doctor || detail.request.doctor_id !== doctor.id) {
    notFound();
  }

  const { request, patient, consultation } = detail;
  const exams = parseLabExams(request.exams);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link
            href={
              consultation
                ? `/medecin/consultations/${consultation.id}`
                : "/medecin/analyses"
            }
          >
            <ChevronLeft className="size-4" />
            {consultation ? "Consultation" : "Analyses"}
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Demande d&apos;analyses</h1>
            <p className="text-muted-foreground text-sm">
              {request.request_number}
              {request.priority === "urgent" ? " · Urgent" : ""}
            </p>
          </div>
          <PrintButton label="Imprimer / PDF" />
        </div>
      </div>

      <Card className="mx-auto w-full max-w-3xl print:border-0 print:shadow-none">
        <CardContent className="grid gap-6 py-6 text-sm">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div className="grid gap-1">
              <span className="text-base font-semibold">{clinic.name}</span>
              {clinic.address ? (
                <span className="text-muted-foreground text-xs">{clinic.address}</span>
              ) : null}
              {clinic.city || clinic.country ? (
                <span className="text-muted-foreground text-xs">
                  {[clinic.city, clinic.country].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {clinic.phone ? (
                <span className="text-muted-foreground text-xs">Tél. : {clinic.phone}</span>
              ) : null}
            </div>
            <div className="grid gap-1 text-right">
              <span className="font-medium">
                Dr {profile.first_name} {profile.last_name}
              </span>
              <span className="text-muted-foreground text-xs">Médecin prescripteur</span>
              <span className="text-muted-foreground text-xs">
                {formatDate(request.requested_at)}
              </span>
            </div>
          </header>

          <section className="grid gap-1">
            <span className="text-muted-foreground text-xs">Patient</span>
            <span className="font-medium">
              {patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}
            </span>
            {patient ? (
              <span className="text-muted-foreground text-xs">
                {patient.patient_number}
                {patient.date_of_birth ? ` · né(e) le ${formatDate(patient.date_of_birth)}` : ""}
                {patient.sex ? ` · ${patient.sex === "M" ? "Homme" : patient.sex === "F" ? "Femme" : "—"}` : ""}
              </span>
            ) : null}
          </section>

          {request.priority === "urgent" ? (
            <p className="text-destructive font-medium">Priorité : urgent</p>
          ) : null}

          <section className="grid gap-3">
            <h2 className="font-semibold">Examens demandés</h2>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b">
                  <th className="w-10 py-2 pr-2 font-medium">N°</th>
                  <th className="py-2 pr-2 font-medium">Examen</th>
                  <th className="py-2 font-medium">Précisions</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((exam, index) => (
                  <tr key={`${exam.name}-${index}`} className="border-b align-top">
                    <td className="py-2 pr-2 tabular-nums">{index + 1}</td>
                    <td className="py-2 pr-2">{exam.name}</td>
                    <td className="py-2">{exam.notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {request.clinical_notes ? (
            <section className="grid gap-1">
              <h2 className="font-semibold">Renseignements cliniques</h2>
              <p className="whitespace-pre-line">{request.clinical_notes}</p>
            </section>
          ) : null}

          <footer className="grid gap-2 border-t pt-6">
            <span className="text-muted-foreground text-xs">
              Demande n° {request.request_number}
            </span>
            <div className="mt-8 grid gap-1">
              <span className="text-muted-foreground text-xs">Signature et cachet du médecin</span>
              <span className="h-16" />
            </div>
          </footer>
        </CardContent>
      </Card>
    </div>
  );
}
