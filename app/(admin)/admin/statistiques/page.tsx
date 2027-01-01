import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  BarChart3,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";

import { LivePendingNumber } from "@/components/reception/live-offline-metrics";
import { ActivityIndicatorsCard } from "@/components/shared/activity-indicators";
import { ActivityPeriodControls } from "@/components/shared/activity-period-controls";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getAdminDoctorStats } from "@/lib/services/admin-doctors";
import {
  getAdminStatistics,
  getPeriodActivity,
  resolveActivityPeriod,
} from "@/lib/services/admin-stats";
import { getAdminUserStats } from "@/lib/services/admin-users";
import {
  addDaysToIsoDate,
  formatXof,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Statistiques et rapports",
};

const number = (value: number) => value.toLocaleString("fr-FR");

export default async function AdminStatisticsPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; date?: string }>;
}) {
  const { profile } = await requirePermission("statistics.view");
  const query = await searchParams;
  const period = resolveActivityPeriod(query.periode);
  const selectedDate = query.date && isValidIsoDate(query.date) ? query.date : todayInDakar();
  const [userStats, doctorStats, stats, current] = await Promise.all([
    getAdminUserStats(),
    getAdminDoctorStats(),
    getAdminStatistics(),
    getPeriodActivity(period, selectedDate),
  ]);

  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BarChart3 className="text-primary size-5" />
            Statistiques et rapports
          </h1>
          <p className="text-muted-foreground text-sm">
            {greeting} · Activité de la clinique, statistiques et accès aux outils
            d&apos;administration.
          </p>
        </div>
        <ActivityPeriodControls
          period={period}
          selectedDate={selectedDate}
          basePath="/admin/statistiques"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes</p>
              <p className="text-2xl font-semibold">{userStats.total}</p>
            </div>
            <Users className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes actifs</p>
              <p className="text-2xl font-semibold">{userStats.active}</p>
            </div>
            <UserCheck className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes médecins</p>
              <p className="text-2xl font-semibold">{userStats.byRole.doctor}</p>
            </div>
            <Stethoscope className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Fiches médecins actives</p>
              <p className="text-2xl font-semibold">{doctorStats.active}</p>
            </div>
            <Stethoscope className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Administrateurs</p>
              <p className="text-2xl font-semibold">{userStats.byRole.admin}</p>
            </div>
            <ShieldCheck className="text-primary size-5" />
          </CardContent>
        </Card>
      </div>

      <ActivityIndicatorsCard
        current={current}
        outstandingTotal={stats.outstandingTotal}
        openInvoices={stats.openInvoices}
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rendez-vous par statut</CardTitle>
            <CardDescription>Répartition sur la période sélectionnée.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1.5 text-sm sm:grid-cols-2">
            {current.statusBreakdown.map((row) => (
              <p key={row.status} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {APPOINTMENT_STATUS_LABEL[row.status]}
                </span>
                <span className="font-medium tabular-nums">{row.count}</span>
              </p>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Encaissements par moyen</CardTitle>
            <CardDescription>Montants confirmés sur la période sélectionnée.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1.5 text-sm">
            {current.methodTotals.map((row) => (
              <p key={row.method} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {PAYMENT_METHOD_LABEL[row.method]} · {row.count}
                </span>
                <span className="font-medium tabular-nums">{formatXof(row.total)}</span>
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      {current.period === "week" && current.daily.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activité par jour de la semaine</CardTitle>
            <CardDescription>
              Détail quotidien de la semaine sélectionnée, du lundi au dimanche.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-left text-xs">
                  <th className="py-2 pr-3 font-medium">Jour</th>
                  <th className="py-2 pr-3 text-right font-medium">Nouveaux patients</th>
                  <th className="py-2 pr-3 text-right font-medium">Rendez-vous</th>
                  <th className="py-2 pr-3 text-right font-medium">Terminés</th>
                  <th className="py-2 pr-3 text-right font-medium">Consultations</th>
                  <th className="py-2 pr-3 text-right font-medium">Encaissé</th>
                  <th className="py-2 pr-3 text-right font-medium">Dépenses</th>
                  <th className="py-2 pr-3 text-right font-medium">Résultat</th>
                  <th className="py-2 text-right font-medium">Tickets</th>
                </tr>
              </thead>
              <tbody>
                {current.daily.map((day) => (
                  <tr key={day.date} className="border-b last:border-b-0">
                    <td className="py-2 pr-3 whitespace-nowrap">{day.label}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{day.newPatients}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{day.appointments}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {day.completedAppointments}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{day.consultations}</td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">
                      {formatXof(day.revenue)}
                    </td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">
                      {formatXof(day.expenses)}
                    </td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">
                      {formatXof(day.net)}
                    </td>
                    <td className="py-2 text-right tabular-nums">{day.queueTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Répartition des rôles actifs</CardTitle>
          <CardDescription>Comptes disposant d&apos;un rôle actif, par rôle.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Patients :</span>{" "}
            {userStats.byRole.patient}
          </p>
          <p>
            <span className="text-muted-foreground">Médecins :</span> {userStats.byRole.doctor}
          </p>
          <p>
            <span className="text-muted-foreground">Réception :</span>{" "}
            {userStats.byRole.receptionist}
          </p>
          <p>
            <span className="text-muted-foreground">Administrateurs :</span>{" "}
            {userStats.byRole.admin}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-1">
        <h2 className="text-lg font-semibold tracking-tight">Chiffres clés du mois</h2>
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
