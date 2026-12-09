import type { Metadata } from "next";
import Link from "next/link";
import { HeartPulse, Plus, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth/session";
import { getAdminSpecialties, getCatalogStats } from "@/lib/services/admin-catalog";

export const metadata: Metadata = {
  title: "Spécialités",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  statut?: string;
  erreur?: string;
  cree?: string;
  maj?: string;
  supprime?: string;
  desactive?: string;
};

function parseStatus(value: string | undefined): "active" | "inactive" | undefined {
  return value === "active" || value === "inactive" ? value : undefined;
}

export default async function AdminSpecialtiesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("admin");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [specialties, stats] = await Promise.all([
    getAdminSpecialties({ q: term, status }),
    getCatalogStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <HeartPulse className="text-primary size-5" />
            Spécialités
          </h1>
          <p className="text-muted-foreground text-sm">
            Spécialités médicales affichées publiquement et liées aux médecins.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/admin/specialites/nouveau">
            <Plus className="size-4" />
            Nouvelle spécialité
          </Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.cree ? <FormAlert variant="success" message="La spécialité a été créée." /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="La spécialité a été mise à jour." />
      ) : null}
      {query.supprime ? (
        <FormAlert variant="success" message="La spécialité a été supprimée." />
      ) : null}
      {query.desactive ? (
        <FormAlert
          variant="success"
          message="La spécialité est utilisée : elle a été désactivée au lieu d'être supprimée."
        />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Spécialités</p>
            <p className="text-2xl font-semibold">{stats.specialties}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Spécialités actives</p>
            <p className="text-2xl font-semibold">{stats.activeSpecialties}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Services au catalogue</p>
            <p className="text-2xl font-semibold">{stats.services}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>Recherche par nom et filtre par statut.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Rechercher une spécialité"
              aria-label="Rechercher une spécialité"
            />
            <select
              name="statut"
              defaultValue={status ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              <option value="active">Actives</option>
              <option value="inactive">Inactives</option>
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
          <CardTitle className="text-base">Liste des spécialités</CardTitle>
          <CardDescription>
            {specialties.length} spécialité{specialties.length > 1 ? "s" : ""} affichée
            {specialties.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {specialties.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune spécialité trouvée.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou créez une nouvelle spécialité.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {specialties.map((specialty) => (
                <li key={specialty.id}>
                  <Link
                    href={`/admin/specialites/${specialty.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">{specialty.name}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {specialty.slug}
                        {` · ${specialty.serviceCount} service${specialty.serviceCount > 1 ? "s" : ""}`}
                        {` · ${specialty.doctorCount} médecin${specialty.doctorCount > 1 ? "s" : ""}`}
                      </span>
                    </div>
                    <AccountStatusBadge isActive={specialty.is_active} />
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
