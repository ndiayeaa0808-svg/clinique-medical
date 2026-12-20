import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, FileText, Printer, XCircle } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { PrescriptionDocument } from "@/components/documents/prescription-document";
import { PrescriptionEditor, type PrescriptionItemDraft } from "@/components/medical/prescription-editor";
import { AutoPrint } from "@/components/shared/auto-print";
import { PrintButton } from "@/components/shared/print-button";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelPrescriptionFormAction } from "@/lib/actions/prescriptions";
import { requirePermission } from "@/lib/auth/session";
import {
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getCurrentDoctor, getPrescriptionDetail } from "@/lib/services/doctor";
import { getActiveMedicationCatalog } from "@/lib/services/medical-catalog";
import { getClinicSettings } from "@/lib/services/public";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Ordonnance",
};

type SearchParams = {
  erreur?: string;
  brouillon?: string;
  emise?: string;
  annulee?: string;
  imprimer?: string;
};

export default async function PrescriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("prescriptions.view");
  const { id } = await params;
  const query = await searchParams;
  const [detail, clinic, doctor, catalog] = await Promise.all([
    getPrescriptionDetail(id),
    getClinicSettings(),
    getCurrentDoctor(),
    getActiveMedicationCatalog(),
  ]);

  if (!detail) {
    notFound();
  }

  const { prescription, items, patient } = detail;
  const doctorName = detail.doctorName ?? `Dr ${session.profile.first_name} ${session.profile.last_name}`;
  const canPrint = session.permissions.includes("prescriptions.print");
  const isPrescriber = doctor?.id === prescription.doctor_id;
  const canOverride = session.permissions.includes("prescriptions.override");
  const canCreate =
    session.permissions.includes("prescriptions.create") && (isPrescriber || canOverride);
  const isDraft = prescription.status === "draft";
  const redirectTo = `/medecin/ordonnances/${prescription.id}`;

  const initialItems: PrescriptionItemDraft[] = items.map((item) => ({
    catalogMedicationId: item.catalog_medication_id ?? "",
    medicationName: item.medication_name,
    presentation: item.presentation ?? "",
    dosage: item.dosage ?? "",
    form: item.form ?? "",
    route: item.route ?? "",
    frequency: item.frequency ?? "",
    duration: item.duration ?? "",
    quantity: item.quantity ?? "",
    instructions: item.instructions ?? "",
  }));

  return (
    <div className="grid gap-6">
      <AutoPrint enabled={query.imprimer === "1" && !isDraft} />
      <div className="grid gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link
            href={
              prescription.consultation_id
                ? `/medecin/consultations/${prescription.consultation_id}`
                : `/medecin/patients/${prescription.patient_id}`
            }
          >
            <ChevronLeft className="size-4" />
            {prescription.consultation_id ? "Consultation" : "Dossier patient"}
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
          {!isDraft && canPrint ? (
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
          ) : null}
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.brouillon ? (
        <FormAlert variant="success" message="Le brouillon de l'ordonnance a été enregistré." />
      ) : null}
      {query.emise ? (
        <FormAlert variant="success" message="L'ordonnance a été émise. Elle est prête à imprimer." />
      ) : null}
      {query.annulee ? (
        <FormAlert variant="success" message="L'ordonnance a été annulée." />
      ) : null}

      {isDraft ? (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Printer className="text-primary size-4" />
              Rédaction de l&apos;ordonnance
            </CardTitle>
            <CardDescription>
              Enregistrez le brouillon à tout moment. L&apos;émission rend l&apos;ordonnance
              définitive et imprimable ; elle ne pourra plus être modifiée, seulement annulée avec
              motif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canCreate && prescription.consultation_id ? (
              <PrescriptionEditor
                consultationId={prescription.consultation_id}
                prescriptionId={prescription.id}
                initialItems={initialItems}
                initialGeneralInstructions={prescription.general_instructions}
                catalog={catalog}
                redirectTo={redirectTo}
              />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas l&apos;autorisation de modifier cette ordonnance.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <PrescriptionDocument
            clinic={clinic}
            doctorName={doctorName}
            prescription={prescription}
            items={items}
            patient={patient}
          />

          {prescription.status === "issued" && canCreate ? (
            <Card className="print:hidden">
              <CardHeader>
                <CardTitle className="text-base">Annuler l&apos;ordonnance</CardTitle>
                <CardDescription>
                  L&apos;annulation conserve l&apos;ordonnance dans l&apos;historique avec son
                  motif. Elle reste consultable avec la mention « Annulée ».
                </CardDescription>
              </CardHeader>
              <CardContent>
                <details className="rounded-md border border-destructive/30 p-3">
                  <summary className="text-destructive flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <XCircle className="size-4" />
                    Annuler cette ordonnance
                  </summary>
                  <form action={cancelPrescriptionFormAction} className="mt-3 grid gap-3">
                    <input type="hidden" name="prescriptionId" value={prescription.id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <div className="grid gap-2">
                      <Label htmlFor="cancelPrescriptionReason">Motif d&apos;annulation *</Label>
                      <Textarea
                        id="cancelPrescriptionReason"
                        name="reason"
                        rows={2}
                        maxLength={500}
                        required
                        placeholder="Ex. : erreur de posologie, traitement remplacé…"
                      />
                    </div>
                    <div>
                      <SubmitButton size="sm" variant="destructive" pendingLabel="Annulation…">
                        Confirmer l&apos;annulation
                      </SubmitButton>
                    </div>
                  </form>
                </details>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
