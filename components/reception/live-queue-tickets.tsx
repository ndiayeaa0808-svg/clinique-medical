"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  WifiOff,
  type LucideIcon,
} from "lucide-react";

import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { useOfflineTicketItems } from "@/components/reception/use-pending-offline-tickets";
import type { OfflineTicketItem, OfflineTicketSyncStatus } from "@/lib/offline/tickets";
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
  | { kind: "offline"; item: OfflineTicketItem; rank: number; time: number }
  | { kind: "server"; ticket: QueueTicketView; rank: number; time: number };

const STATUS_RANK: Record<QueueTicketStatus, number> = {
  waiting: 0,
  called: 1,
  in_consultation: 2,
  completed: 3,
  no_show: 4,
  cancelled: 5,
};

const SYNC_BADGE: Record<
  OfflineTicketSyncStatus,
  { label: string; title: string; className: string; Icon: LucideIcon; spin?: boolean }
> = {
  pending: {
    label: "Hors ligne",
    title: "Enregistré localement · en attente de synchronisation",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-700",
    Icon: WifiOff,
  },
  syncing: {
    label: "Synchronisation…",
    title: "Synchronisation en cours",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-700",
    Icon: RefreshCw,
    spin: true,
  },
  synced: {
    label: "Synchronisé",
    title: "Synchronisé avec succès",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
    Icon: CheckCircle2,
  },
  failed: {
    label: "Échec",
    title: "Échec de synchronisation",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-700",
    Icon: AlertTriangle,
  },
};

function sortedItems(
  serverTickets: QueueTicketView[],
  offlineItems: OfflineTicketItem[],
): QueueItem[] {
  return [
    ...offlineItems.map<QueueItem>((item) => ({
      kind: "offline",
      item,
      rank: item.syncState === "synced" ? 0 : -1,
      time: Date.parse(item.ticket.createdAt) || 0,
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
  const offlineItems = useOfflineTicketItems(tickets.map((ticket) => ticket.id));
  const visibleOfflineItems = offlineItems;
  const items = sortedItems(tickets, offlineItems).slice(0, limit);
  const [selected, setSelected] = useState<OfflineTicketItem | null>(null);
  const selectedItem = selected
    ? (visibleOfflineItems.find((item) => item.ticket.id === selected.ticket.id) ?? selected)
    : null;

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
    <>
      <ul className="divide-y">
        {items.map((item) => {
          if (item.kind === "offline") {
            const { ticket, syncState, error } = item.item;
            const badge = SYNC_BADGE[syncState];
            const badgeLabel =
              syncState === "failed" && error ? `${badge.label} · ${error}` : badge.label;
            const secondary =
              secondaryField === "service"
                ? ticket.services.length > 0
                  ? ticket.services.join(", ")
                  : "Service non précisé"
                : (ticket.doctorName ?? "Praticien non assigné");
            return (
              <li key={`offline-${ticket.id}`}>
                <button
                  type="button"
                  onClick={() => setSelected(item.item)}
                  title={`Consulter le ticket ${ticket.number} (${badge.title})`}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`w-14 shrink-0 rounded-md py-0.5 text-center text-xs font-semibold tabular-nums ${
                        syncState === "failed"
                          ? "bg-rose-500/15 text-rose-700"
                          : syncState === "synced"
                            ? "bg-emerald-500/15 text-emerald-700"
                            : "bg-amber-500/15 text-amber-700"
                      }`}
                    >
                      {ticket.number}
                    </span>
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">{ticket.patientName}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {secondary} · {formatSlotTime(ticket.createdAt)}
                      </span>
                    </div>
                  </div>
                  <span
                    title={badge.title}
                    aria-label={badgeLabel}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${badge.className}`}
                  >
                    <badge.Icon
                      className={`size-3 ${badge.spin ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    {badge.label}
                  </span>
                </button>
              </li>
            );
          }

          const ticket = item.ticket;
          const secondary =
            secondaryField === "service"
              ? (ticket.serviceName ?? "Service non précisé")
              : (ticket.doctorName ?? "Praticien non assigné");
          return (
            <li key={ticket.id}>
              <div className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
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
              </div>
            </li>
          );
        })}
      </ul>
      {selectedItem ? (
        <OfflineTicketDialog
          ticket={selectedItem.ticket}
          syncState={selectedItem.syncState}
          error={selectedItem.error}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
