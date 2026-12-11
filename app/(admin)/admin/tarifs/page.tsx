import type { Metadata } from "next";
import Link from "next/link";
import { Search, Tags } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { ServicePriceForm } from "@/components/admin/service-price-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { getAdminServices, getAllSpecialties } from "@/lib/services/admin-catalog";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Tarifs",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  specialite?: string;
  statut?: string;
  erreur?: string;
  tarif?: string;
};

function parseStatus(value: string | undefined): "active" | "inactive" | undefined {
  return value === "active" || value === "inactive" ? value : undefined;
}

export default async function AdminTariffsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const specialtyId = query.specialite?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [services, specialties] = await Promise.all([
    getAdminServices({ q: term, specialtyId: specialtyId || undefined, status }),
    getAllSpecialties(),
  ]);

  const activeServices = services.filter((service) => service.is_active);
  const averagePrice =
    activeServices.length > 0
      ? Math.round(
          activeServices.reduce((total, service) => total + service.price_xof, 0) /
            activeServices.length,
        )
      : 0;
  const averageDuration =
    activeServices.length > 0
      ? Math.round(
          activeServices.reduce((total, service) => total + service.duration_minutes, 0) /
            activeServices.length,
        )
      : 0;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Tags className="text-primary size-5" />
            Tarifs
          </h1>
          <p className="text-muted-foreground text-sm">
            Modifiez directement le prix et la durée des prestations.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/admin/services">Gérer les services</Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.tarif ? <FormAlert variant="success" message="Le tarif a été mis à jour." /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Services affichés</p>
            <p className="text-2xl font-semibold">{services.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Tarif moyen (actifs)</p>
            <p className="text-2xl font-semibold">{formatXof(averagePrice)}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Durée moyenne (actifs)</p>
            <p className="text-2xl font-semibold">{averageDuration} min</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>
            Seules les prestations actives sont réservables par les patients.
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
          <CardTitle className="text-base">Grille tarifaire</CardTitle>
          <CardDescription>
            {services.length} service{services.length > 1 ? "s" : ""} affiché
            {services.length > 1 ? "s" : ""}. Les modifications sont immédiates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun service trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou créez une prestation.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {services.map((service) => (
                <li
                  key={service.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/services/${service.id}`}
                        className="truncate text-sm font-medium underline-offset-4 hover:underline"
                      >
                        {service.name}
                      </Link>
                      <AccountStatusBadge isActive={service.is_active} />
                    </div>
                    <span className="text-muted-foreground truncate text-xs">
                      {service.specialtyName ?? "Sans spécialité"}
                    </span>
                  </div>
                  <ServicePriceForm service={service} redirectTo="/admin/tarifs" />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
