import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, ExternalLink, Stethoscope, Trash2 } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { ServiceForm } from "@/components/admin/service-form";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { deleteServiceFormAction } from "@/lib/actions/admin-catalog";
import { requirePermission } from "@/lib/auth/session";
import { getAllSpecialties, getAdminServiceDetail } from "@/lib/services/admin-catalog";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche service",
};

type SearchParams = {
  erreur?: string;
  cree?: string;
  maj?: string;
};

export default async function AdminServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.view");
  const { id } = await params;
  const query = await searchParams;
  const [service, specialties] = await Promise.all([
    getAdminServiceDetail(id),
    getAllSpecialties(),
  ]);

  if (!service) {
    notFound();
  }

  const redirectTo = `/admin/services/${service.id}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/services">
            <ChevronLeft className="size-4" />
            Services
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                <ClipboardList className="text-primary size-5" />
                {service.name}
              </h1>
              <AccountStatusBadge isActive={service.is_active} />
            </div>
            <p className="text-muted-foreground text-sm">
              {service.specialtyName ?? "Sans spécialité"} · {formatXof(service.price_xof)} ·{" "}
              {service.duration_minutes} min
            </p>
          </div>
          {service.is_active ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/services/${service.slug}`} target="_blank">
                Voir la page publique
                <ExternalLink className="size-4" />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="Le service a été créé." /> : null}
      {query.maj ? <FormAlert variant="success" message="Le service a été mis à jour." /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Modifier le service</CardTitle>
            <CardDescription>Les changements de tarif ou de statut sont immédiats.</CardDescription>
          </CardHeader>
          <CardContent>
            <ServiceForm
              service={service}
              specialties={specialties}
              redirectTo={redirectTo}
              submitLabel="Enregistrer"
              error={query.erreur}
            />
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informations</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <p>
                <span className="text-muted-foreground">Identifiant URL :</span>{" "}
                <span className="font-mono text-xs">{service.slug}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Créé le :</span>{" "}
                {formatDate(service.created_at)}
              </p>
              <p>
                <span className="text-muted-foreground">Médecins associés :</span>{" "}
                {service.doctorCount}
              </p>
              {service.image_url ? (
                <p className="text-muted-foreground truncate text-xs">
                  Image : {service.image_url}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Stethoscope className="text-primary size-4" />
                Médecins associés
              </CardTitle>
              <CardDescription>Générés à partir de la spécialité du praticien.</CardDescription>
            </CardHeader>
            <CardContent>
              {service.doctors.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun médecin n&apos;est associé à ce service.
                </p>
              ) : (
                <ul className="grid gap-1 text-sm">
                  {service.doctors.map((doctor) => (
                    <li key={doctor.id}>
                      <Link
                        href={`/admin/medecins/${doctor.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {doctor.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Trash2 className="text-destructive size-4" />
                Supprimer le service
              </CardTitle>
              <CardDescription>
                S&apos;il est déjà utilisé dans des rendez-vous ou factures, il sera désactivé
                au lieu d&apos;être supprimé.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={deleteServiceFormAction}>
                <input type="hidden" name="serviceId" value={service.id} />
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <ConfirmSubmitButton
                  variant="destructive"
                  size="sm"
                  message="Supprimer ce service ? S'il est utilisé, il sera désactivé."
                  pendingLabel="Suppression…"
                >
                  <Trash2 className="size-4" />
                  Supprimer ce service
                </ConfirmSubmitButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
