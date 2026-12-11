import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Search, Stethoscope, UserPlus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import {
  getActiveSpecialties,
  getAdminDoctors,
  getAdminDoctorStats,
} from "@/lib/services/admin-doctors";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Médecins",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  specialite?: string;
  statut?: string;
  erreur?: string;
  maj?: string;
  conges?: string;
};

function parseStatus(value: string | undefined): "active" | "inactive" | undefined {
  return value === "active" || value === "inactive" ? value : undefined;
}

export default async function AdminDoctorsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const specialtyId = query.specialite?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [doctors, specialties, stats] = await Promise.all([
    getAdminDoctors({
      q: term,
      specialtyId: specialtyId || undefined,
      status,
    }),
    getActiveSpecialties(),
    getAdminDoctorStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Stethoscope className="text-primary size-5" />
            Médecins
          </h1>
          <p className="text-muted-foreground text-sm">
            Fiches praticiens, disponibilités et congés.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/admin/medecins/nouveau">
            <UserPlus className="size-4" />
            Nouveau médecin
          </Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="La fiche médecin a été mise à jour." />
      ) : null}
      {query.conges ? (
        <FormAlert variant="success" message="La demande de congé a été mise à jour." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Fiches médecins</p>
              <p className="text-2xl font-semibold">{stats.total}</p>
            </div>
            <Stethoscope className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Médecins actifs</p>
              <p className="text-2xl font-semibold">{stats.active}</p>
            </div>
            <Stethoscope className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Congés en attente</p>
              <p className="text-2xl font-semibold">{stats.pendingLeaves}</p>
            </div>
            <CalendarClock className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>Recherche par nom, email ou numéro de médecin.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Ex. : Diallo, MED-000001, medecin@exemple.com"
              aria-label="Rechercher un médecin"
            />
            <select
              name="specialite"
              defaultValue={specialtyId}
              aria-label="Filtrer par spécialité"
              className={SELECT_CLASS}
            >
              <option value="">Toutes les spécialités</option>
              {specialties.map((specialty) => (
                <option key={specialty.id} value={specialty.id}>
                  {specialty.name}
                </option>
              ))}
            </select>
            <select
              name="statut"
              defaultValue={status ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              <option value="active">Actifs</option>
              <option value="inactive">Inactifs</option>
            </select>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Appliquer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiches praticiens</CardTitle>
          <CardDescription>
            {doctors.length} fiche{doctors.length > 1 ? "s" : ""} affichée
            {doctors.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {doctors.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun médecin trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou créez une fiche depuis un compte ayant le rôle médecin.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {doctors.map(({ doctor, profile, specialtyName, pendingLeaves }) => (
                <li key={doctor.id}>
                  <Link
                    href={`/admin/medecins/${doctor.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {profile
                          ? `Dr ${profile.first_name} ${profile.last_name}`.trim()
                          : doctor.doctor_number}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {doctor.doctor_number}
                        {specialtyName ? ` · ${specialtyName}` : ""}
                        {profile?.email ? ` · ${profile.email}` : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {pendingLeaves > 0 ? (
                        <span className="text-muted-foreground text-xs">
                          {pendingLeaves} congé{pendingLeaves > 1 ? "s" : ""} en attente
                        </span>
                      ) : null}
                      <AccountStatusBadge isActive={doctor.is_active} />
                      <span className="text-muted-foreground hidden text-xs sm:inline">
                        {formatDate(doctor.created_at)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
