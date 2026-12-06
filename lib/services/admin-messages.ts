import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ContactMessageRow, ContactStatus } from "@/types/database";

export type ContactMessageStats = {
  total: number;
  new: number;
  read: number;
  replied: number;
  archived: number;
};

function sanitizeSearch(term: string): string {
  return term
    .trim()
    .slice(0, 60)
    .replace(/[%_,()]/g, " ");
}

export async function getAdminContactMessages(
  filter: { q?: string; status?: ContactStatus } = {},
): Promise<ContactMessageRow[]> {
  const supabase = await createClient();

  let request = supabase
    .from("contact_messages")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (filter.status) {
    request = request.eq("status", filter.status);
  }

  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    request = request.or(
      `name.ilike.${pattern},email.ilike.${pattern},subject.ilike.${pattern},message.ilike.${pattern}`,
    );
  }

  const { data } = await request;
  return data ?? [];
}

export async function getAdminContactMessageById(id: string): Promise<ContactMessageRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("contact_messages").select("*").eq("id", id).maybeSingle();

  return data;
}

export async function getContactMessageStats(): Promise<ContactMessageStats> {
  const supabase = await createClient();

  const [total, newCount, readCount, repliedCount, archivedCount] = await Promise.all([
    supabase.from("contact_messages").select("id", { count: "exact", head: true }),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "new"),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "read"),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "replied"),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "archived"),
  ]);

  return {
    total: total.count ?? 0,
    new: newCount.count ?? 0,
    read: readCount.count ?? 0,
    replied: repliedCount.count ?? 0,
    archived: archivedCount.count ?? 0,
  };
}
