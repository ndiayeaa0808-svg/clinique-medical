"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { expenseIdSchema, expenseSchema } from "@/lib/validations/expenses";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(message: string): never {
  const target = new URL("/admin/depenses", "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

async function requireExpensesManager() {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes("expenses.manage")) {
    redirectWithError("Accès refusé : gestion des dépenses non autorisée.");
  }
  return session;
}

export async function createExpenseFormAction(formData: FormData): Promise<void> {
  const parsed = expenseSchema.safeParse({
    label: read(formData, "label"),
    category: read(formData, "category"),
    amountXof: read(formData, "amountXof"),
    spentAt: read(formData, "spentAt"),
    notes: read(formData, "notes"),
  });

  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? "Dépense invalide.");
  }

  const session = await requireExpensesManager();
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    label: parsed.data.label,
    category: parsed.data.category ? parsed.data.category : null,
    amount_xof: parsed.data.amountXof,
    spent_at: parsed.data.spentAt,
    notes: parsed.data.notes ? parsed.data.notes : null,
    recorded_by: session.profile.id,
  });

  if (error) {
    redirectWithError(error.message);
  }

  revalidatePath("/admin/depenses");
  revalidatePath("/admin/statistiques");
  redirect("/admin/depenses?cree=1");
}

export async function deleteExpenseFormAction(formData: FormData): Promise<void> {
  const parsed = expenseIdSchema.safeParse({ expenseId: read(formData, "expenseId") });
  if (!parsed.success) {
    redirectWithError("Dépense invalide.");
  }

  await requireExpensesManager();

  const supabase = await createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", parsed.data.expenseId);

  if (error) {
    redirectWithError(error.message);
  }

  revalidatePath("/admin/depenses");
  revalidatePath("/admin/statistiques");
  redirect("/admin/depenses?supprime=1");
}
