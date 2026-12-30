import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Hourglass,
  ReceiptText,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import {
  LivePendingCountLabel,
  LivePendingNumber,
} from "@/components/reception/live-offline-metrics";
import {
  LiveQueueCardDescription,
  LiveQueueCount,
} from "@/components/reception/live-queue-summary";
import { LiveCompactQueueList } from "@/components/reception/live-queue-tickets";
import { ActivityIndicatorsCard } from "@/components/shared/activity-indicators";
import { ActivityPeriodControls } from "@/components/shared/activity-period-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  getOutstandingInvoicesSummary,
  getPeriodActivity,
  getRestrictedActivityTotals,
  resolveActivityPeriod,
} from "@/lib/services/admin-stats";
import { getPendingInvoices } from "@/lib/services/billing";
import { getQueueBoard } from "@/lib/services/queue";
import { getReceptionDay } from "@/lib/services/reception";
import {
  addDaysToIsoDate,
  formatDateTime,
  formatIsoDateLong,
  formatSlotTime,
  formatXof,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Tableau de bord réception",
};

const ACTIVE_QUEUE_STATUSES = new Set(["waiting", "called", "in_consultation"]);

export default async function ReceptionDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; date?: string }>;
}) {
  const session = await requirePermission("dashboard.view");
  const { profile, permissions } = session;
  const query = await searchParams;
  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";
  const period = resolveActivityPeriod(query.periode);
  const selectedDate = query.date && isValidIsoDate(query.date) ? query.date : todayInDakar();

  const today = todayInDakar();
  const canQueue = permissions.includes("queue.view");
  const canAppointments = permissions.includes("appointments.view");
  const canInvoices = permissions.includes("invoices.view");

  const [
    queue,
    dayAppointments,
    pendingInvoices,
    activityBase,
    restrictedActivity,
    outstanding,
  ] = await Promise.all([
    canQueue ? getQueueBoard(today) : Promise.resolve(null),
    canAppointments ? getReceptionDay(today) : Promise.resolve([]),
    canInvoices ? getPendingInvoices(50) : Promise.resolve([]),
    getPeriodActivity(period, selectedDate),
    profile.clinic_id
      ? getRestrictedActivityTotals(period, selectedDate, profile.clinic_id)
      : Promise.resolve({ consultations: 0, expenses: 0 }),
    getOutstandingInvoicesSummary(),
  ]);

  const activity = {
    ...activityBase,
    consultations: restrictedActivity.consultations,
    expenses: restrictedActivity.expenses,
    net: activityBase.revenue - restrictedActivity.expenses,
  };

  const activeDay = dayAppointments.filter(
    (appointment) => appointment.status !== "cancelled" && appointment.status !== "no_show",
  );
  const activeTickets = (queue?.tickets ?? []).filter((ticket) =>
    ACTIVE_QUEUE_STATUSES.has(ticket.status),
  );
  const totalDue = pendingInvoices.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const todayRange = { startDate: today, endDate: addDaysToIsoDate(today, 1) };

  const stats = [
    {
      label: "Patients dans le circuit",
      value: canQueue ? <LiveQueueCount base={queue?.active ?? 0} /> : 0,
      icon: Users,
    },
    {
      label: "Rendez-vous aujourd'hui",
      value: (
        <LivePendingNumber
          base={activeDay.length}
          metric="appointments"
          range={todayRange}
        />
      ),
      icon: CalendarDays,
    },
    {
      label: "Dossiers à encaisser",
      value: (
        <LivePendingNumber
          base={pendingInvoices.length}
          metric="openInvoices"
          range={todayRange}
        />
      ),
      icon: Hourglass,
    },
    {
      label: "Reste à encaisser",
      value: (
        <LivePendingNumber
          base={totalDue}
          metric="outstanding"
          format="xof"
          range={todayRange}
        />
      ),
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
              Accueil &amp; guichet
            </Link>
          </Button>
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

      <div className="flex justify-end">
        <ActivityPeriodControls
          period={period}
          selectedDate={selectedDate}
          basePath="/reception/tableau-de-bord"
        />
      </div>

      <ActivityIndicatorsCard
        current={activity}
        outstandingTotal={outstanding.total}
        openInvoices={outstanding.openInvoices}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {canQueue ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="text-primary size-4" />
                Patients en attente
              </CardTitle>
              <CardDescription>
                <LiveQueueCardDescription base={activeTickets.length} mode="dashboard" />
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LiveCompactQueueList
                tickets={activeTickets}
                secondaryField="doctor"
                emptyVariant="card"
                emptyTitle="Aucun patient dans le circuit."
                emptyDescription="Les patients enregistrés au guichet apparaîtront ici."
              />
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
                <LivePendingCountLabel
                  base={activeDay.length}
                  metric="appointments"
                  range={todayRange}
                  singular="rendez-vous actif"
                  plural="rendez-vous actifs"
                />{" "}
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
              <LivePendingCountLabel
                base={pendingInvoices.length}
                metric="openInvoices"
                range={todayRange}
                singular="dossier"
                plural="dossiers"
              />{" "}
              à{" "}
              <LivePendingNumber
                base={totalDue}
                metric="outstanding"
                format="xof"
                range={todayRange}
              />{" "}
              restant à encaisser.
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
              <Link href="/reception">Ouvrir l&apos;accueil &amp; guichet</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
