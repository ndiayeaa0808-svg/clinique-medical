import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock, UserPlus, UserRound } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { QueueStatusActions } from "@/components/reception/queue-status-actions";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getQueueBoard } from "@/lib/services/queue";
import { formatIsoDateLong, formatSlotTime, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Accueil et file d'attente",
};

type SearchParams = { erreur?: string; ok?: string };

const ACTIVE_STATUSES = new Set(["waiting", "called", "in_consultation"]);

export default async function ReceptionQueuePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const query = await searchParams;
  const today = todayInDakar();
  const { tickets, counts, active } = await getQueueBoard(today);
  const redirectTo = "/reception/file-attente";
  const canManage = session.permissions.includes("queue.manage");
  const canCreate = session.permissions.includes("queue.ticket.create");

  const cards = [
    { label: "En attente", value: counts.waiting },
    { label: "Appelés", value: counts.called },
    { label: "En consultation", value: counts.in_consultation },
    { label: "Terminés", value: counts.completed },
    { label: "Absents / annulés", value: counts.no_show + counts.cancelled },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Clock className="text-primary size-5" />
            Accueil et file d&apos;attente
          </h1>
          <p className="text-muted-foreground text-sm capitalize">{formatIsoDateLong(today)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate ? (
            <Button asChild size="sm">
              <Link href="/reception">
                <UserPlus className="size-4" />
                Accueillir un patient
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

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.ok ? <FormAlert variant="success" message={query.ok} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => (
          <Card key={card.label} className="gap-2 py-4">
            <CardContent className="px-4">
              <p className="text-2xl font-semibold">{card.value}</p>
              <p className="text-muted-foreground text-xs">{card.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {active} passage{active > 1 ? "s" : ""} dans le circuit
          </CardTitle>
          <CardDescription>
            Tickets du jour, dans l&apos;ordre d&apos;arrivée. Le ticket d&apos;accueil est distinct du
            ticket de caisse.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tickets.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun ticket aujourd&apos;hui.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Enregistrez un arrivant depuis l&apos;accueil &amp; guichet pour lui attribuer un
                ticket.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {tickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[auto_1fr_auto]"
                >
                  <div className="flex flex-col items-center justify-center gap-1">
                    <span className="bg-primary/10 text-primary w-20 rounded-md py-1 text-center text-lg font-semibold tabular-nums">
                      {ticket.ticket_number}
                    </span>
                    <span className="text-muted-foreground text-[11px] tabular-nums">
                      {formatSlotTime(ticket.issued_at)}
                    </span>
                  </div>

                  <div className="grid gap-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <UserRound className="text-muted-foreground size-4" />
                      {ticket.patient
                        ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                        : "Patient"}
                      {ticket.patient?.patient_number ? (
                        <span className="text-muted-foreground font-normal">
                          · {ticket.patient.patient_number}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {ticket.doctorName ?? "Praticien non précisé"}
                      {ticket.serviceName ? ` · ${ticket.serviceName}` : ""}
                      {ticket.visit_type === "with_appointment" ? " · Avec rendez-vous" : " · Sans rendez-vous"}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <QueueStatusBadge status={ticket.status} />
                      {ticket.notes ? (
                        <span className="text-muted-foreground text-xs">{ticket.notes}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 md:items-end">
                    {canManage && ACTIVE_STATUSES.has(ticket.status) ? (
                      <QueueStatusActions
                        ticketId={ticket.id}
                        status={ticket.status}
                        redirectTo={redirectTo}
                      />
                    ) : null}
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/reception/file-attente/${ticket.id}`}>Voir le ticket</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
