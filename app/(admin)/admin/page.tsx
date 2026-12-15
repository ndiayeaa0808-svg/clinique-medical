import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Stethoscope, UserCheck, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getAdminDoctorStats } from "@/lib/services/admin-doctors";
import {
  type ActivityPeriod,
  getAdminStatistics,
  getPeriodActivity,
} from "@/lib/services/admin-stats";
import { getAdminUserStats } from "@/lib/services/admin-users";
import { formatXof, isValidIsoDate, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Administration",
};

const PERIOD_OPTIONS: { value: ActivityPeriod; label: string; param: string }[] = [
  { value: "day", label: "Jour", param: "jour" },
  { value: "week", label: "Semaine", param: "semaine" },
  { value: "month", label: "Mois", param: "mois" },
];

function resolvePeriod(value: string | undefined): ActivityPeriod {
  const match = PERIOD_OPTIONS.find((option) => option.param === value);
  return match?.value ?? "day";
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; date?: string }>;
}) {
  const { profile } = await requirePermission("dashboard.view");
  const query = await searchParams;
  const period = resolvePeriod(query.periode);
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
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {PERIOD_OPTIONS.map((option) => (
              <Button
                key={option.value}
                asChild
                size="sm"
                variant={period === option.value ? "default" : "outline"}
              >
                <Link href={`/admin?periode=${option.param}&date=${selectedDate}`}>
                  {option.label}
                </Link>
              </Button>
            ))}
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <input
              type="hidden"
              name="periode"
              value={PERIOD_OPTIONS.find((o) => o.value === period)?.param}
            />
            <div className="grid gap-1">
              <Label htmlFor="date" className="text-xs">
                Date
              </Label>
              <Input id="date" type="date" name="date" defaultValue={selectedDate} />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Filtrer
            </Button>
          </form>
        </div>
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
            <p className="text-2xl font-semibold">{current.queue.waiting}</p>
            <p className="text-muted-foreground text-xs">
              {current.queue.total} ticket{current.queue.total > 1 ? "s" : ""} sur la période
            </p>
          </div>
          <div className="bg-muted/40 grid gap-0.5 rounded-lg border p-3">
            <p className="text-muted-foreground text-xs">Solde à recouvrer</p>
            <p className="text-xl font-semibold">{formatXof(activity.outstandingTotal)}</p>
            <p className="text-muted-foreground text-xs">
              {activity.openInvoices} facture{activity.openInvoices > 1 ? "s" : ""} ouverte
              {activity.openInvoices > 1 ? "s" : ""}
            </p>
          </div>
        </CardContent>
      </Card>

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
