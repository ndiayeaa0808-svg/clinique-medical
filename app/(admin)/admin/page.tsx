import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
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
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getCatalogStats } from "@/lib/services/admin-catalog";
import { getAdminDoctorStats } from "@/lib/services/admin-doctors";
import { getAdminStatistics } from "@/lib/services/admin-stats";
import { getAdminUserStats } from "@/lib/services/admin-users";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Administration",
};

export default async function AdminDashboardPage() {
  const { profile } = await requireRole("admin");
  const [stats, doctorStats, catalogStats, activity] = await Promise.all([
    getAdminUserStats(),
    getAdminDoctorStats(),
    getCatalogStats(),
    getAdminStatistics(),
  ]);
  const greeting = profile.first_name ? `Bonjour ${profile.first_name}` : "Bienvenue";

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
        <p className="text-muted-foreground text-sm">
          Vue d&apos;ensemble de la clinique et accès aux outils d&apos;administration.
        </p>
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Patients aujourd&apos;hui</p>
              <p className="text-2xl font-semibold">{activity.patientsToday}</p>
            </div>
            <Users className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">En attente à l&apos;accueil</p>
              <p className="text-2xl font-semibold">{activity.queueToday.waiting}</p>
              <p className="text-muted-foreground text-xs">
                {activity.queueToday.total} ticket{activity.queueToday.total > 1 ? "s" : ""} aujourd&apos;hui
              </p>
            </div>
            <Clock className="text-warning size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Encaissé aujourd&apos;hui</p>
              <p className="text-2xl font-semibold">{formatXof(activity.receiptsTodayTotal)}</p>
              <p className="text-muted-foreground text-xs">
                {activity.receiptsTodayCount} ticket
                {activity.receiptsTodayCount > 1 ? "s" : ""}
              </p>
            </div>
            <Banknote className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Résultat du mois</p>
              <p className="text-2xl font-semibold">{formatXof(activity.netMonth)}</p>
              <p className="text-muted-foreground text-xs">
                Dépenses : {formatXof(activity.expensesMonth)}
              </p>
            </div>
            <TrendingUp className="text-primary size-5" />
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
              <Link href="/admin/paiements">Paiements</Link>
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
