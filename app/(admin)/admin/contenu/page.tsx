import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Newspaper, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  getAdminBlogPosts,
  getAdminPublicPages,
  getContentStats,
} from "@/lib/services/admin-content";

export const metadata: Metadata = {
  title: "Contenu",
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Brouillon",
  published: "Publié",
  archived: "Archivé",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function AdminContentPage() {
  const session = await requirePermission("settings.view");
  const canEdit = session.permissions.includes("settings.update");

  const [stats, pages, posts] = await Promise.all([
    getContentStats(),
    getAdminPublicPages(),
    getAdminBlogPosts(),
  ]);

  const kpis = [
    { label: "Pages", value: stats.pages, hint: `${stats.publishedPages} publiées` },
    { label: "Articles", value: stats.posts, hint: `${stats.publishedPosts} publiés` },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileText className="text-primary size-5" />
          Contenu
        </h1>
        <p className="text-muted-foreground text-sm">
          Pages publiques et articles du blog de la clinique.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-2 py-4">
            <CardContent className="px-4">
              <p className="text-muted-foreground text-xs">{kpi.label}</p>
              <p className="text-xl font-semibold">{kpi.value.toLocaleString("fr-FR")}</p>
              <p className="text-muted-foreground text-xs">{kpi.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4" /> Pages publiques
            </CardTitle>
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/contenu/pages/nouveau">
                  <Plus className="size-4" /> Nouvelle
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {pages.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune page.</p>
            ) : (
              <ul className="divide-y text-sm">
                {pages.map((page) => (
                  <li key={page.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/contenu/pages/${page.id}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {page.title}
                      </Link>
                      <p className="text-muted-foreground truncate text-xs">
                        /{page.slug} · {formatDate(page.updated_at)}
                      </p>
                    </div>
                    <Badge variant={page.status === "published" ? "default" : "secondary"}>
                      {STATUS_LABEL[page.status] ?? page.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Newspaper className="size-4" /> Articles du blog
            </CardTitle>
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/contenu/articles/nouveau">
                  <Plus className="size-4" /> Nouvel
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {posts.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun article.</p>
            ) : (
              <ul className="divide-y text-sm">
                {posts.map((post) => (
                  <li key={post.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/contenu/articles/${post.id}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {post.title}
                      </Link>
                      <p className="text-muted-foreground truncate text-xs">
                        {formatDate(post.published_at ?? post.updated_at)}
                      </p>
                    </div>
                    <Badge variant={post.status === "published" ? "default" : "secondary"}>
                      {STATUS_LABEL[post.status] ?? post.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
