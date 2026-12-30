import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BarChart3, Stethoscope, TrendingUp, Wallet } from "lucide-react";

import { LivePendingNumber } from "@/components/reception/live-offline-metrics";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getAdminStatistics } from "@/lib/services/admin-stats";
import { addDaysToIsoDate, formatXof, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Statistiques",
};

const number = (value: number) => value.toLocaleString("fr-FR");

export default async function AdminStatisticsPage() {
  await requirePermission("statistics.view");
  const stats = await getAdminStatistics();
  const today = todayInDakar();
  const tomorrow = addDaysToIsoDate(today, 1);
  const todayRange = { startDate: today, endDate: tomorrow };
  const [currentYear, currentMonth] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonthStart =
    currentMonth === 12
      ? `${currentYear + 1}-01-01`
      : `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-01`;
  const monthRange = { startDate: monthStart, endDate: nextMonthStart };

  const kpis: { label: string; value: ReactNode; hint?: ReactNode }[] = [
    {
      label: "Patients",
      value: <LivePendingNumber base={stats.patientsTotal} metric="newPatients" />,
      hint: (
        <>
          <LivePendingNumber
            base={stats.patientsToday}
            metric="newPatients"
            range={todayRange}
          />{" "}
          aujourd&apos;hui
        </>
      ),
    },
    { label: "Médecins actifs", value: number(stats.doctorsActive) },
    {
      label: "RDV aujourd'hui",
      value: (
        <LivePendingNumber
          base={stats.appointmentsToday}
          metric="appointments"
          range={todayRange}
        />
      ),
    },
    {
      label: "RDV ce mois",
      value: (
        <LivePendingNumber
          base={stats.appointmentsMonth}
          metric="appointments"
          range={monthRange}
        />
      ),
    },
    {
      label: "Consultations ce mois",
      value: (
        <LivePendingNumber
          base={stats.consultationsMonth}
          metric="consultations"
          range={monthRange}
        />
      ),
    },
    {
      label: "Recettes du mois",
      value: (
        <LivePendingNumber
          base={stats.revenueMonth}
          metric="revenue"
          format="xof"
          range={monthRange}
        />
      ),
    },
    {
      label: "Dépenses du mois",
      value: (
        <LivePendingNumber
          base={stats.expensesMonth}
          metric="expenses"
          format="xof"
          range={monthRange}
        />
      ),
    },
    {
      label: "Net du mois",
      value: (
        <LivePendingNumber
          base={stats.netMonth}
          metric="net"
          format="xof"
          range={monthRange}
        />
      ),
    },
    {
      label: "Impayés",
      value: (
        <LivePendingNumber
          base={stats.outstandingTotal}
          metric="outstanding"
          format="xof"
        />
      ),
      hint: (
        <>
          <LivePendingNumber base={stats.openInvoices} metric="openInvoices" /> factures
        </>
      ),
    },
    {
      label: "Encaissé aujourd'hui",
      value: (
        <LivePendingNumber
          base={stats.receiptsTodayTotal}
          metric="revenue"
          format="xof"
          range={todayRange}
        />
      ),
      hint: (
        <>
          <LivePendingNumber
            base={stats.receiptsTodayCount}
            metric="paymentsCount"
            range={todayRange}
          />{" "}
          reçus
        </>
      ),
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
