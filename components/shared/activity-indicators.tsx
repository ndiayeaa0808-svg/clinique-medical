import type { ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PeriodActivity } from "@/lib/services/admin-stats";
import { formatXof } from "@/lib/utils/format";

export function ActivityIndicatorsCard({
  current,
  outstandingTotal,
  openInvoices,
  waitingValue,
  waitingDetail,
}: {
  current: PeriodActivity;
  outstandingTotal: number;
  openInvoices: number;
  waitingValue?: ReactNode;
  waitingDetail?: ReactNode;
}) {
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
          <p className="text-2xl font-semibold">{current.newPatients}</p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Rendez-vous</p>
          <p className="text-2xl font-semibold">{current.appointments}</p>
          <p className="text-muted-foreground text-xs">
            {current.completedAppointments} terminé
            {current.completedAppointments > 1 ? "s" : ""}
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Consultations finalisées</p>
          <p className="text-2xl font-semibold">{current.consultations}</p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Encaissé</p>
          <p className="text-xl font-semibold">{formatXof(current.revenue)}</p>
          <p className="text-muted-foreground text-xs">
            {current.paymentsCount} paiement{current.paymentsCount > 1 ? "s" : ""}
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Dépenses</p>
          <p className="text-xl font-semibold">{formatXof(current.expenses)}</p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Résultat de la période</p>
          <p className="text-xl font-semibold">{formatXof(current.net)}</p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">En attente à l&apos;accueil</p>
          <p className="text-2xl font-semibold">
            {waitingValue ?? current.queue.waiting}
          </p>
          <p className="text-muted-foreground text-xs">
            {waitingDetail ?? (
              <>
                {current.queue.total} ticket{current.queue.total > 1 ? "s" : ""} sur la période
              </>
            )}
          </p>
        </div>
        <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Solde à recouvrer</p>
          <p className="text-xl font-semibold">{formatXof(outstandingTotal)}</p>
          <p className="text-muted-foreground text-xs">
            {openInvoices} facture{openInvoices > 1 ? "s" : ""} ouverte
            {openInvoices > 1 ? "s" : ""}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
