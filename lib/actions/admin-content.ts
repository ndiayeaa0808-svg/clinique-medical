"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/slug";
import {
  blogPostCreateSchema,
  blogPostUpdateSchema,
  publicPageCreateSchema,
  publicPageUpdateSchema,
} from "@/lib/validations/admin-content";
import type { Json } from "@/types/database";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function safeAdminPath(value: string, fallback: string): string {
  return value.startsWith("/admin") ? value : fallback;
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Vous n'avez pas les droits nécessaires pour cette action.");
  }
  return session;
}

function resolveSlug(title: string, slug: string, redirectTo: string): string {
  const value = slug.trim().length > 0 ? slug.trim() : slugify(title);
  if (value.length === 0) {
    redirectWithError(redirectTo, "Identifiant URL introuvable. Renseignez-le manuellement.");
  }
  return value;
}

function parseContent(raw: string | undefined, redirectTo: string): Json {
  const value = (raw ?? "").trim();
  if (value.length === 0) {
    return { blocks: [] };
  }
  try {
    return JSON.parse(value) as Json;
  } catch {
    redirectWithError(redirectTo, "Le contenu JSON est invalide.");
  }
}

function mapWriteError(
  error: { code?: string; message: string },
  duplicateMessage: string,
): string {
  if (error.code === "23505") {
    return duplicateMessage;
  }
  if (error.code === "23514") {
    return "Valeur hors limites. Vérifiez les champs du formulaire.";
  }
  return error.message;
}

function revalidateContent(extra: string[] = []) {
  for (const path of ["/admin", "/admin/contenu", "/blog", ...extra]) {
    revalidatePath(path);
  }
}

