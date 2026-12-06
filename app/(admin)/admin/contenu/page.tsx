import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ExternalLink, FileText, Newspaper, Plus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContentStatusBadge } from "@/components/admin/content-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import {
  getAdminBlogPosts,
  getAdminPublicPages,
  getContentStats,
} from "@/lib/services/admin-content";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Contenu",
};

type SearchParams = { erreur?: string };

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("admin");
  const query = await searchParams;
  const [pages, posts, stats] = await Promise.all([
    getAdminPublicPages(),
    getAdminBlogPosts(),
    getContentStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileText className="text-primary size-5" />
          Contenu
        </h1>
        <p className="text-muted-foreground text-sm">
          Pages institutionnelles et articles publiés sur le site public.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Pages</p>
            <p className="text-2xl font-semibold">{stats.pages}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Pages publiées</p>
            <p className="text-2xl font-semibold">{stats.publishedPages}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Articles</p>
            <p className="text-2xl font-semibold">{stats.posts}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Articles publiés</p>
            <p className="text-2xl font-semibold">{stats.publishedPosts}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="grid gap-1">
              <CardTitle className="text-base">Pages publiques</CardTitle>
              <CardDescription>
                Contenus institutionnels identifiés par un slug (JSON structuré).
              </CardDescription>
            </div>
            <Button asChild size="sm">
              <Link href="/admin/contenu/pages/nouveau">
                <Plus className="size-4" />
                Nouvelle page
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {pages.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune page enregistrée.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Créez une page institutionnelle pour commencer.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {pages.map((page) => (
                <li key={page.id} className="flex flex-wrap items-center gap-3 py-1">
                  <Link
                    href={`/admin/contenu/pages/${page.id}`}
                    className="hover:bg-accent -mx-2 flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors"
                  >
                    <span className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">{page.title}</span>
                      <span className="text-muted-foreground truncate font-mono text-xs">
                        /{page.slug}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-muted-foreground hidden text-xs sm:inline">
                        {formatDate(page.updated_at)}
                      </span>
                      <ContentStatusBadge status={page.status} />
                      <ChevronRight className="text-muted-foreground size-4" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="grid gap-1">
              <CardTitle className="text-base">Articles de blog</CardTitle>
              <CardDescription>Articles visibles sur `/blog` une fois publiés.</CardDescription>
            </div>
            <Button asChild size="sm">
              <Link href="/admin/contenu/articles/nouveau">
                <Plus className="size-4" />
                Nouvel article
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {posts.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun article enregistré.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Rédigez un premier article pour alimenter le blog.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {posts.map((post) => (
                <li key={post.id} className="flex flex-wrap items-center gap-3 py-1">
                  <Link
                    href={`/admin/contenu/articles/${post.id}`}
                    className="hover:bg-accent -mx-2 flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors"
                  >
                    <span className="grid min-w-0 gap-0.5">
                      <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                        <Newspaper className="text-muted-foreground size-3.5 shrink-0" />
                        {post.title}
                      </span>
                      <span className="text-muted-foreground truncate font-mono text-xs">
                        /blog/{post.slug}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-muted-foreground hidden text-xs sm:inline">
                        {formatDate(post.published_at ?? post.updated_at)}
                      </span>
                      <ContentStatusBadge status={post.status} />
                      <ChevronRight className="text-muted-foreground size-4" />
                    </span>
                  </Link>
                  {post.status === "published" ? (
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/blog/${post.slug}`} target="_blank">
                        <ExternalLink className="size-4" />
                        <span className="sr-only">Voir l&apos;article public</span>
                      </Link>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
