import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Banknote,
  CalendarDays,
  ClipboardList,
  Clock,
  ReceiptText,
  Stethoscope,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requireRole } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getAdminStatistics } from "@/lib/services/admin-stats";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Statistiques",
};

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <Card className="gap-2 py-4">
      <CardContent className="flex items-center justify-between px-4">
        <div className="grid gap-0.5">
          <p className="text-muted-foreground text-xs">{label}</p>
          <p className="text-2xl font-semibold">{value}</p>
          {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
        </div>
        {icon}
      </CardContent>
    </Card>
  );
}

export default async function AdminStatisticsPage() {
  await requireRole("admin");
  const stats = await getAdminStatistics();

  const maxRevenue = Math.max(...stats.monthlyRevenue.map((point) => point.total), 1);
  const totalStatus = stats.statusBreakdown.reduce((sum, entry) => sum + entry.count, 0);
  const maxDoctor = Math.max(...stats.doctorActivity.map((entry) => entry.count), 1);
  const maxService = Math.max(...stats.topServices.map((entry) => entry.count), 1);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <TrendingUp className="text-primary size-5" />
            Statistiques
          </h1>
          <p className="text-muted-foreground text-sm">
            Activité et finances du mois en cours, comparées aux cinq mois précédents.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/factures">
            <ReceiptText className="size-4" />
            Voir les factures
          </Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Patients enregistrés"
          value={String(stats.patientsTotal)}
          icon={<Users className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="Médecins actifs"
          value={String(stats.doctorsActive)}
          icon={<Stethoscope className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="Rendez-vous du jour"
          value={String(stats.appointmentsToday)}
          icon={<CalendarDays className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="Rendez-vous du mois"
          value={String(stats.appointmentsMonth)}
          hint={`${stats.completedMonth} terminé${stats.completedMonth > 1 ? "s" : ""}`}
          icon={<Activity className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="Consultations finalisées"
          value={String(stats.consultationsMonth)}
          hint="Ce mois-ci"
          icon={<ClipboardList className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="Encaissé ce mois"
          value={formatXof(stats.revenueMonth)}
          hint={`${stats.paymentsMonth} paiement${stats.paymentsMonth > 1 ? "s" : ""}`}
          icon={<Banknote className="text-success size-5" />}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Patients aujourd'hui"
          value={String(stats.patientsToday)}
          icon={<Users className="text-muted-foreground size-5" />}
        />
        <StatCard
          label="File d'attente"
          value={String(stats.queueToday.waiting)}
          hint={`${stats.queueToday.total} ticket${stats.queueToday.total > 1 ? "s" : ""} aujourd'hui`}
          icon={<Clock className="text-warning size-5" />}
        />
        <StatCard
          label="Encaissé aujourd'hui"
          value={formatXof(stats.receiptsTodayTotal)}
          hint={`${stats.receiptsTodayCount} ticket${stats.receiptsTodayCount > 1 ? "s" : ""}`}
          icon={<Banknote className="text-success size-5" />}
        />
        <StatCard
          label="Dépenses du mois"
          value={formatXof(stats.expensesMonth)}
          icon={<Wallet className="text-destructive size-5" />}
        />
        <StatCard
          label="Résultat du mois"
          value={formatXof(stats.netMonth)}
          hint="Encaissements − dépenses"
          icon={<TrendingUp className="text-primary size-5" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Encaissements des 6 derniers mois</CardTitle>
            <CardDescription>Paiements confirmés, tous moyens confondus.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-6 items-end gap-2">
              {stats.monthlyRevenue.map((point) => {
                const height = Math.max(Math.round((point.total / maxRevenue) * 100), 4);
                return (
                  <div key={point.key} className="grid justify-items-center gap-2">
                    <div className="flex h-32 w-full items-end">
                      <div
                        className="bg-primary/80 w-full rounded-t"
                        style={{ height: `${height}%` }}
                        title={formatXof(point.total)}
                      />
                    </div>
                    <span className="text-muted-foreground text-[11px] capitalize">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-muted-foreground mt-4 text-xs">
              Total cumulé :{" "}
              <span className="text-foreground font-medium">
                {formatXof(stats.monthlyRevenue.reduce((sum, point) => sum + point.total, 0))}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Solde à recouvrer</CardTitle>
            <CardDescription>Factures impayées ou partiellement réglées.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div>
              <p className="text-2xl font-semibold">{formatXof(stats.outstandingTotal)}</p>
              <p className="text-muted-foreground text-xs">
                {stats.openInvoices} facture{stats.openInvoices > 1 ? "s" : ""} ouverte
                {stats.openInvoices > 1 ? "s" : ""}.
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="w-fit">
              <Link href="/admin/factures?statut=unpaid">
                Traiter les impayés
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <div className="grid gap-2 border-t pt-3">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                Moyens de paiement du mois
              </p>
              {stats.methodTotals.map((entry) => (
                <div key={entry.method} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {PAYMENT_METHOD_LABEL[entry.method]} · {entry.count}
                  </span>
                  <span className="font-medium">{formatXof(entry.total)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rendez-vous par statut</CardTitle>
            <CardDescription>Ce mois-ci ({totalStatus} rendez-vous).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {stats.statusBreakdown.map((entry) => {
              const percentage =
                totalStatus > 0 ? Math.round((entry.count / totalStatus) * 100) : 0;
              return (
                <div key={entry.status} className="grid gap-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {APPOINTMENT_STATUS_LABEL[entry.status]}
                    </span>
                    <span className="font-medium">{entry.count}</span>
                  </div>
                  <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activité par médecin</CardTitle>
            <CardDescription>Rendez-vous du mois.</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.doctorActivity.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun rendez-vous ce mois-ci.</p>
            ) : (
              <ul className="grid gap-2">
                {stats.doctorActivity.map((entry) => (
                  <li key={entry.doctorId} className="grid gap-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate">{entry.name}</span>
                      <span className="font-medium">{entry.count}</span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${Math.round((entry.count / maxDoctor) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Services les plus demandés</CardTitle>
            <CardDescription>Rendez-vous du mois.</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.topServices.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Aucune prestation réservée ce mois-ci.
              </p>
            ) : (
              <ul className="grid gap-2">
                {stats.topServices.map((entry) => (
                  <li key={entry.serviceId} className="grid gap-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate">{entry.name}</span>
                      <span className="font-medium">{entry.count}</span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${Math.round((entry.count / maxService) * 100)}%` }}
                      />
                    </div>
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
