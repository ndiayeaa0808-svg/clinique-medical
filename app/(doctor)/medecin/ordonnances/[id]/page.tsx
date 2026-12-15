import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PRESCRIPTION_STATUS_LABEL } from "@/lib/consultations/status";
import { getCurrentDoctor, getPrescriptionDetail } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Ordonnance",
};

export default async function PrescriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requirePermission("prescriptions.view");
  const { id } = await params;
  const [detail, clinic, doctor] = await Promise.all([
    getPrescriptionDetail(id),
    getClinicSettings(),
    getCurrentDoctor(),
  ]);

  if (!detail || !doctor || detail.prescription.doctor_id !== doctor.id) {
    notFound();
  }

  const { prescription, items, patient } = detail;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/medecin/consultations/${prescription.consultation_id}`}>
            <ChevronLeft className="size-4" />
            Consultation
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Ordonnance</h1>
            <p className="text-muted-foreground text-sm">
              {prescription.prescription_number} · {PRESCRIPTION_STATUS_LABEL[prescription.status]}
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
                {formatDate(prescription.issued_at)}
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
              </span>
            ) : null}
          </section>

          <section className="grid gap-3">
            <h2 className="font-semibold">Prescription</h2>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b">
                  <th className="py-2 pr-2 font-medium">Médicament</th>
                  <th className="py-2 pr-2 font-medium">Dosage</th>
                  <th className="py-2 pr-2 font-medium">Fréquence</th>
                  <th className="py-2 pr-2 font-medium">Durée</th>
                  <th className="py-2 font-medium">Instructions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b align-top">
                    <td className="py-2 pr-2">{item.medication_name}</td>
                    <td className="py-2 pr-2">{item.dosage}</td>
                    <td className="py-2 pr-2">{item.frequency}</td>
                    <td className="py-2 pr-2">{item.duration}</td>
                    <td className="py-2">{item.instructions ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="grid gap-2 border-t pt-6">
            <span className="text-muted-foreground text-xs">
              Ordonnance n° {prescription.prescription_number}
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
