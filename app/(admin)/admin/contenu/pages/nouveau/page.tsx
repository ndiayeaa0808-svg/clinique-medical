import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, FileText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { PublicPageForm } from "@/components/admin/public-page-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Nouvelle page",
};

type SearchParams = { erreur?: string };

export default async function NewPublicPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.update");
  const query = await searchParams;
  const redirectTo = "/admin/contenu/pages/nouveau";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/contenu">
            <ChevronLeft className="size-4" />
            Contenu
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileText className="text-primary size-5" />
          Nouvelle page publique
        </h1>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Page</CardTitle>
          <CardDescription>
            L&apos;identifiant URL est généré depuis le titre s&apos;il est laissé vide.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PublicPageForm redirectTo={redirectTo} submitLabel="Créer la page" />
        </CardContent>
      </Card>
    </div>
  );
}
