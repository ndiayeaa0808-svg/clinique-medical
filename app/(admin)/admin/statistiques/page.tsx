import type { Metadata } from "next";
import { BarChart3, Stethoscope, TrendingUp, Wallet } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getAdminStatistics } from "@/lib/services/admin-stats";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Statistiques",
};

const number = (value: number) => value.toLocaleString("fr-FR");

export default async function AdminStatisticsPage() {
  await requirePermission("statistics.view");
  const stats = await getAdminStatistics();

  const kpis = [
    {
      label: "Patients",
      value: number(stats.patientsTotal),
      hint: `${number(stats.patientsToday)} aujourd'hui`,
    },
    { label: "Médecins actifs", value: number(stats.doctorsActive) },
    { label: "RDV aujourd'hui", value: number(stats.appointmentsToday) },
    { label: "RDV ce mois", value: number(stats.appointmentsMonth) },
    { label: "Consultations ce mois", value: number(stats.consultationsMonth) },
    { label: "Recettes du mois", value: formatXof(stats.revenueMonth) },
    { label: "Dépenses du mois", value: formatXof(stats.expensesMonth) },
    { label: "Net du mois", value: formatXof(stats.netMonth) },
    {
      label: "Impayés",
      value: formatXof(stats.outstandingTotal),
      hint: `${number(stats.openInvoices)} factures`,
    },
    {
      label: "Encaissé aujourd'hui",
      value: formatXof(stats.receiptsTodayTotal),
      hint: `${number(stats.receiptsTodayCount)} reçus`,
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <BarChart3 className="text-primary size-5" />
          Statistiques
        </h1>
        <p className="text-muted-foreground text-sm">
          Activité de la clinique : patients, rendez-vous, recettes et performance.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-2 py-4">
            <CardContent className="px-4">
              <p className="text-muted-foreground text-xs">{kpi.label}</p>
              <p className="text-xl font-semibold">{kpi.value}</p>
              {kpi.hint ? <p className="text-muted-foreground text-xs">{kpi.hint}</p> : null}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-4" /> Revenus (6 mois)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.monthlyRevenue.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune donnée.</p>
            ) : (
              <ul className="divide-y text-sm">
                {stats.monthlyRevenue.map((point) => (
                  <li key={point.key} className="flex items-center justify-between py-2">
                    <span className="text-muted-foreground">{point.label}</span>
                    <span className="font-medium">{formatXof(point.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4" /> Moyens de paiement
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.methodTotals.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun paiement.</p>
            ) : (
              <ul className="divide-y text-sm">
                {stats.methodTotals.map((item) => (
                  <li key={item.method} className="flex items-center justify-between py-2">
                    <span className="text-muted-foreground">
                      {PAYMENT_METHOD_LABEL[item.method]} · {number(item.count)}
                    </span>
                    <span className="font-medium">{formatXof(item.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Stethoscope className="size-4" /> Activité des médecins
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.doctorActivity.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune activité.</p>
            ) : (
              <ul className="divide-y text-sm">
                {stats.doctorActivity.map((item) => (
                  <li key={item.doctorId} className="flex items-center justify-between py-2">
                    <span className="truncate">{item.name}</span>
                    <span className="text-muted-foreground">{number(item.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top prestations</CardTitle>
            <CardDescription>Services les plus demandés ce mois.</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.topServices.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune prestation.</p>
            ) : (
              <ul className="divide-y text-sm">
                {stats.topServices.map((item) => (
                  <li key={item.serviceId} className="flex items-center justify-between py-2">
                    <span className="truncate">{item.name}</span>
                    <span className="text-muted-foreground">{number(item.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
