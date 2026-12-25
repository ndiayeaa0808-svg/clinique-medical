import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Clock,
  Hourglass,
  Phone,
  Search,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { GuichetRegisterForm } from "@/components/reception/guichet-register-form";
import { OfflineReceiptForm } from "@/components/reception/offline-receipt-form";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { INVOICE_STATUS_CLASS, INVOICE_STATUS_LABEL } from "@/lib/billing/status";
import { getPendingInvoices } from "@/lib/services/billing";
import {
  getActiveServices,
  getClinicSettings,
  getDoctorServiceMap,
  getPublicDoctors,
} from "@/lib/services/public";
import { getQueueBoard } from "@/lib/services/queue";
import { searchReceptionPatients } from "@/lib/services/reception";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  formatIsoDateLong,
  formatSlotTime,
  formatXof,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Accueil & guichet",
};

type SearchParams = {
  q?: string;
  erreur?: string;
  ok?: string;
  existant?: string;
  facture?: string;
};

const ACTIVE_STATUSES = new Set(["waiting", "called", "in_consultation"]);

const PAYMENT_METHODS = [
  { value: "cash", label: "Espèces" },
  { value: "wave", label: "Wave" },
  { value: "orange_money", label: "Orange Money" },
  { value: "other", label: "Autre" },
];