export async function createPublicPageFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/contenu/pages/nouveau";
  const parsed = publicPageCreateSchema.safeParse({
    title: read(formData, "title"),
    slug: read(formData, "slug"),
    content: read(formData, "content"),
    status: read(formData, "status"),
    ogImage: read(formData, "ogImage"),
    seoTitle: read(formData, "seoTitle"),
    seoDescription: read(formData, "seoDescription"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("settings.update", redirectTo);
  const slug = resolveSlug(parsed.data.title, parsed.data.slug ?? "", redirectTo);
  const content = parseContent(parsed.data.content, redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_pages")
    .insert({
      slug,
      title: parsed.data.title,
      content,
      status: parsed.data.status,
      seo_title: parsed.data.seoTitle ? parsed.data.seoTitle : null,
      seo_description: parsed.data.seoDescription ? parsed.data.seoDescription : null,
      og_image: parsed.data.ogImage ? parsed.data.ogImage : null,
      updated_by: session.user.id,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error
        ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.")
        : "Impossible de créer la page.",
    );
  }

  revalidateContent([`/admin/contenu/pages/${data.id}`]);
  redirect(`/admin/contenu/pages/${data.id}?cree=1`);
}

export async function updatePublicPageFormAction(formData: FormData): Promise<void> {
  const pageId = read(formData, "pageId");
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), `/admin/contenu/pages/${pageId}`);
  const parsed = publicPageUpdateSchema.safeParse({
    title: read(formData, "title"),
    slug: read(formData, "slug"),
    content: read(formData, "content"),
    status: read(formData, "status"),
    ogImage: read(formData, "ogImage"),
    seoTitle: read(formData, "seoTitle"),
    seoDescription: read(formData, "seoDescription"),
  });

  if (!pageId) {
    redirectWithError("/admin/contenu", "Page introuvable.");
  }
  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("settings.update", redirectTo);
  const slug = resolveSlug(parsed.data.title, parsed.data.slug ?? "", redirectTo);
  const content = parseContent(parsed.data.content, redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_pages")
    .update({
      slug,
      title: parsed.data.title,
      content,
      status: parsed.data.status,
      seo_title: parsed.data.seoTitle ? parsed.data.seoTitle : null,
      seo_description: parsed.data.seoDescription ? parsed.data.seoDescription : null,
      og_image: parsed.data.ogImage ? parsed.data.ogImage : null,
      updated_by: session.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", pageId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.") : "Page introuvable.",
    );
  }

  revalidateContent([`/admin/contenu/pages/${pageId}`, `/${slug}`]);
  redirect(`${redirectTo}?maj=1`);
}

export async function createBlogPostFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/contenu/articles/nouveau";
  const parsed = blogPostCreateSchema.safeParse({
    title: read(formData, "title"),
    slug: read(formData, "slug"),
    excerpt: read(formData, "excerpt"),
    content: read(formData, "content"),
    coverUrl: read(formData, "coverUrl"),
    status: read(formData, "status"),
    seoTitle: read(formData, "seoTitle"),
    seoDescription: read(formData, "seoDescription"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("settings.update", redirectTo);
  const slug = resolveSlug(parsed.data.title, parsed.data.slug ?? "", redirectTo);
  const now = new Date().toISOString();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .insert({
      slug,
      title: parsed.data.title,
      excerpt: parsed.data.excerpt ? parsed.data.excerpt : null,
      content: parsed.data.content,
      cover_url: parsed.data.coverUrl ? parsed.data.coverUrl : null,
      author_id: session.user.id,
      status: parsed.data.status,
      published_at: parsed.data.status === "published" ? now : null,
      seo_title: parsed.data.seoTitle ? parsed.data.seoTitle : null,
      seo_description: parsed.data.seoDescription ? parsed.data.seoDescription : null,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error
        ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.")
        : "Impossible de créer l'article.",
    );
  }

  revalidateContent([`/admin/contenu/articles/${data.id}`, `/blog/${slug}`]);
  redirect(`/admin/contenu/articles/${data.id}?cree=1`);
}

export async function updateBlogPostFormAction(formData: FormData): Promise<void> {
  const postId = read(formData, "postId");
  const redirectTo = safeAdminPath(
    read(formData, "redirectTo"),
    `/admin/contenu/articles/${postId}`,
  );
  const parsed = blogPostUpdateSchema.safeParse({
    title: read(formData, "title"),
    slug: read(formData, "slug"),
    excerpt: read(formData, "excerpt"),
    content: read(formData, "content"),
    coverUrl: read(formData, "coverUrl"),
    status: read(formData, "status"),
    seoTitle: read(formData, "seoTitle"),
    seoDescription: read(formData, "seoDescription"),
  });

  if (!postId) {
    redirectWithError("/admin/contenu", "Article introuvable.");
  }
  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("settings.update", redirectTo);
  const slug = resolveSlug(parsed.data.title, parsed.data.slug ?? "", redirectTo);

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("blog_posts")
    .select("slug, published_at")
    .eq("id", postId)
    .maybeSingle();

  if (!current) {
    redirectWithError(redirectTo, "Article introuvable.");
  }

  const now = new Date().toISOString();
  const publishedAt = current.published_at ?? (parsed.data.status === "published" ? now : null);

  const { data, error } = await supabase
    .from("blog_posts")
    .update({
      slug,
      title: parsed.data.title,
      excerpt: parsed.data.excerpt ? parsed.data.excerpt : null,
      content: parsed.data.content,
      cover_url: parsed.data.coverUrl ? parsed.data.coverUrl : null,
      status: parsed.data.status,
      published_at: publishedAt,
      seo_title: parsed.data.seoTitle ? parsed.data.seoTitle : null,
      seo_description: parsed.data.seoDescription ? parsed.data.seoDescription : null,
      updated_at: now,
    })
    .eq("id", postId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error
        ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.")
        : "Article introuvable.",
    );
  }

  revalidateContent([
    `/admin/contenu/articles/${postId}`,
    `/blog`,
    `/blog/${slug}`,
    `/blog/${current.slug}`,
  ]);
  redirect(`${redirectTo}?maj=1`);
}
