import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { getAdminServices, getAdminSpecialties, getCatalogStats } from "@/lib/services/admin-catalog";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Services & spécialités",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  specialite?: string;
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

export default async function AdminServicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const specialtyId = query.specialite?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [services, specialties, stats] = await Promise.all([
    getAdminServices({ q: term, specialtyId: specialtyId || undefined, status }),
    getAdminSpecialties(),
    getCatalogStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ClipboardList className="text-primary size-5" />
            Services & spécialités
          </h1>
          <p className="text-muted-foreground text-sm">
            Prestations et spécialités proposées sur le site public et à la réservation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/specialites/nouveau">
              <Plus className="size-4" />
              Nouvelle spécialité
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/services/nouveau">
              <Plus className="size-4" />
              Nouveau service
            </Link>
          </Button>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.cree ? <FormAlert variant="success" message="Le service a été créé." /> : null}
      {query.maj ? <FormAlert variant="success" message="Le service a été mis à jour." /> : null}
      {query.supprime ? <FormAlert variant="success" message="Le service a été supprimé." /> : null}
      {query.desactive ? (
        <FormAlert
          variant="success"
          message="Le service est utilisé dans l'historique : il a été désactivé au lieu d'être supprimé."
        />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Services</p>
            <p className="text-2xl font-semibold">{stats.services}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Services actifs</p>
            <p className="text-2xl font-semibold">{stats.activeServices}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Spécialités actives</p>
            <p className="text-2xl font-semibold">{stats.activeSpecialties}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>
            Recherche par nom ou description, filtre par spécialité et statut.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Rechercher un service"
              aria-label="Rechercher un service"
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
          <CardTitle className="text-base">Spécialités</CardTitle>
          <CardDescription>
            {specialties.length} spécialité{specialties.length > 1 ? "s" : ""} ·{" "}
            {stats.activeSpecialties} active{stats.activeSpecialties > 1 ? "s" : ""}.
            Regroupez les services et associez les praticiens.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {specialties.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune spécialité.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Créez une spécialité pour classer les services et les médecins.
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
                        {specialty.serviceCount} service
                        {specialty.serviceCount > 1 ? "s" : ""}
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalogue</CardTitle>
          <CardDescription>
            {services.length} service{services.length > 1 ? "s" : ""} affiché
            {services.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun service trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou créez une nouvelle prestation.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {services.map((service) => (
                <li key={service.id}>
                  <Link
                    href={`/admin/services/${service.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">{service.name}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {service.specialtyName ?? "Sans spécialité"}
                        {` · ${service.doctorCount} médecin${service.doctorCount > 1 ? "s" : ""}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-medium">{formatXof(service.price_xof)}</span>
                      <AccountStatusBadge isActive={service.is_active} />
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
