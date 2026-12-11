import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink, Newspaper } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContentStatusBadge } from "@/components/admin/content-status-badge";
import { BlogPostForm } from "@/components/admin/blog-post-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getAdminBlogPostById } from "@/lib/services/admin-content";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche article",
};

type SearchParams = { erreur?: string; cree?: string; maj?: string };

export default async function AdminBlogPost({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.update");
  const { id } = await params;
  const query = await searchParams;
  const post = await getAdminBlogPostById(id);

  if (!post) {
    notFound();
  }

  const redirectTo = `/admin/contenu/articles/${post.id}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/contenu">
            <ChevronLeft className="size-4" />
            Contenu
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Newspaper className="text-primary size-5" />
              {post.title}
            </h1>
            <ContentStatusBadge status={post.status} />
          </div>
          {post.status === "published" ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/blog/${post.slug}`} target="_blank">
                Voir l&apos;article
                <ExternalLink className="size-4" />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="L'article a été créé." /> : null}
      {query.maj ? <FormAlert variant="success" message="L'article a été mis à jour." /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Modifier l&apos;article</CardTitle>
            <CardDescription>
              La date de publication est conservée lors des modifications.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BlogPostForm
              post={post}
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
              <span className="font-mono text-xs">/blog/{post.slug}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Créé le :</span> {formatDate(post.created_at)}
            </p>
            <p>
              <span className="text-muted-foreground">Publié le :</span>{" "}
              {post.published_at ? formatDate(post.published_at) : "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Mise à jour le :</span>{" "}
              {formatDate(post.updated_at)}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
