import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  ChevronLeft,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  ReceiptText,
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
import { setPatientArchiveFormAction } from "@/lib/actions/patients";
import { requirePermission } from "@/lib/auth/session";
import { getPatientInvoices } from "@/lib/services/billing";
import {
  getPatientAppointmentsWithNow,
  getReceptionPatient,
} from "@/lib/services/reception";
import { formatDate, formatSlotTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Dossier patient",
};

const SEX_LABEL: Record<string, string> = {
  M: "Masculin",
  F: "Féminin",
  other: "Autre",
  unknown: "Non renseigné",
};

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
  const invoices = await getPatientInvoices(patient.id);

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
                        {formatDate(invoice.issued_at)}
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
