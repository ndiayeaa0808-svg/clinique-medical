import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, HeartPulse, Stethoscope, Trash2 } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { SpecialtyForm } from "@/components/admin/specialty-form";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { deleteSpecialtyFormAction } from "@/lib/actions/admin-catalog";
import { requirePermission } from "@/lib/auth/session";
import { getAdminSpecialtyDetail } from "@/lib/services/admin-catalog";
import { formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche spécialité",
};

type SearchParams = {
  erreur?: string;
  cree?: string;
  maj?: string;
};

export default async function AdminSpecialtyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.view");
  const { id } = await params;
  const query = await searchParams;
  const specialty = await getAdminSpecialtyDetail(id);

  if (!specialty) {
    notFound();
  }

  const redirectTo = `/admin/specialites/${specialty.id}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/specialites">
            <ChevronLeft className="size-4" />
            Spécialités
          </Link>
        </Button>
        <div className="grid gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <HeartPulse className="text-primary size-5" />
              {specialty.name}
            </h1>
            <AccountStatusBadge isActive={specialty.is_active} />
          </div>
          <p className="text-muted-foreground text-sm">
            {specialty.serviceCount} service{specialty.serviceCount > 1 ? "s" : ""} ·{" "}
            {specialty.doctorCount} médecin{specialty.doctorCount > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="La spécialité a été créée." /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="La spécialité a été mise à jour." />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Modifier la spécialité</CardTitle>
            <CardDescription>Désactiver une spécialité la retire du site public.</CardDescription>
          </CardHeader>
          <CardContent>
            <SpecialtyForm
              specialty={specialty}
              redirectTo={redirectTo}
              submitLabel="Enregistrer"
              error={query.erreur}
            />
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="text-primary size-4" />
                Services liés
              </CardTitle>
              <CardDescription>Prestations rattachées à cette spécialité.</CardDescription>
            </CardHeader>
            <CardContent>
              {specialty.services.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun service rattaché à cette spécialité.
                </p>
              ) : (
                <ul className="divide-y text-sm">
                  {specialty.services.map((service) => (
                    <li
                      key={service.id}
                      className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <Link
                        href={`/admin/services/${service.id}`}
                        className="truncate underline-offset-4 hover:underline"
                      >
                        {service.name}
                      </Link>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {formatXof(service.price_xof)}
                        {service.is_active ? "" : " · inactif"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Stethoscope className="text-primary size-4" />
                Médecins
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <p>
                <span className="text-muted-foreground">Médecins rattachés :</span>{" "}
                {specialty.doctorCount}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                Modifiez la spécialité d&apos;un médecin depuis sa fiche.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Trash2 className="text-destructive size-4" />
                Supprimer la spécialité
              </CardTitle>
              <CardDescription>
                Si elle est liée à des services ou des médecins, elle sera désactivée au lieu
                d&apos;être supprimée.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={deleteSpecialtyFormAction}>
                <input type="hidden" name="specialtyId" value={specialty.id} />
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <ConfirmSubmitButton
                  variant="destructive"
                  size="sm"
                  message="Supprimer cette spécialité ? Si elle est utilisée, elle sera désactivée."
                  pendingLabel="Suppression…"
                >
                  <Trash2 className="size-4" />
                  Supprimer cette spécialité
                </ConfirmSubmitButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
