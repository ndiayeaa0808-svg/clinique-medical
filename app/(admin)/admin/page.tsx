import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  CalendarDays,
  CalendarOff,
  ClipboardList,
  Clock,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getCatalogStats } from "@/lib/services/admin-catalog";
import { getAdminDoctorStats } from "@/lib/services/admin-doctors";
import { type ActivityPeriod, getAdminStatistics, getPeriodActivity } from "@/lib/services/admin-stats";
import { getAdminUserStats } from "@/lib/services/admin-users";
import { formatXof } from "@/lib/utils/format";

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
  searchParams: Promise<{ periode?: string }>;
}) {
  const { profile } = await requirePermission("dashboard.view");
  const query = await searchParams;
  const period = resolvePeriod(query.periode);
  const [stats, doctorStats, catalogStats, activity, current] = await Promise.all([
    getAdminUserStats(),
    getAdminDoctorStats(),
    getCatalogStats(),
    getAdminStatistics(),
    getPeriodActivity(period),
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
        <div className="flex flex-wrap items-center gap-1">
          {PERIOD_OPTIONS.map((option) => (
            <Button
              key={option.value}
              asChild
              size="sm"
              variant={period === option.value ? "default" : "outline"}
            >
              <Link href={`/admin?periode=${option.param}`}>{option.label}</Link>
            </Button>
          ))}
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
              <p className="text-muted-foreground text-xs">Congés en attente</p>
              <p className="text-2xl font-semibold">{doctorStats.pendingLeaves}</p>
            </div>
            <CalendarOff className="text-warning size-5" />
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
                <span className="text-muted-foreground">{APPOINTMENT_STATUS_LABEL[row.status]}</span>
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Utilisateurs et rôles</CardTitle>
            <CardDescription>
              Gérez les comptes, attribuez les rôles et activez ou désactivez un accès.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/admin/utilisateurs">
                Ouvrir la gestion des utilisateurs
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Médecins et disponibilités</CardTitle>
            <CardDescription>
              Créez les fiches praticiens, gérez les plages horaires et les congés.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/medecins">
                Gérer les médecins
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/conges">Voir les congés</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="text-primary size-4" />
              Services et tarifs
            </CardTitle>
            <CardDescription>
              {catalogStats.activeServices} service
              {catalogStats.activeServices > 1 ? "s" : ""} actif
              {catalogStats.activeServices > 1 ? "s" : ""} · {catalogStats.activeSpecialties}{" "}
              spécialité
              {catalogStats.activeSpecialties > 1 ? "s" : ""} active
              {catalogStats.activeSpecialties > 1 ? "s" : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/services">
                Gérer le catalogue
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/tarifs">Modifier les tarifs</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="text-primary size-4" />
              Rendez-vous
            </CardTitle>
            <CardDescription>
              Planning global de la clinique : consultez la journée et ajustez les statuts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/admin/rendez-vous">
                Voir les rendez-vous
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="text-primary size-4" />
              Paramètres et horaires
            </CardTitle>
            <CardDescription>
              Coordonnées, identité visuelle et jours d&apos;ouverture de la clinique.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/parametres">
                Paramètres
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/horaires">
                <Clock className="size-4" />
                Horaires
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="text-primary size-4" />
              Statistiques
            </CardTitle>
            <CardDescription>
              Activité, recettes et performances des praticiens et des services.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/statistiques">
                Ouvrir les statistiques
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Banknote className="text-primary size-4" />
              Finances
            </CardTitle>
            <CardDescription>
              Factures, encaissements et soldes restant à recouvrer.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admin/factures">
                <ReceiptText className="size-4" />
                Factures
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/factures#journal-paiements">Paiements</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="text-primary size-4" />
              Journal d&apos;audit
            </CardTitle>
            <CardDescription>
              Trace des créations, modifications et suppressions sur les données sensibles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/admin/audit">
                Consulter le journal
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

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
