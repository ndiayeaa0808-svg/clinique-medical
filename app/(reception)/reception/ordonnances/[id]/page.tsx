import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, FileText } from "lucide-react";

import { PrescriptionDocument } from "@/components/documents/prescription-document";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import {
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getPrescriptionDetail } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Ordonnance",
};

export default async function ReceptionPrescriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission("prescriptions.print");
  const { id } = await params;
  const [detail, clinic] = await Promise.all([getPrescriptionDetail(id), getClinicSettings()]);

  if (!detail || detail.prescription.status === "draft") {
    notFound();
  }

  const { prescription, items, patient, doctorName } = detail;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/patients/${prescription.patient_id}`}>
            <ChevronLeft className="size-4" />
            Dossier patient
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              Ordonnance
              <span
                className={cn(
                  "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  PRESCRIPTION_STATUS_CLASS[prescription.status],
                )}
              >
                {PRESCRIPTION_STATUS_LABEL[prescription.status]}
              </span>
            </h1>
            <p className="text-muted-foreground text-sm">
              {prescription.prescription_number}
              {patient ? ` · ${patient.first_name} ${patient.last_name}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`/api/prescriptions/${prescription.id}/pdf`} target="_blank" rel="noreferrer">
                <FileText className="size-4" />
                PDF A4
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/prescriptions/${prescription.id}/pdf?download=1`}>
                <Download className="size-4" />
                Télécharger
              </a>
            </Button>
            <PrintButton label="Imprimer" />
          </div>
        </div>
      </div>

      <PrescriptionDocument
        clinic={clinic}
        doctorName={doctorName ?? `Dr ${session.profile.first_name} ${session.profile.last_name}`}
        prescription={prescription}
        items={items}
        patient={patient}
      />
    </div>
  );
}
