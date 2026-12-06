import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  ReceiptText,
  Stethoscope,
  TicketPlus,
  UserCheck,
} from "lucide-react";

import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getQueueBoard } from "@/lib/services/queue";
import { getReceptionDay } from "@/lib/services/reception";
import { formatIsoDateLong, formatSlotTime, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Espace réception",
};

export default async function ReceptionDashboardPage() {
  const { profile, permissions } = await requireRole(["receptionist", "admin"]);
  const today = todayInDakar();
  const [entries, queue] = await Promise.all([getReceptionDay(today), getQueueBoard(today)]);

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
          {canCreateTicket ? (
            <Button asChild size="sm">
              <Link href="/reception/file-attente/nouveau">
                <TicketPlus className="size-4" />
                Générer un ticket
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/planning">
              <CalendarDays className="size-4" />
              Planning
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/file-attente">
              <UserCheck className="size-4" />
              File d&apos;attente
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/factures">
              <ReceiptText className="size-4" />
              Factures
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
