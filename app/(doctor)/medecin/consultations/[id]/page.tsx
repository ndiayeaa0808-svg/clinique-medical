import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  ClipboardList,
  FileText,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addDiagnosisFormAction,
  amendConsultationFormAction,
  createPrescriptionFormAction,
  deleteDiagnosisFormAction,
  finalizeConsultationFormAction,
  saveConsultationFormAction,
} from "@/lib/actions/doctor";
import { createLabRequestFormAction } from "@/lib/actions/lab";
import { requirePermission } from "@/lib/auth/session";
import {
  CONSULTATION_STATUS_CLASS,
  CONSULTATION_STATUS_LABEL,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getConsultationDetail, getCurrentDoctor } from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDate, formatSlotTime } from "@/lib/utils/format";
import type { Json } from "@/types/database";

export const metadata: Metadata = {
  title: "Consultation",
};

type ConsultationSearchParams = {
  erreur?: string;
  enregistre?: string;
  finalise?: string;
  amendement?: string;
};

function vitalValue(value: Json | null, key: string): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entry = (value as Record<string, Json>)[key];
    return typeof entry === "string" ? entry : "";
  }
  return "";
}

export default async function ConsultationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ConsultationSearchParams>;
}) {
  await requirePermission("consultations.view");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getConsultationDetail(id);
  const doctor = await getCurrentDoctor();

  if (!detail || !doctor || detail.consultation.doctor_id !== doctor.id) {
    notFound();
  }

  const { consultation, patient, diagnoses, amendments, prescriptions, labRequests } = detail;
  const editable = consultation.status === "draft" || consultation.status === "amended";
  const canPrescribe = consultation.status === "finalized" || consultation.status === "amended";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/medecin/patients/${consultation.patient_id}`}>
            <ChevronLeft className="size-4" />
            Fiche patient
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <ClipboardList className="text-primary size-5" />
              Consultation
            </h1>
            <p className="text-muted-foreground text-sm">
              {patient ? (
                <Link
                  href={`/medecin/patients/${patient.id}`}
                  className="hover:underline"
                >
                  {patient.first_name} {patient.last_name}
                </Link>
              ) : (
                "Patient"
              )}
              {patient ? ` · ${patient.patient_number}` : ""} ·{" "}
              {formatDate(consultation.consultation_date)} à{" "}
              {formatSlotTime(consultation.consultation_date)}
            </p>
          </div>
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
              CONSULTATION_STATUS_CLASS[consultation.status],
            )}
          >
            {CONSULTATION_STATUS_LABEL[consultation.status]}
          </span>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.enregistre ? (
        <FormAlert variant="success" message="Le brouillon a été enregistré." />
      ) : null}
      {query.finalise ? (
        <FormAlert variant="success" message="La consultation a été finalisée." />
      ) : null}
      {query.amendement ? (
        <FormAlert
          variant="success"
          message="La consultation est en mode amendement. Enregistrez puis finalisez à nouveau."
        />
      ) : null}

      {consultation.status === "finalized" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Consultation finalisée</CardTitle>
            <CardDescription>
              Pour modifier une consultation finalisée, créez un amendement motivé. L&apos;historique
              est conservé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={amendConsultationFormAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="consultationId" value={consultation.id} />
              <div className="grid flex-1 gap-2">
                <Label htmlFor="amendReason">Motif de l&apos;amendement</Label>
                <Input
                  id="amendReason"
                  name="reason"
                  minLength={5}
                  maxLength={500}
                  required
                  placeholder="Ex. : correction du dosage prescrit."
                />
              </div>
              <Button type="submit" variant="outline">
                Créer l&apos;amendement
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compte rendu</CardTitle>
          <CardDescription>
            {editable
              ? "Enregistrez un brouillon puis finalisez la consultation."
              : "Consultation en lecture seule."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {editable ? (
            <form action={saveConsultationFormAction} className="grid gap-5">
              <input type="hidden" name="consultationId" value={consultation.id} />

              <div className="grid gap-2">
                <Label htmlFor="chiefComplaint">Motif de consultation</Label>
                <Textarea
                  id="chiefComplaint"
                  name="chiefComplaint"
                  rows={2}
                  maxLength={2000}
                  defaultValue={consultation.chief_complaint ?? ""}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="symptoms">Symptômes</Label>
                <Textarea
                  id="symptoms"
                  name="symptoms"
                  rows={3}
                  maxLength={4000}
                  defaultValue={consultation.symptoms ?? ""}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="observations">Observations cliniques</Label>
                <Textarea
                  id="observations"
                  name="observations"
                  rows={3}
                  maxLength={8000}
                  defaultValue={consultation.observations ?? ""}
                />
              </div>

              <fieldset className="grid gap-3">
                <legend className="text-sm font-medium">Signes vitaux</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="grid gap-2">
                    <Label htmlFor="bloodPressure">Tension artérielle</Label>
                    <Input
                      id="bloodPressure"
                      name="bloodPressure"
                      maxLength={40}
                      placeholder="Ex. : 120/80"
                      defaultValue={vitalValue(consultation.vital_signs, "blood_pressure")}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="temperature">Température (°C)</Label>
                    <Input
                      id="temperature"
                      name="temperature"
                      maxLength={40}
                      placeholder="Ex. : 37.2"
                      defaultValue={vitalValue(consultation.vital_signs, "temperature")}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="weight">Poids (kg)</Label>
                    <Input
                      id="weight"
                      name="weight"
                      maxLength={40}
                      defaultValue={vitalValue(consultation.vital_signs, "weight")}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="height">Taille (cm)</Label>
                    <Input
                      id="height"
                      name="height"
                      maxLength={40}
                      defaultValue={vitalValue(consultation.vital_signs, "height")}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="pulse">Pouls (bpm)</Label>
                    <Input
                      id="pulse"
                      name="pulse"
                      maxLength={40}
                      defaultValue={vitalValue(consultation.vital_signs, "pulse")}
                    />
                  </div>
                </div>
              </fieldset>

              <div className="grid gap-2">
                <Label htmlFor="diagnosisSummary">Synthèse diagnostique</Label>
                <Textarea
                  id="diagnosisSummary"
                  name="diagnosisSummary"
                  rows={3}
                  maxLength={4000}
                  defaultValue={consultation.diagnosis_summary ?? ""}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="treatmentPlan">Plan de traitement</Label>
                <Textarea
                  id="treatmentPlan"
                  name="treatmentPlan"
                  rows={3}
                  maxLength={4000}
                  defaultValue={consultation.treatment_plan ?? ""}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="recommendations">Recommandations</Label>
                <Textarea
                  id="recommendations"
                  name="recommendations"
                  rows={2}
                  maxLength={4000}
                  defaultValue={consultation.recommendations ?? ""}
                />
              </div>
              <div className="grid gap-2 sm:w-64">
                <Label htmlFor="followUpDate">Prochaine visite (optionnel)</Label>
                <Input
                  id="followUpDate"
                  name="followUpDate"
                  type="date"
                  defaultValue={consultation.follow_up_date ?? ""}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit">Enregistrer le brouillon</Button>
                <p className="text-muted-foreground text-xs">
                  Utilisez ensuite « Finaliser » ci-dessous pour figer le compte rendu.
                </p>
              </div>
            </form>
          ) : (
            <div className="grid gap-4 text-sm">
              <ReadOnlyBlock label="Motif" value={consultation.chief_complaint} />
              <ReadOnlyBlock label="Symptômes" value={consultation.symptoms} />
              <ReadOnlyBlock label="Observations" value={consultation.observations} />
              <ReadOnlyBlock label="Synthèse diagnostique" value={consultation.diagnosis_summary} />
              <ReadOnlyBlock label="Plan de traitement" value={consultation.treatment_plan} />
              <ReadOnlyBlock label="Recommandations" value={consultation.recommendations} />
              <ReadOnlyBlock
                label="Prochaine visite"
                value={
                  consultation.follow_up_date ? formatDate(consultation.follow_up_date) : null
                }
              />
            </div>
          )}
        </CardContent>
      </Card>

      {editable ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Finaliser la consultation</CardTitle>
            <CardDescription>
              Après finalisation, le compte rendu devient non modifiable sans amendement motivé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={finalizeConsultationFormAction}>
              <input type="hidden" name="consultationId" value={consultation.id} />
              <Button type="submit">Finaliser la consultation</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Diagnostics</CardTitle>
          <CardDescription>{diagnoses.length} diagnostic(s) enregistré(s).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {diagnoses.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun diagnostic enregistré.</p>
          ) : (
            <ul className="grid gap-2">
              {diagnoses.map((diagnosis) => (
                <li
                  key={diagnosis.id}
                  className="flex items-start justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="font-medium">
                      {diagnosis.label}
                      {diagnosis.icd10_code ? ` (${diagnosis.icd10_code})` : ""}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {diagnosis.type === "primary" ? "Principal" : "Secondaire"}
                      {diagnosis.description ? ` · ${diagnosis.description}` : ""}
                    </span>
                  </div>
                  {editable ? (
                    <form action={deleteDiagnosisFormAction}>
                      <input type="hidden" name="consultationId" value={consultation.id} />
                      <input type="hidden" name="diagnosisId" value={diagnosis.id} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="icon"
                        aria-label="Supprimer le diagnostic"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {editable ? (
            <form action={addDiagnosisFormAction} className="grid gap-3 border-t pt-4">
              <input type="hidden" name="consultationId" value={consultation.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="label">Libellé</Label>
                  <Input id="label" name="label" maxLength={300} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="icd10Code">Code CIM-10 (optionnel)</Label>
                  <Input id="icd10Code" name="icd10Code" maxLength={20} />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">Description</Label>
                <Input id="description" name="description" maxLength={2000} />
              </div>
              <div className="grid gap-2 sm:w-56">
                <Label htmlFor="type">Type</Label>
                <select
                  id="type"
                  name="type"
                  defaultValue="primary"
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="primary">Principal</option>
                  <option value="secondary">Secondaire</option>
                </select>
              </div>
              <div>
                <Button type="submit" size="sm" variant="outline">
                  <Plus className="size-4" />
                  Ajouter le diagnostic
                </Button>
              </div>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="text-primary size-4" />
            Ordonnances
          </CardTitle>
          <CardDescription>
            {canPrescribe
              ? "Émettez une ordonnance à partir de cette consultation."
              : "Finalisez la consultation pour émettre une ordonnance."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {prescriptions.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune ordonnance émise.</p>
          ) : (
            <ul className="grid gap-2">
              {prescriptions.map((prescription) => (
                <li
                  key={prescription.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="font-medium">{prescription.prescription_number}</span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(prescription.issued_at)} ·{" "}
                      {PRESCRIPTION_STATUS_LABEL[prescription.status]}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/medecin/ordonnances/${prescription.id}`}>
                      <Printer className="size-4" />
                      Voir / imprimer
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canPrescribe ? (
            <form action={createPrescriptionFormAction} className="grid gap-3 border-t pt-4">
              <input type="hidden" name="consultationId" value={consultation.id} />
              <p className="text-sm font-medium">Nouvelle ordonnance</p>
              <div className="grid gap-3">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-5"
                  >
                    <div className="grid gap-1">
                      <Label htmlFor={`medicationName-${index}`} className="text-xs">
                        Médicament
                      </Label>
                      <Input
                        id={`medicationName-${index}`}
                        name="medicationName"
                        maxLength={200}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`dosage-${index}`} className="text-xs">
                        Dosage
                      </Label>
                      <Input id={`dosage-${index}`} name="dosage" maxLength={200} />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`frequency-${index}`} className="text-xs">
                        Fréquence
                      </Label>
                      <Input id={`frequency-${index}`} name="frequency" maxLength={200} />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`duration-${index}`} className="text-xs">
                        Durée
                      </Label>
                      <Input id={`duration-${index}`} name="duration" maxLength={200} />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`instructions-${index}`} className="text-xs">
                        Instructions
                      </Label>
                      <Input
                        id={`instructions-${index}`}
                        name="instructions"
                        maxLength={500}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <Button type="submit" size="sm">
                  <FileText className="size-4" />
                  Émettre l&apos;ordonnance
                </Button>
              </div>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="text-primary size-4" />
            Analyses médicales
          </CardTitle>
          <CardDescription>
            {canPrescribe
              ? "Émettez une demande d'examens imprimable."
              : "Finalisez la consultation pour émettre une demande d'analyses."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {labRequests.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune demande d&apos;analyses émise.</p>
          ) : (
            <ul className="grid gap-2">
              {labRequests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="font-medium">
                      {request.request_number}
                      {request.priority === "urgent" ? (
                        <span className="text-destructive"> · Urgent</span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(request.requested_at)}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/medecin/analyses/${request.id}`}>
                      <Printer className="size-4" />
                      Voir / imprimer
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canPrescribe ? (
            <form action={createLabRequestFormAction} className="grid gap-3 border-t pt-4">
              <input type="hidden" name="consultationId" value={consultation.id} />
              <p className="text-sm font-medium">Nouvelle demande d&apos;analyses</p>
              <div className="grid gap-3">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr]"
                  >
                    <div className="grid gap-1">
                      <Label htmlFor={`examName-${index}`} className="text-xs">
                        Examen
                      </Label>
                      <Input id={`examName-${index}`} name="examName" maxLength={200} />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`examNotes-${index}`} className="text-xs">
                        Précisions
                      </Label>
                      <Input id={`examNotes-${index}`} name="examNotes" maxLength={300} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
                <div className="grid gap-1">
                  <Label htmlFor="labPriority" className="text-xs">
                    Priorité
                  </Label>
                  <select
                    id="labPriority"
                    name="priority"
                    defaultValue="normal"
                    className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                  >
                    <option value="normal">Normale</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="clinicalNotes" className="text-xs">
                    Renseignements cliniques
                  </Label>
                  <Input id="clinicalNotes" name="clinicalNotes" maxLength={2000} />
                </div>
              </div>
              <div>
                <Button type="submit" size="sm">
                  <ClipboardList className="size-4" />
                  Émettre la demande
                </Button>
              </div>
            </form>
          ) : null}
        </CardContent>
      </Card>

      {amendments.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Amendements</CardTitle>
            <CardDescription>Historique des corrections apportées.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {amendments.map((amendment) => (
                <li key={amendment.id} className="rounded-md border p-3">
                  <span className="text-muted-foreground text-xs">
                    {formatDate(amendment.created_at)}
                  </span>
                  <p>{amendment.reason}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function ReadOnlyBlock({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className={value ? "" : "text-muted-foreground italic"}>{value ?? "Non renseigné"}</span>
    </div>
  );
}
