import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  ClipboardList,
  Download,
  FileHeart,
  FileText,
  FlaskConical,
  Phone,
  Pill,
  Plus,
  Stethoscope,
  Trash2,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { DocumentUploadForm } from "@/components/documents/document-upload-form";
import { HospitalizationPanel } from "@/components/hospitalization/stay-panel";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addAllergyFormAction,
  deleteAllergyFormAction,
  saveMedicalRecordFormAction,
  startDirectConsultationFormAction,
} from "@/lib/actions/doctor";
import { requirePermission } from "@/lib/auth/session";
import {
  CONSULTATION_STATUS_CLASS,
  CONSULTATION_STATUS_LABEL,
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { DOCUMENT_CATEGORY_LABEL } from "@/lib/documents/status";
import { getDoctorPatientDetail, parseLabExams } from "@/lib/services/doctor";
import { getPatientDocuments } from "@/lib/services/documents";
import {
  getActiveHospitalization,
  getCareServices,
  getPatientHospitalizations,
} from "@/lib/services/hospitalization";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche patient",
};

type PatientPageSearchParams = { erreur?: string; enregistre?: string; sejour?: string };

const STAY_SUCCESS_MESSAGE: Record<string, string> = {
  admis: "Le patient a été admis en hospitalisation. Une facture provisoire a été créée.",
  acte: "L'acte a été ajouté au séjour et à sa facture.",
  sortie: "La sortie a été enregistrée et l'hébergement a été facturé.",
  annule: "Le séjour et sa facture ont été annulés.",
};

