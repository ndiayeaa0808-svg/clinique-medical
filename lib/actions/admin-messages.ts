"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { contactStatusSchema } from "@/lib/validations/admin-messages";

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

export async function updateContactMessageStatusFormAction(formData: FormData): Promise<void> {
  const messageId = read(formData, "messageId");
  const redirectTo = safeAdminPath(
    read(formData, "redirectTo"),
    messageId ? `/admin/messages/${messageId}` : "/admin/messages",
  );

  const parsed = contactStatusSchema.safeParse({
    messageId,
    status: read(formData, "status"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("settings.update")) {
    redirectWithError(redirectTo, "Vous n'avez pas les droits nécessaires pour cette action.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contact_messages")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.messageId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Message introuvable.");
  }

  revalidatePath("/admin");
  revalidatePath("/admin/messages");
  revalidatePath(`/admin/messages/${parsed.data.messageId}`);

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("maj", "1");
  redirect(`${target.pathname}${target.search}`);
}
