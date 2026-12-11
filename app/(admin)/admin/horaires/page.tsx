import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Settings } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ClinicHourForm } from "@/components/admin/clinic-hour-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getClinicHoursForAdmin } from "@/lib/services/admin-settings";

export const metadata: Metadata = {
  title: "Horaires",
};

type SearchParams = { erreur?: string; maj?: string };

export default async function AdminHoursPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.view");
  const query = await searchParams;
  const hours = await getClinicHoursForAdmin();
  const byDay = new Map(hours.map((hour) => [hour.day_of_week, hour]));

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Clock className="text-primary size-5" />
            Horaires d&apos;ouverture
          </h1>
          <p className="text-muted-foreground text-sm">
            Ces horaires sont affichés sur le site public et utilisés comme repère pour la prise de
            rendez-vous.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/admin/parametres">
            <Settings className="size-4" />
            Paramètres
          </Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Les horaires ont été enregistrés." />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Semaine</CardTitle>
          <CardDescription>
            Chaque jour est enregistré indépendamment. Un jour fermé reste affiché comme fermé.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {Array.from({ length: 7 }, (_, dayOfWeek) => (
            <ClinicHourForm key={dayOfWeek} dayOfWeek={dayOfWeek} hour={byDay.get(dayOfWeek)} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
