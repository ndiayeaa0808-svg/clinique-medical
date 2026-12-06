import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { BlogPostRow, PublicPageRow } from "@/types/database";

export type ContentStats = {
  pages: number;
  publishedPages: number;
  posts: number;
  publishedPosts: number;
};

export async function getAdminPublicPages(): Promise<PublicPageRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_pages")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(100);

  return data ?? [];
}

export async function getAdminPublicPageById(id: string): Promise<PublicPageRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("public_pages").select("*").eq("id", id).maybeSingle();

  return data;
}

export async function getAdminBlogPosts(): Promise<BlogPostRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(100);

  return data ?? [];
}

export async function getAdminBlogPostById(id: string): Promise<BlogPostRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("blog_posts").select("*").eq("id", id).maybeSingle();

  return data;
}

export async function getContentStats(): Promise<ContentStats> {
  const supabase = await createClient();

  const [pages, publishedPages, posts, publishedPosts] = await Promise.all([
    supabase.from("public_pages").select("id", { count: "exact", head: true }),
    supabase
      .from("public_pages")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
    supabase.from("blog_posts").select("id", { count: "exact", head: true }),
    supabase
      .from("blog_posts")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
  ]);

  return {
    pages: pages.count ?? 0,
    publishedPages: publishedPages.count ?? 0,
    posts: posts.count ?? 0,
    publishedPosts: publishedPosts.count ?? 0,
  };
}
