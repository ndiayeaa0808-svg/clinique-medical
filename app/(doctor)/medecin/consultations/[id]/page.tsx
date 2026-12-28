import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ClipboardList,
  History,
  Pill,
  Plus,
  Stethoscope,
  Trash2,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { LabRequestEditor } from "@/components/medical/lab-request-editor";
import { PrescriptionEditor } from "@/components/medical/prescription-editor";
import { VersionedOfflineForm } from "@/components/medical/versioned-offline-form";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import {
  CONSULTATION_STATUS_CLASS,
  CONSULTATION_STATUS_LABEL,
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import {
  getConsultationDetail,
  getCurrentDoctor,
  getMedicalDraftHistory,
  parseLabExams,
} from "@/lib/services/doctor";
import {
  getActiveLabExamCatalog,
  getActiveMedicationCatalog,
} from "@/lib/services/medical-catalog";
import { readConflictFromSearch } from "@/lib/medical/versioning";
import { cn } from "@/lib/utils";
import { calculateAge, formatDate, formatSlotTime } from "@/lib/utils/format";
import type { Json, LabRequestStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Consultation",
};

type ConsultationSearchParams = {
  erreur?: string;
  enregistre?: string;
  finalise?: string;
  amendement?: string;
  conflit?: string;
  entite?: string;
  id?: string;
  versionAttendue?: string;
  versionServeur?: string;
  action?: string;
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
  const session = await requirePermission("consultations.view");
  const { id } = await params;
  const query = await searchParams;
  const [detail, doctor, medicationCatalog, labExamCatalog, draftHistory] = await Promise.all([
    getConsultationDetail(id),
    getCurrentDoctor(),
    getActiveMedicationCatalog(),
    getActiveLabExamCatalog(),
    getMedicalDraftHistory("consultation", id, 8),
  ]);

  if (!detail || !doctor) {
    notFound();
  }

  const canOverride = session.permissions.includes("consultations.override");
  const isResponsible = detail.consultation.doctor_id === doctor.id;
  const canModify = isResponsible || canOverride;

  const {
    consultation,
    patient,
    medicalRecord,
    allergies,
    previousConsultations,
    diagnoses,
    amendments,
    notes,
    prescriptions,
    labRequests,
  } = detail;
  const editable =
    canModify && (consultation.status === "draft" || consultation.status === "amended");
  const canPrescribe =
    canModify &&
    (consultation.status === "finalized" || consultation.status === "amended");
  const patientAge = calculateAge(patient?.date_of_birth);
  const conflict = readConflictFromSearch(query);
  const consultationServerFields = [
    { name: "chiefComplaint", label: "Motif de consultation", value: consultation.chief_complaint ?? "" },
    { name: "symptoms", label: "Symptômes", value: consultation.symptoms ?? "" },
    { name: "observations", label: "Observations cliniques", value: consultation.observations ?? "" },
    {
      name: "bloodPressure",
      label: "Tension artérielle",
      value: vitalValue(consultation.vital_signs, "blood_pressure"),
    },
    {
      name: "temperature",
      label: "Température (°C)",
      value: vitalValue(consultation.vital_signs, "temperature"),
    },
    { name: "weight", label: "Poids (kg)", value: vitalValue(consultation.vital_signs, "weight") },
    { name: "height", label: "Taille (cm)", value: vitalValue(consultation.vital_signs, "height") },
    { name: "pulse", label: "Pouls (bpm)", value: vitalValue(consultation.vital_signs, "pulse") },
    {
      name: "diagnosisSummary",
      label: "Synthèse diagnostique",
      value: consultation.diagnosis_summary ?? "",
    },
    { name: "treatmentPlan", label: "Plan de traitement", value: consultation.treatment_plan ?? "" },
    {
      name: "recommendations",
      label: "Recommandations",
      value: consultation.recommendations ?? "",
    },
    {
      name: "followUpDate",
      label: "Prochaine visite",
      value: consultation.follow_up_date ?? "",
    },
  ];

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

      {query.erreur && !conflict ? <FormAlert variant="error" message={query.erreur} /> : null}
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
      {!canModify ? (
        <FormAlert
          variant="info"
          message="Cette consultation est prise en charge par un confrère. Vous pouvez la consulter en lecture seule."
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Stethoscope className="text-primary size-4" />
              Situation du patient
            </CardTitle>
            <CardDescription>Identité et informations utiles à la consultation.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {patient ? (
              <div className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {patient.first_name} {patient.last_name}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {patient.patient_number}
                    {patientAge !== null ? ` · ${patientAge} an${patientAge > 1 ? "s" : ""}` : ""}
                    {patient.sex === "M"
                      ? " · Homme"
                      : patient.sex === "F"
                        ? " · Femme"
                        : ""}
                  </span>
                </div>
                <span className="text-muted-foreground text-xs">
                  {[
                    patient.date_of_birth
                      ? `Né(e) le ${formatDate(patient.date_of_birth)}`
                      : null,
                    patient.phone ? `Tél. : ${patient.phone}` : null,
                    patient.address,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Coordonnées non renseignées"}
                </span>
              </div>
            ) : (
              <p className="text-muted-foreground">Patient non renseigné.</p>
            )}

            <div className="grid gap-2 border-t pt-3">
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Allergies actives
              </span>
              {allergies.length === 0 ? (
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <AlertTriangle className="size-3.5" />
                  Aucune allergie active renseignée.
                </p>
              ) : (
                <ul className="grid gap-1.5">
                  {allergies.map((allergy) => (
                    <li
                      key={allergy.id}
                      className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-medium">{allergy.allergen}</span>
                      <span className="text-muted-foreground">
                        {allergy.severity === "severe"
                          ? "Sévère"
                          : allergy.severity === "moderate"
                            ? "Modérée"
                            : "Légère"}
                        {allergy.reaction ? ` · ${allergy.reaction}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-2 border-t pt-3">
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Antécédents
              </span>
              {medicalRecord ? (
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Groupe sanguin</dt>
                    <dd>{medicalRecord.blood_type || "Non renseigné"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Traitements en cours</dt>
                    <dd className="whitespace-pre-line">
                      {medicalRecord.current_treatments || "Non renseigné"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Antécédents chroniques</dt>
                    <dd className="whitespace-pre-line">
                      {medicalRecord.chronic_conditions || "Non renseigné"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Antécédents chirurgicaux</dt>
                    <dd className="whitespace-pre-line">
                      {medicalRecord.surgical_history || "Non renseigné"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">Antécédents familiaux</dt>
                    <dd className="whitespace-pre-line">
                      {medicalRecord.family_history || "Non renseigné"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-muted-foreground text-xs">
                  Aucun antécédent médical enregistré dans le dossier.
                </p>
              )}
              <Button asChild variant="outline" size="sm" className="w-fit">
                <Link href={`/medecin/patients/${consultation.patient_id}`}>
                  Ouvrir le dossier patient
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="text-primary size-4" />
              Historique des consultations
            </CardTitle>
            <CardDescription>
              {previousConsultations.length} consultation
              {previousConsultations.length > 1 ? "s" : ""} précédente
              {previousConsultations.length > 1 ? "s" : ""} (10 maximum).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {previousConsultations.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                Aucune consultation antérieure pour ce patient.
              </p>
            ) : (
              <ul className="grid gap-2">
                {previousConsultations.map((previous) => (
                  <li key={previous.id} className="rounded-md border p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {formatDate(previous.consultation_date)} à{" "}
                        {formatSlotTime(previous.consultation_date)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          CONSULTATION_STATUS_CLASS[previous.status],
                        )}
                      >
                        {CONSULTATION_STATUS_LABEL[previous.status]}
                      </span>
                    </div>
                    {previous.diagnosis_summary ? (
                      <p className="mt-1 whitespace-pre-line">{previous.diagnosis_summary}</p>
                    ) : previous.chief_complaint ? (
                      <p className="text-muted-foreground mt-1 whitespace-pre-line">
                        Motif : {previous.chief_complaint}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            <div className="grid gap-2 border-t pt-3">
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Notes médicales
              </span>
              {notes.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  Aucune note médicale enregistrée pour cette consultation.
                </p>
              ) : (
                <ul className="grid gap-2">
                  {notes.map((note) => (
                    <li key={note.id} className="rounded-md border p-2.5 text-xs">
                      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{note.type}</span>
                        <span>{formatDate(note.created_at)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-line">{note.content}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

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
            <VersionedOfflineForm
              operation="amend_consultation"
              recordId={consultation.id}
              expectedVersion={consultation.version}
              serverVersion={consultation.version}
              serverFields={[]}
              conflict={conflict}
              keepMine={false}
              className="grid gap-3"
            >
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
              <div>
                <Button type="submit" variant="outline">
                  Créer l&apos;amendement
                </Button>
              </div>
            </VersionedOfflineForm>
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
            <VersionedOfflineForm
              operation="save_consultation"
              recordId={consultation.id}
              expectedVersion={consultation.version}
              serverVersion={consultation.version}
              serverFields={consultationServerFields}
              conflict={conflict}
              className="grid gap-5"
            >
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
            </VersionedOfflineForm>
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
            <VersionedOfflineForm
              operation="finalize_consultation"
              recordId={consultation.id}
              expectedVersion={consultation.version}
              serverVersion={consultation.version}
              serverFields={[]}
              conflict={conflict}
              keepMine={false}
            >
              <input type="hidden" name="consultationId" value={consultation.id} />
              <Button type="submit">Finaliser la consultation</Button>
            </VersionedOfflineForm>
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
                    <OfflineForm operation="delete_diagnosis">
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
                    </OfflineForm>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {editable ? (
            <OfflineForm
              operation="add_diagnosis"
              className="grid gap-3 border-t pt-4"
            >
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
            </OfflineForm>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Pill className="text-primary size-4" />
            Ordonnances
          </CardTitle>
          <CardDescription>
            {canPrescribe
              ? "Préparez un brouillon, puis émettez l'ordonnance lorsque la posologie est complète."
              : "Finalisez la consultation pour préparer une ordonnance."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {prescriptions.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune ordonnance pour cette consultation.</p>
          ) : (
            <ul className="grid gap-2">
              {prescriptions.map((prescription) => (
                <li
                  key={prescription.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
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
                      {prescription.general_instructions
                        ? ` · ${prescription.general_instructions}`
                        : ""}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/medecin/ordonnances/${prescription.id}`}>
                      {prescription.status === "draft" ? "Reprendre le brouillon" : "Voir / imprimer"}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canPrescribe ? (
            <div className="grid gap-3 border-t pt-4">
              <p className="text-sm font-medium">Nouvelle ordonnance</p>
              <PrescriptionEditor
                consultationId={consultation.id}
                catalog={medicationCatalog}
                redirectTo={`/medecin/consultations/${consultation.id}`}
              />
            </div>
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
              ? "Préparez un brouillon ou transmettez directement la demande d'examens."
              : "Finalisez la consultation pour préparer une demande d'analyses."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {labRequests.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune demande d&apos;analyses pour cette consultation.</p>
          ) : (
            <ul className="grid gap-2">
              {labRequests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {request.request_number}
                      {request.priority === "urgent" ? (
                        <span className="text-destructive text-xs font-semibold uppercase">Urgent</span>
                      ) : null}
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          LAB_REQUEST_STATUS_CLASS[request.status as LabRequestStatus],
                        )}
                      >
                        {LAB_REQUEST_STATUS_LABEL[request.status as LabRequestStatus]}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(request.requested_at)} ·{" "}
                      {parseLabExams(request.exams)
                        .map((exam) => exam.name)
                        .join(", ") || "Aucun examen"}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/medecin/analyses/${request.id}`}>
                      {request.status === "draft" ? "Reprendre le brouillon" : "Ouvrir"}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canPrescribe ? (
            <div className="grid gap-3 border-t pt-4">
              <p className="text-sm font-medium">Nouvelle demande d&apos;analyses</p>
              <LabRequestEditor
                consultationId={consultation.id}
                catalog={labExamCatalog}
                redirectTo={`/medecin/consultations/${consultation.id}`}
              />
            </div>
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

      {draftHistory.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Historique des versions</CardTitle>
            <CardDescription>
              Chaque modification du brouillon conserve la version précédente sur le serveur.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {draftHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                >
                  <span className="font-medium">
                    Version {entry.version} ·{" "}
                    {entry.change_kind === "created" ? "créée" : "remplacée"}
                  </span>
                  <span className="text-muted-foreground">{formatDate(entry.changed_at)}</span>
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
