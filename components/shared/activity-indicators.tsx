import type { ReactNode } from "react";

import {
  LivePendingCountLabel,
  LivePendingNumber,
} from "@/components/reception/live-offline-metrics";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PeriodActivity } from "@/lib/services/admin-stats";

export function ActivityIndicatorsCard({
  current,
  outstandingTotal,
  openInvoices,
  waitingValue,
  waitingDetail,
  range,
}: {
  current: PeriodActivity;
  outstandingTotal: number;
  openInvoices: number;
  waitingValue?: ReactNode;
  waitingDetail?: ReactNode;
  range?: { startDate: string; endDate: string };
}) {
  const periodRange = range ?? { startDate: current.startDate, endDate: current.endDate };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Activité · {current.label}</CardTitle>
        <CardDescription>
          Indicateurs consolidés sur la période sélectionnée (jour, semaine ou mois).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Nouveaux patients</p>
          <p className="text-2xl font-semibold">
            <LivePendingNumber base={current.newPatients} metric="newPatients" range={periodRange} />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Rendez-vous</p>
          <p className="text-2xl font-semibold">
            <LivePendingNumber
              base={current.appointments}
              metric="appointments"
              range={periodRange}
            />
          </p>
          <p className="text-muted-foreground text-xs">
            <LivePendingCountLabel
              base={current.completedAppointments}
              metric="completedAppointments"
              range={periodRange}
              singular="terminé"
              plural="terminés"
            />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Consultations finalisées</p>
          <p className="text-2xl font-semibold">
            <LivePendingNumber
              base={current.consultations}
              metric="consultations"
              range={periodRange}
            />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Encaissé</p>
          <p className="text-xl font-semibold">
            <LivePendingNumber
              base={current.revenue}
              metric="revenue"
              range={periodRange}
              format="xof"
            />
          </p>
          <p className="text-muted-foreground text-xs">
            <LivePendingCountLabel
              base={current.paymentsCount}
              metric="paymentsCount"
              range={periodRange}
              singular="paiement"
              plural="paiements"
            />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Dépenses</p>
          <p className="text-xl font-semibold">
            <LivePendingNumber
              base={current.expenses}
              metric="expenses"
              range={periodRange}
              format="xof"
            />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Résultat de la période</p>
          <p className="text-xl font-semibold">
            <LivePendingNumber
              base={current.net}
              metric="net"
              range={periodRange}
              format="xof"
            />
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">En attente à l&apos;accueil</p>
          <p className="text-2xl font-semibold">
            {waitingValue ?? (
              <LivePendingNumber
                base={current.queue.waiting}
                metric="tickets"
                range={periodRange}
              />
            )}
          </p>
          <p className="text-muted-foreground text-xs">
            {waitingDetail ?? (
              <LivePendingCountLabel
                base={current.queue.total}
                metric="tickets"
                range={periodRange}
                singular="ticket sur la période"
                plural="tickets sur la période"
              />
            )}
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Solde à recouvrer</p>
          <p className="text-xl font-semibold">
            <LivePendingNumber base={outstandingTotal} metric="outstanding" format="xof" />
          </p>
          <p className="text-muted-foreground text-xs">
            <LivePendingCountLabel
              base={openInvoices}
              metric="openInvoices"
              singular="facture ouverte"
              plural="factures ouvertes"
            />
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
