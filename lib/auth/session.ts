import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { isSupabaseConfigured } from "@/lib/env";
import {
  isStaffRole,
  pickPrimaryRole,
  ROLE_HOME,
  type UserRole,
} from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/database";

export type SessionContext = {
  user: User;
  profile: ProfileRow;
  role: UserRole;
  /** Permissions effectives calculées par la base (`current_permissions`). */
  permissions: readonly string[];
};

/**
 * Contexte de session vérifié côté serveur : utilisateur authentifié, profil
 * actif non supprimé, compte non bloqué, rôle effectif et permissions.
 * Retourne null si Supabase n'est pas configuré ou si l'accès est invalide.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  // Profil, rôles et permissions en parallèle : une seule latence réseau.
  const [profileResult, roleResult, permissionsResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id).eq("is_active", true),
    supabase.rpc("current_permissions"),
  ]);

  const profile = profileResult.data;
  if (!profile || !profile.is_active || profile.deleted_at) {
    return null;
  }

  if (profile.status !== "active") {
    return null;
  }

  if (profile.blocked_until && new Date(profile.blocked_until).getTime() > Date.now()) {
    return null;
  }

  const role = pickPrimaryRole((roleResult.data ?? []).map((row) => row.role));

  if (!role || !isStaffRole(role)) {
    return null;
  }

  const permissions = Array.isArray(permissionsResult.data)
    ? (permissionsResult.data as string[])
    : [];

  return { user, profile, role, permissions };
});

export function sessionHasPermission(
  context: SessionContext,
  permission: string,
): boolean {
  return context.permissions.includes(permission);
}

export async function requireAuth(): Promise<SessionContext> {
  const context = await getSessionContext();
  if (!context) {
    redirect("/connexion");
  }
  if (context.profile.must_change_password) {
    redirect("/changer-mot-de-passe");
  }
  return context;
}

export async function requireRole(
  allowed: UserRole | readonly UserRole[],
): Promise<SessionContext> {
  const context = await requireAuth();
  const list: readonly UserRole[] = typeof allowed === "string" ? [allowed] : allowed;

  // L'administrateur est super-utilisateur : il accède à tous les espaces
  // protégés par un rôle (médecin, etc.) sans être membre de ce rôle.
  if (context.role !== "admin" && !list.includes(context.role)) {
    redirect(ROLE_HOME[context.role]);
  }

  return context;
}

/**
 * Exige une permission granulaire. Redirige vers l'accueil du rôle si absente.
 * La vérification définitive est également appliquée par RLS et les RPC.
 */
export async function requirePermission(permission: string): Promise<SessionContext> {
  const context = await requireAuth();

  if (!context.permissions.includes(permission)) {
    redirect(ROLE_HOME[context.role]);
  }

  return context;
}
