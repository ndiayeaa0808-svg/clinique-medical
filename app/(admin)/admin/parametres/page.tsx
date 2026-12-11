import type { Metadata } from "next";
import { ExternalLink, Settings } from "lucide-react";
import Link from "next/link";

import { FormAlert } from "@/components/auth/form-alert";
import { ClinicPinForm } from "@/components/admin/clinic-pin-form";
import { ClinicSettingsForm } from "@/components/admin/clinic-settings-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getClinicPinState, getClinicSettingsForAdmin } from "@/lib/services/admin-settings";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Paramètres",
};

type SearchParams = { erreur?: string; maj?: string };

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.view");
  const query = await searchParams;
  const [settings, pinState] = await Promise.all([
    getClinicSettingsForAdmin(),
    getClinicPinState(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Settings className="text-primary size-5" />
            Paramètres de la clinique
          </h1>
          <p className="text-muted-foreground text-sm">
            Coordonnées, identité visuelle et devise utilisées sur le site et les documents.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/contact" target="_blank">
            Voir la page contact
            <ExternalLink className="size-4" />
          </Link>
        </Button>
      </div>

      {query.maj ? (
        <FormAlert variant="success" message="Les paramètres ont été enregistrés." />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Informations</CardTitle>
            <CardDescription>
              Ces valeurs alimentent l&apos;en-tête du site, le pied de page, les ordonnances et les
              factures.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ClinicSettingsForm settings={settings} error={query.erreur} />
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">État</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <p>
                <span className="text-muted-foreground">Nom affiché :</span>{" "}
                {settings?.name ?? "Non défini"}
              </p>
              <p>
                <span className="text-muted-foreground">Adresse :</span>{" "}
                {settings?.address ?? "Non définie"}
              </p>
              <p>
                <span className="text-muted-foreground">Devise :</span>{" "}
                {settings?.currency ?? "XOF"}
              </p>
              <p>
                <span className="text-muted-foreground">Dernière mise à jour :</span>{" "}
                {settings ? formatDate(settings.updated_at) : "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Horaires d&apos;ouverture</CardTitle>
              <CardDescription>
                Les jours et horaires de la clinique se règlent séparément.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/horaires">Gérer les horaires</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Code PIN de sécurité</CardTitle>
          <CardDescription>
            Obligatoire pour annuler une facture, un ticket de caisse ou supprimer un patient.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClinicPinForm
            configured={pinState.configured}
            updatedAt={pinState.updatedAt ? formatDate(pinState.updatedAt) : null}
          />
        </CardContent>
      </Card>
    </div>
  );
}
