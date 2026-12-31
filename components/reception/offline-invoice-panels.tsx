"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Banknote, RefreshCw, WifiOff } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  filterPendingOfflineInvoices,
  listPendingOfflineInvoices,
  pendingOfflineInvoiceTotals,
  type OfflineInvoiceFilter,
  type PendingOfflineInvoice,
  type PendingOfflineInvoiceStatus,
} from "@/lib/offline/pending-invoices";
import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";
import {
  getOfflineTicketsServerSnapshot,
  getOfflineTicketsSnapshot,
  subscribeOfflineTickets,
} from "@/lib/offline/tickets";
import { formatDateTime, formatXof } from "@/lib/utils/format";

const STATUS_STYLE: Record<
  PendingOfflineInvoiceStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Hors ligne",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  },
  syncing: {
    label: "Synchronisation",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-700",
  },
  blocked: {
    label: "Conflit",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-700",
  },
};

function usePendingOfflineInvoices(filter?: OfflineInvoiceFilter): PendingOfflineInvoice[] {
  const queue = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const tickets = useSyncExternalStore(
    subscribeOfflineTickets,
    getOfflineTicketsSnapshot,
    getOfflineTicketsServerSnapshot,
  );
  return useMemo(
    () =>
      filterPendingOfflineInvoices(listPendingOfflineInvoices(queue, tickets), filter),
    [queue, tickets, filter],
  );
}

export function LiveInvoiceStats({
  baseCount,
  baseOutstanding,
  basePaid,
  filter,
}: {
  baseCount: number;
  baseOutstanding: number;
  basePaid: number;
  filter?: OfflineInvoiceFilter;
}) {
  const pending = usePendingOfflineInvoices(filter);
  const totals = pendingOfflineInvoiceTotals(pending);
  const count = baseCount + totals.count;
  const outstanding = baseOutstanding + totals.outstanding;
  const paid = basePaid + totals.paid;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Card className="gap-2 py-4">
        <CardContent className="px-4">
          <p className="text-muted-foreground text-xs">Factures affichées</p>
          <p className="text-2xl font-semibold">{count}</p>
        </CardContent>
      </Card>
      <Card className="gap-2 py-4">
        <CardContent className="px-4">
          <p className="text-muted-foreground text-xs">Solde restant dû</p>
          <p className="text-2xl font-semibold">{formatXof(outstanding)}</p>
        </CardContent>
      </Card>
      <Card className="gap-2 py-4">
        <CardContent className="px-4">
          <p className="text-muted-foreground text-xs">Encaissé</p>
          <p className="text-2xl font-semibold">{formatXof(paid)}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export function OfflinePendingInvoices({ filter }: { filter?: OfflineInvoiceFilter }) {
  const pending = usePendingOfflineInvoices(filter);
  if (pending.length === 0) {
    return null;
  }

  return (
    <Card className="border-amber-500/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <WifiOff className="size-4 text-amber-600" aria-hidden="true" />
          Factures enregistrées hors ligne
        </CardTitle>
        <CardDescription>
          {pending.length} facture{pending.length > 1 ? "s" : ""} créée
          {pending.length > 1 ? "s" : ""} sur cet appareil en attente de synchronisation. Elles
          seront remplacées automatiquement par les factures officielles au retour de la connexion.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {pending.map((invoice) => {
            const badge = STATUS_STYLE[invoice.status];
            return (
              <li key={`offline-${invoice.id}`} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-0.5">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Banknote className="text-muted-foreground size-4" aria-hidden="true" />
                      Facture provisoire
                      {invoice.ticketNumber ? ` · Ticket ${invoice.ticketNumber}` : ""}
                    </span>
                    <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                      <span>{invoice.patientName}</span>
                      <span>·</span>
                      <span>{invoice.services.length > 0 ? invoice.services.join(", ") : "Prestation"}</span>
                      <span>·</span>
                      <span>{formatDateTime(new Date(invoice.createdAt))}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="grid text-right">
                      <span className="text-sm font-medium">{formatXof(invoice.totalXof)}</span>
                      {invoice.balanceXof > 0 ? (
                        <span className="text-muted-foreground text-xs">
                          Payé {formatXof(invoice.amountPaidXof)} · Reste{" "}
                          {formatXof(invoice.balanceXof)}
                        </span>
                      ) : (
                        <span className="text-success text-xs">Soldée</span>
                      )}
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${badge.className}`}
                    >
                      {invoice.status === "syncing" ? (
                        <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
                      ) : null}
                      {badge.label}
                    </span>
                  </div>
                </div>
                {invoice.status === "blocked" && invoice.error ? (
                  <p
                    role="alert"
                    className="mt-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700"
                  >
                    {invoice.error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
