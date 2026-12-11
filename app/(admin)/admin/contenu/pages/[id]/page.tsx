import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, FileText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContentStatusBadge } from "@/components/admin/content-status-badge";
import { PublicPageForm } from "@/components/admin/public-page-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getAdminPublicPageById } from "@/lib/services/admin-content";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche page",
};

type SearchParams = { erreur?: string; cree?: string; maj?: string };

export default async function AdminPublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.update");
  const { id } = await params;
  const query = await searchParams;
  const page = await getAdminPublicPageById(id);

  if (!page) {
    notFound();
  }

  const redirectTo = `/admin/contenu/pages/${page.id}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/contenu">
            <ChevronLeft className="size-4" />
            Contenu
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <FileText className="text-primary size-5" />
            {page.title}
          </h1>
          <ContentStatusBadge status={page.status} />
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="La page a été créée." /> : null}
      {query.maj ? <FormAlert variant="success" message="La page a été mise à jour." /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Modifier la page</CardTitle>
            <CardDescription>Les changements sont immédiats.</CardDescription>
          </CardHeader>
          <CardContent>
            <PublicPageForm
              page={page}
              redirectTo={redirectTo}
              submitLabel="Enregistrer"
              error={query.erreur}
            />
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Informations</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <p>
              <span className="text-muted-foreground">Identifiant URL :</span>{" "}
              <span className="font-mono text-xs">/{page.slug}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Créée le :</span>{" "}
              {formatDate(page.created_at)}
            </p>
            <p>
              <span className="text-muted-foreground">Mise à jour le :</span>{" "}
              {formatDate(page.updated_at)}
            </p>
            <p>
              <span className="text-muted-foreground">Statut :</span>{" "}
              {page.status === "published" ? "visible publiquement" : "non publiée"}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
