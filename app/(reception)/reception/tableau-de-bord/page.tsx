import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Hourglass,
  ReceiptText,
  TicketPlus,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getPendingInvoices } from "@/lib/services/billing";
import { getQueueBoard } from "@/lib/services/queue";
import { getReceptionDay } from "@/lib/services/reception";
import {
  formatDateTime,
  formatIsoDateLong,
  formatSlotTime,
  formatXof,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Tableau de bord réception",
};

const ACTIVE_QUEUE_STATUSES = new Set(["waiting", "called", "in_consultation"]);

export default async function ReceptionDashboardPage() {
  const session = await requirePermission("dashboard.view");
  const { profile, permissions } = session;
  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";

  const today = todayInDakar();
  const canQueue = permissions.includes("queue.view");
  const canAppointments = permissions.includes("appointments.view");
  const canInvoices = permissions.includes("invoices.view");
  const canCreateTicket = permissions.includes("queue.ticket.create");

  const [queue, dayAppointments, pendingInvoices] = await Promise.all([
    canQueue ? getQueueBoard(today) : Promise.resolve(null),
    canAppointments ? getReceptionDay(today) : Promise.resolve([]),
    canInvoices ? getPendingInvoices(50) : Promise.resolve([]),
  ]);

  const activeDay = dayAppointments.filter(
    (appointment) => appointment.status !== "cancelled" && appointment.status !== "no_show",
  );
  const activeTickets = (queue?.tickets ?? []).filter((ticket) =>
    ACTIVE_QUEUE_STATUSES.has(ticket.status),
  );
  const totalDue = pendingInvoices.reduce((sum, invoice) => sum + invoice.balance_xof, 0);

  const stats = [
    {
      label: "Patients dans le circuit",
      value: queue?.active ?? 0,
      icon: Users,
    },
    {
      label: "Rendez-vous aujourd'hui",
      value: activeDay.length,
      icon: CalendarDays,
    },
    {
      label: "Dossiers à encaisser",
      value: pendingInvoices.length,
      icon: Hourglass,
    },
    {
      label: "Reste à encaisser",
      value: formatXof(totalDue),
      icon: Wallet,
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="text-muted-foreground text-sm">
            Vue d&apos;ensemble de l&apos;accueil ·{" "}
            <span className="capitalize">{formatIsoDateLong(today)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/reception">
              <UserPlus className="size-4" />
              Guichet
            </Link>
          </Button>
          {canCreateTicket ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/reception/file-attente/nouveau">
                <TicketPlus className="size-4" />
                Nouveau ticket
              </Link>
            </Button>
          ) : null}
          {canAppointments ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/reception/planning">
                <CalendarDays className="size-4" />
                Planning
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="gap-2 py-4">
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

      <div className="grid gap-6 lg:grid-cols-2">
        {canQueue ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="text-primary size-4" />
                File d&apos;attente du jour
              </CardTitle>
              <CardDescription>
                {activeTickets.length} patient{activeTickets.length > 1 ? "s" : ""} en attente ou en
                consultation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeTickets.length === 0 ? (
                <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                  <p className="text-sm font-medium">Aucun patient dans le circuit.</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Les patients enregistrés au guichet apparaîtront ici.
                  </p>
                </div>
              ) : (
                <ul className="divide-y">
                  {activeTickets.slice(0, 6).map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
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
                            {ticket.doctorName ?? "Praticien non assigné"} ·{" "}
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
                  Voir toute la file
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {canAppointments ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="text-primary size-4" />
                Rendez-vous du jour
              </CardTitle>
              <CardDescription>
                {activeDay.length} rendez-vous actif{activeDay.length > 1 ? "s" : ""}{" "}
                aujourd&apos;hui.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeDay.length === 0 ? (
                <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                  <p className="text-sm font-medium">Aucun rendez-vous aujourd&apos;hui.</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Consultez le planning pour les prochains jours.
                  </p>
                </div>
              ) : (
                <ul className="divide-y">
                  {activeDay.slice(0, 6).map((appointment) => (
                    <li
                      key={appointment.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="bg-muted w-14 shrink-0 rounded-md py-0.5 text-center text-xs font-medium tabular-nums">
                          {formatSlotTime(appointment.starts_at)}
                        </span>
                        <div className="grid min-w-0 gap-0.5">
                          <span className="truncate text-sm font-medium">
                            {appointment.patient
                              ? `${appointment.patient.first_name} ${appointment.patient.last_name}`
                              : "Patient"}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {appointment.doctorName ?? "Praticien"}
                            {appointment.serviceName ? ` · ${appointment.serviceName}` : ""}
                          </span>
                        </div>
                      </div>
                      <AppointmentStatusBadge status={appointment.status} />
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/reception/planning">
                  Ouvrir le planning
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>

      {canInvoices ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ReceiptText className="text-primary size-4" />
              Dossiers en attente d&apos;encaissement
            </CardTitle>
            <CardDescription>
              {pendingInvoices.length} dossier{pendingInvoices.length > 1 ? "s" : ""} ·{" "}
              {formatXof(totalDue)} restant à encaisser.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pendingInvoices.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun dossier en attente.</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Les factures non soldées apparaîtront ici.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {pendingInvoices.slice(0, 5).map((invoice) => (
                  <li
                    key={invoice.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {invoice.patient
                          ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                          : "Patient inconnu"}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {invoice.serviceLabel ?? "Prestation"} · {formatDateTime(invoice.issued_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold">
                        {formatXof(invoice.balance_xof)}
                      </span>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/reception/factures/${invoice.id}`}>Détails</Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Button asChild size="sm" variant="outline" className="mt-3">
              <Link href="/reception/accueil">Ouvrir l&apos;accueil</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
