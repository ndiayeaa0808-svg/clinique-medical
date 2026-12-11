import type { Metadata } from "next";
import Link from "next/link";
import {
  Banknote,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  ReceiptText,
  Search,
  Stethoscope,
  TicketPlus,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { PatientQuickForm } from "@/components/reception/patient-quick-form";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getOutstandingInvoices } from "@/lib/services/billing";
import { getCashSummary } from "@/lib/services/cash";
import { getQueueBoard } from "@/lib/services/queue";
import { getReceptionDay } from "@/lib/services/reception";
import { formatIsoDateLong, formatSlotTime, formatXof, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Guichet",
};

export default async function ReceptionDashboardPage() {
  const { profile, permissions } = await requirePermission("dashboard.view");
  const today = todayInDakar();
  const canViewRevenue =
    permissions.includes("revenue.view") || permissions.includes("payments.view");
  const [entries, queue, outstanding, cash] = await Promise.all([
    getReceptionDay(today),
    getQueueBoard(today),
    getOutstandingInvoices(5),
    canViewRevenue ? getCashSummary(profile.id) : Promise.resolve(null),
  ]);

  const activeAppointments = entries.filter(
    (entry) => entry.status !== "cancelled" && entry.status !== "no_show",
  );
  const toConfirm = activeAppointments.filter((entry) => entry.status === "pending").length;
  const queueActive = queue.tickets.filter(
    (ticket) =>
      ticket.status === "waiting" ||
      ticket.status === "called" ||
      ticket.status === "in_consultation",
  );
  const canCreateTicket = permissions.includes("queue.ticket.create");
  const canCreatePatient = permissions.includes("patients.create");

  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";

  const stats = [
    { label: "Rendez-vous du jour", value: activeAppointments.length, icon: CalendarCheck },
    { label: "En attente", value: queue.counts.waiting, icon: Clock },
    { label: "Appelés", value: queue.counts.called, icon: UserCheck },
    { label: "En consultation", value: queue.counts.in_consultation, icon: Stethoscope },
    { label: "Terminés", value: queue.counts.completed, icon: CheckCircle2 },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="text-muted-foreground text-sm capitalize">{formatIsoDateLong(today)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/reception/accueil">
              <Wallet className="size-4" />
              Arrivées &amp; encaissement
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/reception/guichet">
              <Search className="size-4" />
              Guichet express
            </Link>
          </Button>
          {canCreatePatient ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/reception/patients/nouveau">
                <UserPlus className="size-4" />
                Nouveau patient
              </Link>
            </Button>
          ) : null}
          {canCreateTicket ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/reception/file-attente">
                <TicketPlus className="size-4" />
                File d&apos;attente
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/planning">
              <CalendarDays className="size-4" />
              Planning
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="gap-3 py-4">
              <CardContent className="flex items-center gap-3 px-4">
                <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
                  <Icon className="size-4" />
                </span>
                <div className="grid">
                  <span className="text-2xl leading-none font-semibold">{stat.value}</span>
                  <span className="text-muted-foreground text-xs">{stat.label}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {cash ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Banknote className="text-primary size-4" />
              Encaissements
            </CardTitle>
            <CardDescription>
              Montants confirmés au comptoir, avant ou après la consultation.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  label: "Encaissé aujourd'hui",
                  value: cash.todayTotal,
                  count: cash.todayCount,
                },
                {
                  label: "Mes encaissements",
                  value: cash.myTodayTotal,
                  count: cash.myTodayCount,
                },
                {
                  label: "Encaissé ce mois",
                  value: cash.monthTotal,
                  count: cash.monthCount,
                },
              ].map((entry) => (
                <div key={entry.label} className="bg-muted/40 rounded-lg border p-3">
                  <p className="text-muted-foreground text-xs">{entry.label}</p>
                  <p className="text-xl font-semibold">{formatXof(entry.value)}</p>
                  <p className="text-muted-foreground text-xs">
                    {entry.count} opération{entry.count > 1 ? "s" : ""}
                  </p>
                </div>
              ))}
            </div>
            {cash.todayCount > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs">
                {cash.byMethod
                  .filter((entry) => entry.count > 0)
                  .map((entry) => (
                    <span
                      key={entry.method}
                      className="bg-background rounded-full border px-2 py-1"
                    >
                      {PAYMENT_METHOD_LABEL[entry.method]} · {formatXof(entry.total)}
                    </span>
                  ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-primary size-4" />
              Enregistrement rapide
            </CardTitle>
            <CardDescription>
              Créez un dossier en quelques secondes. Les doublons sont détectés automatiquement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canCreatePatient ? (
              <PatientQuickForm />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas la permission d&apos;enregistrer un patient.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="text-primary size-4" />
              Rechercher un patient
            </CardTitle>
            <CardDescription>Nom, téléphone, email ou numéro de dossier.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <form method="get" action="/reception/guichet" className="flex flex-wrap gap-2">
              <Input
                name="q"
                placeholder="Ex. : Diallo, 77 000 00 00…"
                aria-label="Rechercher un patient"
                className="min-w-0 flex-1"
              />
              <Button type="submit" variant="outline">
                <Search className="size-4" />
                Rechercher
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/reception/patients">
                  <Users className="size-4" />
                  Tous les patients
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/reception/file-attente">
                  <UserCheck className="size-4" />
                  File d&apos;attente
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/reception/caisse">
                  <ReceiptText className="size-4" />
                  Caisse
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="text-primary size-4" />
            File d&apos;attente du jour
          </CardTitle>
          <CardDescription>
            Tickets d&apos;accueil en attente, appelés ou en consultation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {queueActive.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun patient dans le circuit.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Générez un ticket d&apos;accueil à l&apos;arrivée d&apos;un patient.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {queueActive.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="bg-primary/10 text-primary w-16 rounded-md py-1 text-center text-sm font-semibold tabular-nums">
                      {ticket.ticket_number}
                    </span>
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {ticket.patient
                          ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                          : "Patient"}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {ticket.doctorName ?? "Praticien non précisé"}
                        {ticket.serviceName ? ` · ${ticket.serviceName}` : ""}
                        {` · ${formatSlotTime(ticket.issued_at)}`}
                      </span>
                    </div>
                  </div>
                  <QueueStatusBadge status={ticket.status} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="text-primary size-4" />
            Soldes à encaisser
          </CardTitle>
          <CardDescription>Factures avec un reste à payer.</CardDescription>
        </CardHeader>
        <CardContent>
          {outstanding.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun solde en attente.</p>
          ) : (
            <ul className="divide-y">
              {outstanding.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/reception/factures/${invoice.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">{invoice.invoice_number}</span>
                      <span className="text-muted-foreground text-xs">
                        {invoice.patient
                          ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                          : "Patient"}
                        {` · reste ${formatXof(invoice.balance_xof)}`}
                      </span>
                    </div>
                    <span className="text-sm font-medium">{formatXof(invoice.total_xof)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Button asChild size="sm" variant="outline" className="mt-3">
            <Link href="/reception/factures?statut=unpaid">Voir toutes les factures</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Prochains rendez-vous à confirmer</CardTitle>
          <CardDescription>Demandes en attente de confirmation.</CardDescription>
        </CardHeader>
        <CardContent>
          {toConfirm === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune demande en attente.</p>
          ) : (
            <ul className="divide-y">
              {activeAppointments
                .filter((entry) => entry.status === "pending")
                .map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {formatSlotTime(entry.starts_at)} ·{" "}
                        {entry.patient
                          ? `${entry.patient.first_name} ${entry.patient.last_name}`
                          : "Patient"}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {entry.doctorName ?? "Praticien"}
                        {entry.patient?.phone ? ` · ${entry.patient.phone}` : ""}
                      </span>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/reception/planning">Traiter</Link>
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
