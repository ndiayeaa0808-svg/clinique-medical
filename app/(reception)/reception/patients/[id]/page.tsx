import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  BedDouble,
  CalendarPlus,
  ChevronLeft,
  ClipboardList,
  Download,
  FileText,
  FlaskConical,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  Printer,
  ReceiptText,
  Stethoscope,
  TicketPlus,
  UserRound,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { setPatientArchiveFormAction, recordHospitalizationFormAction } from "@/lib/actions/patients";
import { requirePermission } from "@/lib/auth/session";
import {
  CONSULTATION_STATUS_LABEL,
  LAB_REQUEST_STATUS_CLASS,
  LAB_REQUEST_STATUS_LABEL,
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getPatientInvoices } from "@/lib/services/billing";
import { getPatientMedicalDossier } from "@/lib/services/patient-dossier";
import {
  getPatientAppointmentsWithNow,
  getReceptionPatient,
} from "@/lib/services/reception";
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatSlotTime,
  formatXof,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Dossier patient",
};

const SEX_LABEL: Record<string, string> = {
  M: "Masculin",
  F: "Féminin",
  other: "Autre",
  unknown: "Non renseigné",
};

const DOCUMENT_CATEGORY_LABEL: Record<string, string> = {
  prescription: "Ordonnance",
  lab_result: "Résultat d'analyse",
  report: "Compte rendu",
  imaging: "Imagerie",
  admin: "Administratif",
};

function MedicalInfo({ label, value }: { label: string; value: string | null }) {
  if (!value) {
    return null;
  }
  return (
    <div className="grid gap-0.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-sm whitespace-pre-line">{value}</span>
    </div>
  );
}

function whatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("221") ? digits : `221${digits.replace(/^0+/, "")}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

type SearchParams = { cree?: string; rdv?: string; doublon?: string; erreur?: string };

export default async function ReceptionPatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("patients.view");
  const { id } = await params;
  const query = await searchParams;
  const patient = await getReceptionPatient(id);

  if (!patient) {
    notFound();
  }

  const { appointments, now } = await getPatientAppointmentsWithNow(patient.id);
  const [invoices, dossier] = await Promise.all([
    getPatientInvoices(patient.id),
    getPatientMedicalDossier(patient.id),
  ]);

  const canViewMedicalRecord = session.permissions.includes("medical_records.view");
  const canUpdateMedicalRecord = session.permissions.includes("medical_records.update");
  const canManageHospitalizations =
    canUpdateMedicalRecord || session.permissions.includes("patients.update");
  const canViewConsultations = session.permissions.includes("consultations.view");
  const canViewPrescriptions = session.permissions.includes("prescriptions.view");
  const canPrintPrescriptions = session.permissions.includes("prescriptions.print");
  const canViewLabRequests = session.permissions.includes("lab_requests.view");

  const medicalRecord = dossier.medicalRecord;
  const hasMedicalRecord =
    Boolean(medicalRecord) &&
    Boolean(
      medicalRecord?.blood_type ||
        medicalRecord?.chronic_conditions ||
        medicalRecord?.surgical_history ||
        medicalRecord?.family_history ||
        medicalRecord?.current_treatments ||
        medicalRecord?.notes,
    );

  type TimelineEvent = { id: string; at: string; label: string; detail: string };
  const timeline: TimelineEvent[] = [
    ...appointments.map((appointment) => ({
      id: `appt-${appointment.id}`,
      at: appointment.starts_at,
      label: "Rendez-vous",
      detail: `${appointment.doctorName ?? "Praticien"}${
        appointment.serviceName ? ` · ${appointment.serviceName}` : ""
      }`,
    })),
    ...dossier.consultations.map((consultation) => ({
      id: `cons-${consultation.id}`,
      at: consultation.consultation_date,
      label: "Consultation",
      detail: `${consultation.doctorName ?? "Médecin"}${
        consultation.chief_complaint ? ` · ${consultation.chief_complaint}` : ""
      }`,
    })),
    ...dossier.prescriptions.map((prescription) => ({
      id: `presc-${prescription.id}`,
      at: prescription.issued_at,
      label: "Ordonnance",
      detail: prescription.prescription_number,
    })),
    ...dossier.labRequests.map((request) => ({
      id: `lab-${request.id}`,
      at: request.requested_at,
      label: "Analyses",
      detail: request.request_number,
    })),
    ...dossier.documents.map((document) => ({
      id: `doc-${document.id}`,
      at: document.created_at,
      label: "Document",
      detail: document.original_name,
    })),
    ...invoices.map((invoice) => ({
      id: `inv-${invoice.id}`,
      at: invoice.issued_at,
      label: "Facture",
      detail: `${invoice.invoice_number} · ${formatXof(invoice.total_xof)}`,
    })),
    ...dossier.hospitalizations.map((hospitalization) => ({
      id: `hosp-${hospitalization.id}`,
      at: hospitalization.admitted_at,
      label: "Hospitalisation",
      detail: `${hospitalization.reason}${hospitalization.ward ? ` · ${hospitalization.ward}` : ""}`,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 40);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/patients">
            <ChevronLeft className="size-4" />
            Patients
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-full">
              <UserRound className="size-5" />
            </span>
            <div className="grid gap-0.5">
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
                {patient.first_name} {patient.last_name}
                {patient.is_archived ? (
                  <span className="border-muted-foreground/30 bg-muted text-muted-foreground rounded border px-2 py-0.5 text-xs font-medium">
                    Archivé
                  </span>
                ) : null}
              </h1>
              <p className="text-muted-foreground text-sm">
                Dossier {patient.patient_number} · {SEX_LABEL[patient.sex] ?? patient.sex}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href={`/reception/file-attente/nouveau?patientId=${patient.id}`}>
                <TicketPlus className="size-4" />
                Ticket d&apos;accueil
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/reception/patients/${patient.id}/rendez-vous/nouveau`}>
                <CalendarPlus className="size-4" />
                Prendre rendez-vous
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/reception/patients/${patient.id}/factures/nouvelle`}>
                <ReceiptText className="size-4" />
                Facturer
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/reception/patients/${patient.id}/factures/imprimer`}>
                <Printer className="size-4" />
                Imprimer toutes les factures
              </Link>
            </Button>
            {patient.is_archived ? (
              session.permissions.includes("patients.update") ? (
                <form action={setPatientArchiveFormAction}>
                  <input type="hidden" name="patientId" value={patient.id} />
                  <input type="hidden" name="archived" value="false" />
                  <input type="hidden" name="redirectTo" value={`/reception/patients/${patient.id}`} />
                  <SubmitButton size="sm" variant="outline" pendingLabel="Restauration…">
                    <ArchiveRestore className="size-4" />
                    Restaurer
                  </SubmitButton>
                </form>
              ) : null
            ) : session.permissions.includes("patients.delete") ? (
              <form action={setPatientArchiveFormAction} className="flex items-end gap-2">
                <input type="hidden" name="patientId" value={patient.id} />
                <input type="hidden" name="archived" value="true" />
                <input type="hidden" name="redirectTo" value="/reception/patients?archive=1" />
                <Input
                  name="pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  minLength={4}
                  maxLength={6}
                  pattern="\d{4,6}"
                  placeholder="Code PIN"
                  aria-label="Code PIN de sécurité"
                  required
                  className="h-8 w-28"
                />
                <ConfirmSubmitButton
                  size="sm"
                  variant="outline"
                  message="Supprimer ce patient ? Il sera archivé et retiré des listes actives."
                  pendingLabel="Suppression…"
                >
                  <Archive className="size-4" />
                  Supprimer
                </ConfirmSubmitButton>
              </form>
            ) : null}
          </div>
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="Le dossier patient a été créé." /> : null}
      {query.rdv ? <FormAlert variant="success" message="Le rendez-vous a été enregistré." /> : null}
      {query.doublon ? (
        <FormAlert
          variant="error"
          message="Ce patient existe déjà. Aucun doublon n'a été créé."
        />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Coordonnées</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex items-center gap-2">
              <Phone className="text-muted-foreground size-4" />
              <span>{patient.phone ? patient.phone : "Téléphone non renseigné"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="text-muted-foreground size-4" />
              <span>{patient.email ? patient.email : "Email non renseigné"}</span>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="text-muted-foreground mt-0.5 size-4" />
              <span>{patient.address ? patient.address : "Adresse non renseignée"}</span>
            </div>
            {patient.emergency_contact_name || patient.emergency_contact_phone ? (
              <div className="border-t pt-3 text-xs">
                <p className="text-muted-foreground">Contact d&apos;urgence</p>
                <p className="font-medium">
                  {patient.emergency_contact_name ?? "—"}
                  {patient.emergency_contact_phone
                    ? ` · ${patient.emergency_contact_phone}`
                    : ""}
                </p>
              </div>
            ) : null}
            <div className="text-muted-foreground grid gap-1 border-t pt-3 text-xs">
              <div className="flex justify-between gap-2">
                <span>Type</span>
                <span className="text-foreground font-medium">
                  {patient.patient_type === "occasional" ? "Patient de passage" : "Patient permanent"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Né(e) le</span>
                <span className="text-foreground font-medium">
                  {patient.date_of_birth ? formatDate(patient.date_of_birth) : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Première visite</span>
                <span className="text-foreground font-medium">
                  {patient.first_visit_at ? formatDate(patient.first_visit_at) : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Dernière visite</span>
                <span className="text-foreground font-medium">
                  {patient.last_visit_at ? formatDate(patient.last_visit_at) : "—"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rendez-vous</CardTitle>
            <CardDescription>Historique le plus récent en premier.</CardDescription>
          </CardHeader>
          <CardContent>
            {appointments.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun rendez-vous.</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Utilisez « Prendre rendez-vous » pour planifier une visite.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {appointments.map((appointment) => {
                  const isPast = new Date(appointment.ends_at).getTime() < now;
                  return (
                    <li
                      key={appointment.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="grid gap-0.5">
                        <span className="text-sm font-medium">
                          {formatDate(appointment.starts_at)} · {formatSlotTime(appointment.starts_at)}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {appointment.doctorName ?? "Praticien"}
                          {appointment.serviceName ? ` · ${appointment.serviceName}` : ""}
                        </span>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <AppointmentStatusBadge status={appointment.status} />
                        <span className="text-muted-foreground text-[11px]">
                          {isPast ? "Passé" : "À venir"}
                        </span>
                        {patient.phone && !isPast ? (
                          <a
                            href={whatsAppLink(
                              patient.phone,
                              `Bonjour ${patient.first_name}, rappel de votre rendez-vous du ${formatDate(appointment.starts_at)} à ${formatSlotTime(appointment.starts_at)}. — ${"Cabinet médical"}`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="text-success inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                          >
                            <MessageCircle className="size-3" />
                            Rappel WhatsApp
                          </a>
                        ) : null}
                      </div>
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
            <ClipboardList className="text-primary size-4" />
            Historique chronologique
          </CardTitle>
          <CardDescription>
            Passages, rendez-vous, consultations, ordonnances, analyses, documents, factures et
            hospitalisations, du plus récent au plus ancien.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {timeline.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucun événement enregistré pour ce dossier.
            </p>
          ) : (
            <ol className="border-border ml-1 grid gap-0 border-l">
              {timeline.map((event) => (
                <li key={event.id} className="relative py-2 pl-4 first:pt-0 last:pb-0">
                  <span className="bg-primary absolute top-2.5 -left-[3px] size-1.5 rounded-full" />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">
                      <span className="text-primary">{event.label}</span> · {event.detail}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(event.at)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      {canViewMedicalRecord ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="text-primary size-4" />
                Dossier médical
              </CardTitle>
              <CardDescription>Antécédents et suivi médical du patient.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {hasMedicalRecord && medicalRecord ? (
                <>
                  {medicalRecord.blood_type ? (
                    <div className="flex items-center justify-between gap-2 border-b pb-2">
                      <span className="text-muted-foreground text-xs">Groupe sanguin</span>
                      <span className="font-medium">{medicalRecord.blood_type}</span>
                    </div>
                  ) : null}
                  <MedicalInfo label="Maladies chroniques" value={medicalRecord.chronic_conditions} />
                  <MedicalInfo label="Antécédents chirurgicaux" value={medicalRecord.surgical_history} />
                  <MedicalInfo label="Antécédents familiaux" value={medicalRecord.family_history} />
                  <MedicalInfo label="Traitements en cours" value={medicalRecord.current_treatments} />
                  <MedicalInfo label="Notes médicales" value={medicalRecord.notes} />
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Aucune information médicale enregistrée.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="text-primary size-4" />
                Allergies
              </CardTitle>
              <CardDescription>Allergies connues et réactions associées.</CardDescription>
            </CardHeader>
            <CardContent>
              {dossier.allergies.filter((allergy) => allergy.is_active).length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucune allergie active.</p>
              ) : (
                <ul className="divide-y">
                  {dossier.allergies
                    .filter((allergy) => allergy.is_active)
                    .map((allergy) => (
                      <li key={allergy.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <div className="grid gap-0.5">
                          <span className="text-sm font-medium">{allergy.allergen}</span>
                          {allergy.reaction ? (
                            <span className="text-muted-foreground text-xs">{allergy.reaction}</span>
                          ) : null}
                        </div>
                        <span className="border-destructive/30 bg-destructive/10 text-destructive rounded border px-2 py-0.5 text-[11px] font-medium capitalize">
                          {allergy.severity}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {canViewConsultations ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Stethoscope className="text-primary size-4" />
              Consultations
            </CardTitle>
            <CardDescription>
              {dossier.consultations.length} consultation
              {dossier.consultations.length > 1 ? "s" : ""} enregistrée
              {dossier.consultations.length > 1 ? "s" : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dossier.consultations.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune consultation enregistrée.</p>
            ) : (
              <ul className="divide-y">
                {dossier.consultations.map((consultation) => (
                  <li key={consultation.id}>
                    <details className="group py-3 first:pt-0 last:pb-0">
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                        <div className="grid gap-0.5">
                          <span className="text-sm font-medium">
                            {formatDateTime(consultation.consultation_date)} ·{" "}
                            {consultation.doctorName ?? "Médecin"}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {consultation.chief_complaint ?? "Consultation médicale"}
                          </span>
                        </div>
                        <span className="border-primary/20 bg-primary/10 text-primary rounded border px-2 py-0.5 text-[11px] font-medium">
                          {CONSULTATION_STATUS_LABEL[consultation.status]}
                        </span>
                      </summary>
                      <div className="bg-muted/30 mt-3 grid gap-3 rounded-lg border p-3 text-sm">
                        {consultation.diagnoses.length > 0 || consultation.diagnosis_summary ? (
                          <div className="grid gap-0.5">
                            <span className="text-muted-foreground text-xs">Diagnostic</span>
                            <span>
                              {consultation.diagnoses.length > 0
                                ? consultation.diagnoses.map((diagnosis) => diagnosis.label).join(", ")
                                : consultation.diagnosis_summary}
                            </span>
                          </div>
                        ) : null}
                        <MedicalInfo label="Motif" value={consultation.chief_complaint} />
                        <MedicalInfo label="Observations" value={consultation.observations} />
                        <MedicalInfo label="Traitement" value={consultation.treatment_plan} />
                        <MedicalInfo label="Recommandations" value={consultation.recommendations} />
                        {consultation.follow_up_date ? (
                          <div className="grid gap-0.5">
                            <span className="text-muted-foreground text-xs">Suivi prévu</span>
                            <span>{formatDate(consultation.follow_up_date)}</span>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {canViewPrescriptions ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Pill className="text-primary size-4" />
              Ordonnances
            </CardTitle>
            <CardDescription>Prescriptions émises et impressions disponibles.</CardDescription>
          </CardHeader>
          <CardContent>
            {dossier.prescriptions.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune ordonnance enregistrée.</p>
            ) : (
              <ul className="divide-y">
                {dossier.prescriptions.map((prescription) => (
                  <li
                    key={prescription.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {prescription.prescription_number}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(prescription.issued_at)} ·{" "}
                        {prescription.doctorName ?? "Médecin"}
                      </span>
                      {prescription.items.length > 0 ? (
                        <span className="text-muted-foreground text-xs">
                          {prescription.items.map((item) => item.medication_name).join(", ")}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${PRESCRIPTION_STATUS_CLASS[prescription.status]}`}
                      >
                        {PRESCRIPTION_STATUS_LABEL[prescription.status]}
                      </span>
                      {canPrintPrescriptions ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/reception/ordonnances/${prescription.id}`}>
                            <Printer className="size-4" />
                            Imprimer
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {canViewLabRequests ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="text-primary size-4" />
              Analyses
            </CardTitle>
            <CardDescription>Demandes d&apos;examens et analyses du patient.</CardDescription>
          </CardHeader>
          <CardContent>
            {dossier.labRequests.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune demande d&apos;analyses.</p>
            ) : (
              <ul className="divide-y">
                {dossier.labRequests.map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {request.request_number}
                        {request.priority === "urgent" ? (
                          <span className="text-destructive text-xs font-semibold uppercase">
                            Urgent
                          </span>
                        ) : null}
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${LAB_REQUEST_STATUS_CLASS[request.status]}`}
                        >
                          {LAB_REQUEST_STATUS_LABEL[request.status]}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDateTime(request.requested_at)} ·{" "}
                        {request.doctorName ?? "Médecin"}
                      </span>
                      {request.exams.length > 0 ? (
                        <span className="text-muted-foreground text-xs">
                          {request.exams.map((exam) => exam.name).join(", ")}
                        </span>
                      ) : null}
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/reception/analyses/${request.id}`}>
                        <ClipboardList className="size-4" />
                        Voir / imprimer
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {canViewMedicalRecord ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BedDouble className="text-primary size-4" />
              Hospitalisations
            </CardTitle>
            <CardDescription>Séjours hospitaliers enregistrés pour ce patient.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {dossier.hospitalizations.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune hospitalisation enregistrée.</p>
            ) : (
              <ul className="divide-y">
                {dossier.hospitalizations.map((hospitalization) => (
                  <li
                    key={hospitalization.id}
                    className="grid gap-0.5 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="text-sm font-medium">{hospitalization.reason}</span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(hospitalization.admitted_at)}
                      {hospitalization.discharged_at
                        ? ` → ${formatDateTime(hospitalization.discharged_at)}`
                        : " · en cours"}
                      {hospitalization.ward ? ` · ${hospitalization.ward}` : ""}
                    </span>
                    {hospitalization.notes ? (
                      <span className="text-sm whitespace-pre-line">{hospitalization.notes}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {canManageHospitalizations ? (
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Enregistrer une hospitalisation
                </summary>
                <form action={recordHospitalizationFormAction} className="mt-3 grid gap-3">
                  <input type="hidden" name="patientId" value={patient.id} />
                  <input
                    type="hidden"
                    name="redirectTo"
                    value={`/reception/patients/${patient.id}`}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1">
                      <Label htmlFor="admittedAt">Admission</Label>
                      <Input id="admittedAt" name="admittedAt" type="datetime-local" required />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="dischargedAt">Sortie (optionnel)</Label>
                      <Input id="dischargedAt" name="dischargedAt" type="datetime-local" />
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="ward">Service / chambre (optionnel)</Label>
                    <Input id="ward" name="ward" maxLength={120} />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="reason">Motif</Label>
                    <Input id="reason" name="reason" maxLength={300} required />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="notes">Notes (optionnel)</Label>
                    <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
                  </div>
                  <SubmitButton size="sm" className="w-fit" pendingLabel="Enregistrement…">
                    Enregistrer
                  </SubmitButton>
                </form>
              </details>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {canViewMedicalRecord ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="text-primary size-4" />
              Documents
            </CardTitle>
            <CardDescription>
              Documents médicaux rattachés au dossier (hors documents confidentiels).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {dossier.documents.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun document disponible.</p>
            ) : (
              <ul className="divide-y">
                {dossier.documents.map((document) => (
                  <li
                    key={document.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">{document.original_name}</span>
                      <span className="text-muted-foreground text-xs">
                        {DOCUMENT_CATEGORY_LABEL[document.category] ?? "Document"} ·{" "}
                        {formatDate(document.created_at)} · {formatFileSize(document.size_bytes)}
                      </span>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <a href={`/api/documents/${document.id}`} target="_blank" rel="noreferrer">
                        <Download className="size-4" />
                        Télécharger
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {patient.additional_info ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Informations complémentaires</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-line">{patient.additional_info}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Factures</CardTitle>
          <CardDescription>Les 100 dernières factures de ce patient.</CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune facture.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Utilisez « Facturer » pour créer une facture.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/reception/factures/${invoice.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-2.5 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">{invoice.invoice_number}</span>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(invoice.issued_at)} · Payé{" "}
                        {formatXof(invoice.amount_paid_xof)} · Reste{" "}
                        {formatXof(invoice.balance_xof)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm">{formatXof(invoice.total_xof)}</span>
                      <InvoiceStatusBadge status={invoice.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
