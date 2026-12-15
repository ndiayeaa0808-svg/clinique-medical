import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { LabRequestDocument } from "@/components/documents/lab-request-document";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import {
  getCurrentDoctor,
  getLabRequestDetail,
  parseLabExams,
} from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";

export const metadata: Metadata = {
  title: "Demande d'analyses",
};

export default async function LabRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requirePermission("lab_requests.view");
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

      <LabRequestDocument
        clinic={clinic}
        doctorName={`Dr ${profile.first_name} ${profile.last_name}`}
        request={request}
        patient={patient}
        exams={parseLabExams(request.exams)}
      />
    </div>
  );
}
