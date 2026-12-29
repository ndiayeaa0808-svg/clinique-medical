"use client";

import { WifiOff } from "lucide-react";

import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { usePendingOfflineTickets } from "@/components/reception/use-pending-offline-tickets";
import type { OfflineTicket } from "@/lib/offline/tickets";
import { formatSlotTime } from "@/lib/utils/format";
import type { QueueTicketStatus } from "@/types/database";

export type QueueTicketView = {
  id: string;
  ticket_number: string;
  status: QueueTicketStatus;
  issued_at: string;
  visit_type: string;
  notes: string | null;
  patient: {
    first_name: string;
    last_name: string;
    patient_number?: string | null;
  } | null;
  doctorName: string | null;
  serviceName: string | null;
};

type QueueItem =
  | { kind: "offline"; ticket: OfflineTicket; rank: number; time: number }
  | { kind: "server"; ticket: QueueTicketView; rank: number; time: number };

const STATUS_RANK: Record<QueueTicketStatus, number> = {
  waiting: 0,
  called: 1,
  in_consultation: 2,
  completed: 3,
  no_show: 4,
  cancelled: 5,
};

function sortedItems(
  serverTickets: QueueTicketView[],
  pendingTickets: OfflineTicket[],
): QueueItem[] {
  return [
    ...pendingTickets.map<QueueItem>((ticket) => ({
      kind: "offline",
      ticket,
      rank: 0,
      time: Date.parse(ticket.createdAt) || 0,
    })),
    ...serverTickets.map<QueueItem>((ticket) => ({
      kind: "server",
      ticket,
      rank: STATUS_RANK[ticket.status],
      time: Date.parse(ticket.issued_at) || 0,
    })),
  ].sort((a, b) => a.rank - b.rank || a.time - b.time);
}

function patientName(ticket: { first_name: string; last_name: string } | null): string {
  return ticket ? `${ticket.first_name} ${ticket.last_name}` : "Patient";
}

export function LiveCompactQueueList({
  tickets,
  secondaryField,
  emptyVariant,
  emptyTitle,
  emptyDescription,
  limit = 6,
}: {
  tickets: QueueTicketView[];
  secondaryField: "doctor" | "service";
  emptyVariant: "card" | "text";
  emptyTitle: string;
  emptyDescription?: string;
  limit?: number;
}) {
  const pendingTickets = usePendingOfflineTickets();
  const items = sortedItems(tickets, pendingTickets).slice(0, limit);

  if (items.length === 0) {
    if (emptyVariant === "text") {
      return <p className="text-muted-foreground text-sm">{emptyTitle}</p>;
    }
    return (
      <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
        <p className="text-sm font-medium">{emptyTitle}</p>
        {emptyDescription ? (
          <p className="text-muted-foreground mt-1 text-xs">{emptyDescription}</p>
        ) : null}
      </div>
    );
  }

  return (
    <ul className="divide-y">
      {items.map((item) => {
        if (item.kind === "offline") {
          const ticket = item.ticket;
          const secondary =
            secondaryField === "service"
              ? ticket.services.length > 0
                ? ticket.services.join(", ")
                : "Service non précisé"
              : (ticket.doctorName ?? "Praticien non assigné");
          return (
            <li
              key={`offline-${ticket.id}`}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-14 shrink-0 rounded-md bg-amber-500/15 py-0.5 text-center text-xs font-semibold text-amber-700 tabular-nums">
                  {ticket.number}
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <span className="truncate text-sm font-medium">{ticket.patientName}</span>
                  <span className="text-muted-foreground truncate text-xs">
                    {secondary} · {formatSlotTime(ticket.createdAt)}
                  </span>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700">
                <WifiOff className="size-3" aria-hidden="true" />
                Hors ligne
              </span>
            </li>
          );
        }

        const ticket = item.ticket;
        const secondary =
          secondaryField === "service"
            ? (ticket.serviceName ?? "Service non précisé")
            : (ticket.doctorName ?? "Praticien non assigné");
        return (
          <li
            key={ticket.id}
            className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="bg-primary/10 text-primary w-14 shrink-0 rounded-md py-0.5 text-center text-xs font-semibold tabular-nums">
                {ticket.ticket_number}
              </span>
              <div className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm font-medium">{patientName(ticket.patient)}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {secondary} · {formatSlotTime(ticket.issued_at)}
                </span>
              </div>
            </div>
            <QueueStatusBadge status={ticket.status} />
          </li>
        );
      })}
    </ul>
  );
}
