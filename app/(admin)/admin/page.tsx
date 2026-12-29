import type { Metadata } from "next";
import { ShieldCheck, Stethoscope, UserCheck, Users } from "lucide-react";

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
import { formatXof, isValidIsoDate, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Administration",
};

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; date?: string }>;
}) {
  const { profile } = await requirePermission("dashboard.view");
  const query = await searchParams;
  const period = resolveActivityPeriod(query.periode);
  const selectedDate = query.date && isValidIsoDate(query.date) ? query.date : todayInDakar();
  const [stats, doctorStats, activity, current] = await Promise.all([
    getAdminUserStats(),
    getAdminDoctorStats(),
    getAdminStatistics(),
    getPeriodActivity(period, selectedDate),
  ]);
  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="text-muted-foreground text-sm">
            Activité de la clinique et accès aux outils d&apos;administration.
          </p>
        </div>
        <ActivityPeriodControls
          period={period}
          selectedDate={selectedDate}
          basePath="/admin"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes</p>
              <p className="text-2xl font-semibold">{stats.total}</p>
            </div>
            <Users className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes actifs</p>
              <p className="text-2xl font-semibold">{stats.active}</p>
            </div>
            <UserCheck className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes médecins</p>
              <p className="text-2xl font-semibold">{stats.byRole.doctor}</p>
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
              <p className="text-2xl font-semibold">{stats.byRole.admin}</p>
            </div>
            <ShieldCheck className="text-primary size-5" />
          </CardContent>
        </Card>
      </div>

      <ActivityIndicatorsCard
        current={current}
        outstandingTotal={activity.outstandingTotal}
        openInvoices={activity.openInvoices}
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
            <span className="text-muted-foreground">Patients :</span> {stats.byRole.patient}
          </p>
          <p>
            <span className="text-muted-foreground">Médecins :</span> {stats.byRole.doctor}
          </p>
          <p>
            <span className="text-muted-foreground">Réception :</span> {stats.byRole.receptionist}
          </p>
          <p>
            <span className="text-muted-foreground">Administrateurs :</span> {stats.byRole.admin}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