export default async function ReceptionHomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const query = await searchParams;
  const today = todayInDakar();
  const term = query.q?.trim() ?? "";

  const [services, doctors, doctorIdsByService, queue, pending, patients, clinic] =
    await Promise.all([
      getActiveServices(),
      getPublicDoctors(),
      getDoctorServiceMap(),
      getQueueBoard(today),
      getPendingInvoices(50),
      session.permissions.includes("patients.view")
        ? searchReceptionPatients(term)
        : Promise.resolve([]),
      getClinicSettings(),
    ]);

  const doctorNameById = new Map(
    doctors.map((doctor) => [doctor.id, `Dr ${doctor.first_name} ${doctor.last_name}`]),
  );

  const serviceOptions = services.map((service) => ({
    id: service.id,
    name: service.name,
    price_xof: service.price_xof,
    doctors: (doctorIdsByService[service.id] ?? [])
      .map((doctorId) => ({
        id: doctorId,
        name: doctorNameById.get(doctorId) ?? "Médecin",
      }))
      .filter((doctor) => doctorNameById.has(doctor.id)),
  }));

  const canRegister =
    session.permissions.includes("patients.create") &&
    session.permissions.includes("invoices.create") &&
    session.permissions.includes("queue.ticket.create");
  const canCreatePatient = session.permissions.includes("patients.create");
  const canPay = session.permissions.includes("payments.create");

  const activeTickets = queue.tickets.filter((ticket) => ACTIVE_STATUSES.has(ticket.status));
  const totalDue = pending.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const highlighted = query.facture;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Accueil &amp; guichet</h1>
          <p className="text-muted-foreground text-sm">
            Enregistrez un arrivant (facture + ticket), retrouvez un patient déjà enregistré ou
            encaissez un dossier en attente.{" "}
            <span className="capitalize">{formatIsoDateLong(today)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/file-attente">
              <Clock className="size-4" />
              File d&apos;attente
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/planning">Rendez-vous</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/factures?statut=unpaid">Factures impayées</Link>
          </Button>
        </div>
      </div>

      {query.ok ? (
        <FormAlert
          variant="success"
          message={
            query.existant
              ? "Dossier existant réutilisé : une nouvelle facture a été ajoutée aux dossiers en attente."
              : "Arrivant enregistré : le dossier est en attente d'encaissement."
          }
        />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Users className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{activeTickets.length}</span>
              <span className="text-muted-foreground text-xs">Patients dans le circuit</span>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Hourglass className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{pending.length}</span>
              <span className="text-muted-foreground text-xs">Dossiers à encaisser</span>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Wallet className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{formatXof(totalDue)}</span>
              <span className="text-muted-foreground text-xs">Reste à encaisser</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-primary size-4" />
              Étape 1 · Enregistrer un arrivant
            </CardTitle>
            <CardDescription>
              Identité du patient et service souhaité. La facture et le ticket d&apos;attente sont
              créés immédiatement, avec encaissement immédiat ou différé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canRegister ? (
              <GuichetRegisterForm services={serviceOptions} clinicName={clinic.name} />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas les droits nécessaires pour enregistrer un arrivant.
              </p>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6">
          <Card id="rechercher-patient">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="text-primary size-4" />
                Patient déjà enregistré
              </CardTitle>
              <CardDescription>
                Retrouvez un patient pour encaisser, prendre un rendez-vous ou générer un ticket.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <form method="get" action="/reception" className="flex flex-wrap gap-2">
                <Input
                  name="q"
                  defaultValue={term}
                  placeholder="Nom, téléphone, dossier…"
                  aria-label="Rechercher un patient"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" variant="outline">
                  <Search className="size-4" />
                  Rechercher
                </Button>
              </form>

              {patients.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {term ? "Aucun patient trouvé." : "Aucun patient enregistré pour le moment."}
                </p>
              ) : (
                <ul className="max-h-72 divide-y overflow-y-auto">
                  {patients.slice(0, 8).map((patient) => (
                    <li key={patient.id}>
                      <Link
                        href={`/reception/guichet/${patient.id}`}
                        className="hover:bg-accent -mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors"
                      >
                        <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full">
                          <UserRound className="size-4" />
                        </span>
                        <span className="grid min-w-0 gap-0.5">
                          <span className="truncate text-sm font-medium">
                            {patient.first_name} {patient.last_name}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {patient.patient_number}
                            {patient.phone ? ` · ${patient.phone}` : ""}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button asChild size="sm" variant="ghost">
                  <Link href="/reception/patients">
                    Tous les patients
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                {canCreatePatient ? (
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/reception/patients/nouveau">
                      <UserPlus className="size-4" />
                      Nouveau dossier
                    </Link>
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="text-primary size-4" />
                Patients en attente
              </CardTitle>
              <CardDescription>
                {activeTickets.length} patient{activeTickets.length > 1 ? "s" : ""} dans le circuit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeTickets.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun patient en attente pour le moment.
                </p>
              ) : (
                <ul className="divide-y">
                  {activeTickets.slice(0, 6).map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="bg-primary/10 text-primary w-14 rounded-md py-0.5 text-center text-xs font-semibold tabular-nums">
                          {ticket.ticket_number}
                        </span>
                        <div className="grid min-w-0 gap-0.5">
                          <span className="truncate text-sm font-medium">
                            {ticket.patient
                              ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                              : "Patient"}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {ticket.serviceName ?? "Service non précisé"} ·{" "}
                            {formatSlotTime(ticket.issued_at)}
                          </span>
                        </div>
                      </div>
                      <QueueStatusBadge status={ticket.status} />
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/reception/file-attente">
                  <Clock className="size-4" />
                  Voir toute la file
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Hourglass className="text-primary size-4" />
            Dossiers en attente d&apos;encaissement
          </CardTitle>
          <CardDescription>
            Encaissez maintenant ou plus tard, avant comme après la consultation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun dossier en attente.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les arrivants enregistrés apparaîtront ici jusqu&apos;à leur encaissement.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {pending.map((invoice) => {
                const patient = invoice.patient;
                return (
                  <li
                    key={invoice.id}
                    className={cn(
                      "grid gap-3 py-4 first:pt-0 last:pb-0",
                      highlighted === invoice.id && "bg-primary/5 -mx-3 rounded-md px-3",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="grid min-w-0 gap-0.5">
                        <Link
                          href={patient ? `/reception/patients/${patient.id}` : "#"}
                          className="truncate text-sm font-medium hover:underline"
                        >
                          {patient
                            ? `${patient.first_name} ${patient.last_name}`
                            : "Patient inconnu"}
                        </Link>
                        <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                          {patient?.patient_number ? <span>{patient.patient_number}</span> : null}
                          {patient?.phone ? (
                            <span className="flex items-center gap-1">
                              <Phone className="size-3" />
                              {patient.phone}
                            </span>
                          ) : null}
                          <span>{formatDateTime(invoice.issued_at)}</span>
                        </span>
                        <span className="text-xs font-medium">
                          {invoice.serviceLabel ?? "Prestation"}
                        </span>
                      </div>
                      <div className="grid gap-1 text-right">
                        <span className="text-sm font-semibold">
                          {formatXof(invoice.balance_xof)}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          reste · total {formatXof(invoice.total_xof)}
                        </span>
                        <span
                          className={cn(
                            "ml-auto inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                            INVOICE_STATUS_CLASS[invoice.status],
                          )}
                        >
                          {INVOICE_STATUS_LABEL[invoice.status]}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canPay ? (
                        <OfflineReceiptForm
                          operation="pay_invoice_balance"
                          label="Encaissement du solde"
                          className="flex flex-wrap items-center gap-2"
                          receipt={{
                            patientName: patient
                              ? `${patient.first_name} ${patient.last_name}`
                              : "Patient",
                            patientNumber: patient?.patient_number ?? null,
                            invoiceNumber: invoice.invoice_number,
                            clinicName: clinic.name,
                            totalXof: invoice.total_xof,
                            balanceBeforeXof: invoice.balance_xof,
                            amountXof: invoice.balance_xof,
                            method: "cash",
                          }}
                        >
                          <input type="hidden" name="invoiceId" value={invoice.id} />
                          <input type="hidden" name="redirectTo" value="/reception" />
                          <select
                            name="method"
                            defaultValue="cash"
                            aria-label={`Mode de paiement pour ${patient ? `${patient.first_name} ${patient.last_name}` : invoice.invoice_number}`}
                            className="border-input h-8 rounded-md border bg-transparent px-2 text-xs"
                          >
                            {PAYMENT_METHODS.map((method) => (
                              <option key={method.value} value={method.value}>
                                {method.label}
                              </option>
                            ))}
                          </select>
                          <SubmitButton size="sm" pendingLabel="Encaissement…">
                            <Banknote className="size-4" />
                            Encaisser {formatXof(invoice.balance_xof)}
                          </SubmitButton>
                        </OfflineReceiptForm>
                      ) : null}
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/reception/factures/${invoice.id}`}>
                          Détails
                          <ArrowRight className="size-4" />
                        </Link>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
