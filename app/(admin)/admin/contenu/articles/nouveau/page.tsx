import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Newspaper } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { BlogPostForm } from "@/components/admin/blog-post-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Nouvel article",
};

type SearchParams = { erreur?: string };

export default async function NewBlogPost({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.update");
  const query = await searchParams;
  const redirectTo = "/admin/contenu/articles/nouveau";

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
          <Newspaper className="text-primary size-5" />
          Nouvel article
        </h1>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Article</CardTitle>
          <CardDescription>
            Un article publié sans date de publication reçoit la date du jour.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BlogPostForm redirectTo={redirectTo} submitLabel="Créer l'article" />
        </CardContent>
      </Card>
    </div>
  );
}
