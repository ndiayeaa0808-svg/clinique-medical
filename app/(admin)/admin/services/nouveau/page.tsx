import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ClipboardList } from "lucide-react";

import { ServiceForm } from "@/components/admin/service-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getAllSpecialties } from "@/lib/services/admin-catalog";

export const metadata: Metadata = {
  title: "Nouveau service",
};

type SearchParams = { erreur?: string };

export default async function AdminNewServicePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.manage");
  const query = await searchParams;
  const specialties = await getAllSpecialties();

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/services">
            <ChevronLeft className="size-4" />
            Services
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ClipboardList className="text-primary size-5" />
            Nouveau service
          </h1>
          <p className="text-muted-foreground text-sm">
            Le service sera immédiatement proposé aux patients s&apos;il est actif.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Informations du service</CardTitle>
          <CardDescription>
            Tarif, durée et spécialité déterminent la réservation et la facturation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ServiceForm
            specialties={specialties}
            redirectTo="/admin/services/nouveau"
            submitLabel="Créer le service"
            error={query.erreur}
          />
        </CardContent>
      </Card>
    </div>
  );
}
