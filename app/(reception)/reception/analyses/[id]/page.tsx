import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { LabRequestDocument } from "@/components/documents/lab-request-document";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { getLabRequestDetail, parseLabExams } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";

export const metadata: Metadata = {
  title: "Demande d'analyses",
};

export default async function ReceptionLabRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("lab_requests.view");
  const { id } = await params;
  const [detail, clinic] = await Promise.all([getLabRequestDetail(id), getClinicSettings()]);

  if (!detail) {
    notFound();
  }

  const { request, patient, doctorName } = detail;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/analyses">
            <ChevronLeft className="size-4" />
            Analyses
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
        doctorName={doctorName ?? "Médecin"}
        request={request}
        patient={patient}
        exams={parseLabExams(request.exams)}
      />
    </div>
  );
}
