"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { isValidPinFormat, verifyClinicPin } from "@/lib/security/pin";
import { createClient } from "@/lib/supabase/server";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function safeReceptionPath(value: string, fallback: string): string {
  return value.startsWith("/reception") ? value : fallback;
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Accès refusé : autorisation insuffisante.");
  }
  return session;
}

export async function cancelCashReceiptFormAction(formData: FormData): Promise<void> {
  const receiptId = read(formData, "receiptId");
  const redirectTo = safeReceptionPath(
    read(formData, "redirectTo"),
    receiptId ? `/reception/caisse/${receiptId}` : "/reception/caisse",
  );
  const reason = read(formData, "reason").trim();

  if (!receiptId) {
    redirectWithError(redirectTo, "Ticket de caisse introuvable.");
  }
  if (reason.length < 3) {
    redirectWithError(redirectTo, "Un motif d'annulation est requis.");
  }

  await requirePermissionOrError("receipts.cancel", redirectTo);

  const pin = read(formData, "pin");
  if (!isValidPinFormat(pin) || !(await verifyClinicPin(pin))) {
    redirectWithError(
      redirectTo,
      "Code PIN incorrect ou non configuré. Demandez à l'administrateur de le définir.",
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_cash_receipt", {
    p_receipt_id: receiptId,
    p_reason: reason,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidatePath("/reception/caisse");
  revalidatePath(redirectTo);

  const target = new URL(redirectTo, "http://localhost");
  target.searchParams.set("annule", "1");
  redirect(`${target.pathname}${target.search}`);
}
