import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, HeartPulse } from "lucide-react";

import { SpecialtyForm } from "@/components/admin/specialty-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Nouvelle spécialité",
};

type SearchParams = { erreur?: string };

export default async function AdminNewSpecialtyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.manage");
  const query = await searchParams;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/specialites">
            <ChevronLeft className="size-4" />
            Spécialités
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <HeartPulse className="text-primary size-5" />
            Nouvelle spécialité
          </h1>
          <p className="text-muted-foreground text-sm">
            Une spécialité active apparaît sur le site public et peut regrouper des services.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Informations de la spécialité</CardTitle>
          <CardDescription>
            Le nom et l&apos;ordre d&apos;affichage sont visibles publiquement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SpecialtyForm
            redirectTo="/admin/specialites/nouveau"
            submitLabel="Créer la spécialité"
            error={query.erreur}
          />
        </CardContent>
      </Card>
    </div>
  );
}