export default async function DoctorPatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PatientPageSearchParams>;
}) {
  const session = await requirePermission("patients.view");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getDoctorPatientDetail(id);

  if (!detail) {
    notFound();
  }

  const { patient, medicalRecord, allergies, consultations, prescriptions, labRequests } = detail;
  const [documents, activeStay, careServices, hospitalizations] = await Promise.all([
    getPatientDocuments(patient.id),
    getActiveHospitalization(patient.id),
    getCareServices(),
    getPatientHospitalizations(patient.id),
  ]);
  const canStartConsultation = session.permissions.includes("consultations.create");
  const canCreatePrescription = session.permissions.includes("prescriptions.create");
  const canCreateLabRequest = session.permissions.includes("lab_requests.create");
  const canManageStay =
    session.permissions.includes("medical_records.update") ||
    session.permissions.includes("invoices.create");
  const canCancelStay = session.permissions.includes("invoices.cancel");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/medecin/patients">
            <ChevronLeft className="size-4" />
            Patients de la clinique
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {patient.first_name} {patient.last_name}
            </h1>
            <p className="text-muted-foreground text-sm">
              {patient.patient_number}
              {patient.date_of_birth ? ` · né(e) le ${formatDate(patient.date_of_birth)}` : ""}
              {patient.sex === "F" ? " · Féminin" : patient.sex === "M" ? " · Masculin" : ""}
            </p>
          </div>
          {patient.phone ? (
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${patient.phone}`}>
                <Phone className="size-4" />
                {patient.phone}
              </a>
            </Button>
          ) : null}
        </div>
        {canStartConsultation || canCreatePrescription || canCreateLabRequest ? (
          <div className="flex flex-wrap gap-2">
            {canStartConsultation ? (
              <form action={startDirectConsultationFormAction}>
                <input type="hidden" name="patientId" value={patient.id} />
                <SubmitButton size="sm" pendingLabel="Ouverture...">
                  <Stethoscope className="size-4" />
                  Nouvelle consultation
                </SubmitButton>
              </form>
            ) : null}
            {canCreatePrescription ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/medecin/ordonnances/nouvelle?patient=${patient.id}`}>
                  <Pill className="size-4" />
                  Nouvelle ordonnance
                </Link>
              </Button>
            ) : null}
            {canCreateLabRequest ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/medecin/analyses/nouvelle?patient=${patient.id}`}>
                  <FlaskConical className="size-4" />
                  Nouvelle analyse
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.enregistre ? (
        <FormAlert variant="success" message="Le dossier médical a été enregistré." />
      ) : null}
      {query.sejour && STAY_SUCCESS_MESSAGE[query.sejour] ? (
        <FormAlert variant="success" message={STAY_SUCCESS_MESSAGE[query.sejour]} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileHeart className="text-primary size-4" />
              Dossier médical
            </CardTitle>
            <CardDescription>Antécédents et informations de fond.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={saveMedicalRecordFormAction} className="grid gap-4">
              <input type="hidden" name="patientId" value={patient.id} />
              <div className="grid gap-2">
                <Label htmlFor="bloodType">Groupe sanguin</Label>
                <Input
                  id="bloodType"
                  name="bloodType"
                  defaultValue={medicalRecord?.blood_type ?? ""}
                  maxLength={10}
                  placeholder="Ex. : O+"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="chronicConditions">Maladies chroniques</Label>
                <Textarea
                  id="chronicConditions"
                  name="chronicConditions"
                  rows={2}
                  defaultValue={medicalRecord?.chronic_conditions ?? ""}
                  maxLength={4000}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="surgicalHistory">Antécédents chirurgicaux</Label>
                <Textarea
                  id="surgicalHistory"
                  name="surgicalHistory"
                  rows={2}
                  defaultValue={medicalRecord?.surgical_history ?? ""}
                  maxLength={4000}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="familyHistory">Antécédents familiaux</Label>
                <Textarea
                  id="familyHistory"
                  name="familyHistory"
                  rows={2}
                  defaultValue={medicalRecord?.family_history ?? ""}
                  maxLength={4000}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  rows={2}
                  defaultValue={medicalRecord?.notes ?? ""}
                  maxLength={4000}
                />
              </div>
              <div>
                <Button type="submit" size="sm">
                  Enregistrer
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Allergies</CardTitle>
            <CardDescription>Signalez les allergies connues.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {allergies.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune allergie enregistrée.</p>
            ) : (
              <ul className="grid gap-2">
                {allergies.map((allergy) => (
                  <li
                    key={allergy.id}
                    className="flex items-start justify-between gap-2 rounded-md border p-3 text-sm"
                  >
                    <div className="grid gap-0.5">
                      <span className="font-medium">{allergy.allergen}</span>
                      <span className="text-muted-foreground text-xs">
                        {allergy.reaction ?? "Réaction non précisée"} ·{" "}
                        {allergy.severity === "severe"
                          ? "Sévère"
                          : allergy.severity === "moderate"
                            ? "Modérée"
                            : "Légère"}
                        {allergy.is_active ? "" : " · inactive"}
                      </span>
                    </div>
                    <form action={deleteAllergyFormAction}>
                      <input type="hidden" name="patientId" value={patient.id} />
                      <input type="hidden" name="allergyId" value={allergy.id} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="icon"
                        aria-label="Supprimer l'allergie"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}

            <form action={addAllergyFormAction} className="grid gap-3 border-t pt-4">
              <input type="hidden" name="patientId" value={patient.id} />
              <div className="grid gap-2">
                <Label htmlFor="allergen">Allergène</Label>
                <Input id="allergen" name="allergen" maxLength={200} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="reaction">Réaction</Label>
                <Input id="reaction" name="reaction" maxLength={500} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="severity">Sévérité</Label>
                <select
                  id="severity"
                  name="severity"
                  defaultValue="mild"
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="mild">Légère</option>
                  <option value="moderate">Modérée</option>
                  <option value="severe">Sévère</option>
                </select>
              </div>
              <div>
                <Button type="submit" size="sm" variant="outline">
                  <Plus className="size-4" />
                  Ajouter l&apos;allergie
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <HospitalizationPanel
        patientId={patient.id}
        active={activeStay}
        history={hospitalizations}
        services={careServices}
        canManage={canManageStay}
        canCancel={canCancelStay}
        redirectTo={`/medecin/patients/${patient.id}`}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="text-primary size-4" />
            Historique des consultations
          </CardTitle>
          <CardDescription>{consultations.length} consultation(s).</CardDescription>
        </CardHeader>
        <CardContent>
          {consultations.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune consultation enregistrée pour ce patient.
            </p>
          ) : (
            <ul className="divide-y">
              {consultations.map((consultation) => (
                <li key={consultation.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    href={`/medecin/consultations/${consultation.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-2 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {formatDate(consultation.consultation_date)}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {consultation.diagnosis_summary ??
                          consultation.chief_complaint ??
                          "Sans diagnostic renseigné"}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                        CONSULTATION_STATUS_CLASS[consultation.status],
                      )}
                    >
                      {CONSULTATION_STATUS_LABEL[consultation.status]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Pill className="text-primary size-4" />
              Ordonnances
            </CardTitle>
            <CardDescription>{prescriptions.length} ordonnance(s) pour ce patient.</CardDescription>
          </CardHeader>
          <CardContent>
            {prescriptions.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune ordonnance enregistrée.</p>
            ) : (
              <ul className="divide-y">
                {prescriptions.map((prescription) => (
                  <li
                    key={prescription.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {prescription.prescription_number}
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            PRESCRIPTION_STATUS_CLASS[prescription.status],
                          )}
                        >
                          {PRESCRIPTION_STATUS_LABEL[prescription.status]}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(prescription.issued_at)}
                      </span>
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/medecin/ordonnances/${prescription.id}`}>
                        {prescription.status === "draft" ? "Reprendre" : "Ouvrir"}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="text-primary size-4" />
              Demandes d&apos;analyses
            </CardTitle>
            <CardDescription>{labRequests.length} demande(s) pour ce patient.</CardDescription>
          </CardHeader>
          <CardContent>
            {labRequests.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune demande d&apos;analyses.</p>
            ) : (
              <ul className="divide-y">
                {labRequests.map((request) => {
                  const exams = parseLabExams(request.exams);
                  return (
                    <li
                      key={request.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          {request.request_number}
                          {request.priority === "urgent" ? (
                            <span className="text-destructive text-xs font-semibold uppercase">
                              Urgent
                            </span>
                          ) : null}
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              LAB_REQUEST_STATUS_CLASS[request.status],
                            )}
                          >
                            {LAB_REQUEST_STATUS_LABEL[request.status]}
                          </span>
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {formatDateTime(request.requested_at)}
                          {exams.length > 0
                            ? ` · ${exams.map((exam) => exam.name).join(", ")}`
                            : ""}
                        </span>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/medecin/analyses/${request.id}`}>
                          {request.status === "draft" ? "Reprendre" : "Ouvrir"}
                        </Link>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="text-primary size-4" />
            Documents médicaux
          </CardTitle>
          <CardDescription>
            {documents.length} document(s). Les fichiers confidentiels ne sont pas visibles par
            le patient.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {documents.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucun document au dossier pour le moment.
            </p>
          ) : (
            <ul className="divide-y">
              {documents.map((document) => (
                <li
                  key={document.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {document.original_name}
                      <span className="bg-muted text-muted-foreground rounded-full border px-2 py-0.5 text-[11px] font-normal">
                        {DOCUMENT_CATEGORY_LABEL[document.category]}
                      </span>
                      {document.is_confidential ? (
                        <span className="text-muted-foreground rounded-full border border-dashed px-2 py-0.5 text-[11px] font-normal">
                          Confidentiel
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(document.created_at)} · {formatFileSize(document.size_bytes)}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`/api/documents/${document.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Download className="size-4" />
                      Télécharger
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <DocumentUploadForm patientId={patient.id} />
        </CardContent>
      </Card>

      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/medecin/agenda">Retour à l&apos;agenda</Link>
        </Button>
      </div>
    </div>
  );
}
