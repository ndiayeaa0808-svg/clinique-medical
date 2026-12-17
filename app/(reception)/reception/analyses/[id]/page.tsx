import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, FileText, History } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { LabRequestDocument } from "@/components/documents/lab-request-document";
import {
  LabResultCard,
  LabResultUploadSection,
  LabResultsForm,
  LabStatusActions,
} from "@/components/medical/lab-request-actions";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getLabRequestDetail, parseLabExams } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";
import type { LabRequestStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Demande d'analyses",
};

type SearchParams = { erreur?: string; resultats?: string; statut?: string };

export default async function ReceptionLabRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("lab_requests.view");
  const { id } = await params;
  const query = await searchParams;
  const [detail, clinic] = await Promise.all([getLabRequestDetail(id), getClinicSettings()]);

  if (!detail || detail.request.status === "draft") {
    notFound();
  }

  const { request, patient, doctorName, history } = detail;
  const exams = parseLabExams(request.exams);
  const canProcess = session.permissions.includes("lab_requests.process");
  const canValidate = session.permissions.includes("lab_requests.validate");
  const canPrint = session.permissions.includes("lab_requests.print");
  const redirectTo = `/reception/analyses/${request.id}`;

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
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              Demande d&apos;analyses
              <span
                className={cn(
                  "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  LAB_REQUEST_STATUS_CLASS[request.status],
                )}
              >
                {LAB_REQUEST_STATUS_LABEL[request.status]}
              </span>
              {request.priority === "urgent" ? (
                <span className="text-destructive text-xs font-semibold uppercase">Urgente</span>
              ) : null}
            </h1>
            <p className="text-muted-foreground text-sm">
              {request.request_number}
              {patient ? ` · ${patient.first_name} ${patient.last_name}` : ""}
            </p>
          </div>
          {canPrint ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={`/api/lab-requests/${request.id}/pdf`} target="_blank" rel="noreferrer">
                  <FileText className="size-4" />
                  PDF A4
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`/api/lab-requests/${request.id}/pdf?download=1`}>
                  <Download className="size-4" />
                  Télécharger
                </a>
              </Button>
              <PrintButton label="Imprimer" />
            </div>
          ) : null}
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.resultats ? (
        <FormAlert variant="success" message="Les résultats ont été enregistrés." />
      ) : null}
      {query.statut ? (
        <FormAlert variant="success" message="Le statut de la demande a été mis à jour." />
      ) : null}

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="text-base">Suivi et résultats</CardTitle>
          <CardDescription>
            {canProcess
              ? "Mettez à jour l'avancement, saisissez ou joignez les résultats transmis par le laboratoire."
              : "Consultation de l'avancement et des résultats. La saisie est réservée aux profils autorisés."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <LabStatusActions
            requestId={request.id}
            redirectTo={redirectTo}
            status={request.status}
            canProcess={canProcess}
            canValidate={canValidate}
          />
          <LabResultsForm
            requestId={request.id}
            redirectTo={redirectTo}
            status={request.status}
            resultsSummary={request.results_summary}
            canProcess={canProcess}
          />
          <LabResultUploadSection
            requestId={request.id}
            status={request.status}
            resultFileName={request.result_file_name}
            canProcess={canProcess}
          />
          <LabResultCard
            requestId={request.id}
            status={request.status}
            resultsSummary={request.results_summary}
            resultFileName={request.result_file_name}
            recordedAt={request.results_recorded_at}
          />

          <div className="grid gap-2 border-t pt-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <History className="size-4" />
              Historique des statuts
            </p>
            {history.length === 0 ? (
              <p className="text-muted-foreground text-xs">Aucun changement enregistré.</p>
            ) : (
              <ol className="grid gap-2">
                {history.map((entry) => (
                  <li key={entry.id} className="rounded-md border p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {entry.from_status
                          ? `${LAB_REQUEST_STATUS_LABEL[entry.from_status as LabRequestStatus] ?? entry.from_status} → `
                          : ""}
                        {LAB_REQUEST_STATUS_LABEL[entry.to_status] ?? entry.to_status}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-0.5">
                      {entry.changedByName ?? "Intervenant non renseigné"}
                      {entry.note ? ` · ${entry.note}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </CardContent>
      </Card>

      <LabRequestDocument
        clinic={clinic}
        doctorName={doctorName ?? "Médecin"}
        request={request}
        patient={patient}
        exams={exams}
      />
    </div>
  );
}
