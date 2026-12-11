"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  createStaffAccount,
  getRolePermissionDefaults,
  resetProvisionalPassword,
} from "@/lib/services/admin-users";
import { createClient } from "@/lib/supabase/server";
import {
  accountStatusMutationSchema,
  createUserSchema,
  userIdMutationSchema,
  userPermissionMutationSchema,
  userRoleMutationSchema,
  type CreateUserActionState,
} from "@/lib/validations/admin-users";
import type { UserRoleDb } from "@/types/database";

type SuccessKey = "maj" | "compte" | "statut" | "perm";

const ALL_PERMISSION_KEYS = new Set<string>(Object.values(PERMISSIONS));

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function toFieldErrors(error: {
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>;
}) {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function safeAdminPath(value: string, fallback: string): string {
  return value.startsWith("/admin") ? value : fallback;
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithSuccess(path: string, key: SuccessKey): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set(key, "1");
  redirect(`${target.pathname}${target.search}`);
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Permission insuffisante pour cette action.");
  }
  return session;
}

function revalidateAdminUsers(userId: string) {
  revalidatePath("/", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/utilisateurs");
  revalidatePath(`/admin/utilisateurs/${userId}`);
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Empêche de retirer le dernier administrateur actif, ce qui rendrait
 * l'administration de la clinique inaccessible.
 */
async function isLastActiveAdmin(supabase: ServerClient, userId: string): Promise<boolean> {
  const { data: targetRole } = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .eq("is_active", true)
    .maybeSingle();

  if (!targetRole) {
    return false;
  }

  const { data: otherRoles } = await supabase
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin")
    .eq("is_active", true)
    .neq("user_id", userId);

  const otherIds = [...new Set((otherRoles ?? []).map((row) => row.user_id))];
  if (otherIds.length === 0) {
    return true;
  }

  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .in("id", otherIds)
    .eq("is_active", true)
    .is("deleted_at", null);

  return (count ?? 0) === 0;
}

export async function setUserRoleFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/utilisateurs");
  const parsed = userRoleMutationSchema.safeParse({
    userId: read(formData, "userId"),
    role: read(formData, "role"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("users.update", redirectTo);
  if (parsed.data.userId === session.profile.id) {
    redirectWithError(redirectTo, "Vous ne pouvez pas modifier vos propres rôles.");
  }

  const supabase = await createClient();
  if (
    parsed.data.role === "admin" &&
    !parsed.data.isActive &&
    (await isLastActiveAdmin(supabase, parsed.data.userId))
  ) {
    redirectWithError(redirectTo, "Impossible de retirer le dernier administrateur actif.");
  }

  const { error } = await supabase.rpc("assign_role", {
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role as UserRoleDb,
    p_is_active: parsed.data.isActive,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateAdminUsers(parsed.data.userId);
  redirectWithSuccess(redirectTo, "maj");
}

export async function setUserStatusFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/utilisateurs");
  const parsed = accountStatusMutationSchema.safeParse({
    userId: read(formData, "userId"),
    status: read(formData, "status"),
    blockedUntil: read(formData, "blockedUntil"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("users.status.manage", redirectTo);
  if (parsed.data.userId === session.profile.id) {
    redirectWithError(redirectTo, "Vous ne pouvez pas modifier votre propre statut.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_account_status", {
    p_user_id: parsed.data.userId,
    p_status: parsed.data.status,
    p_blocked_until: parsed.data.blockedUntil,
    p_reason: parsed.data.reason,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateAdminUsers(parsed.data.userId);
  redirectWithSuccess(redirectTo, "statut");
}

export async function setUserPermissionFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/utilisateurs");
  const parsed = userPermissionMutationSchema.safeParse({
    userId: read(formData, "userId"),
    permissionKey: read(formData, "permissionKey"),
    state: read(formData, "state"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("users.permissions.manage", redirectTo);
  if (parsed.data.userId === session.profile.id) {
    redirectWithError(redirectTo, "Vous ne pouvez pas modifier vos propres permissions.");
  }

  const allowed =
    parsed.data.state === "allow" ? true : parsed.data.state === "deny" ? false : null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_permission", {
    p_user_id: parsed.data.userId,
    p_permission_key: parsed.data.permissionKey,
    p_allowed: allowed,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateAdminUsers(parsed.data.userId);
  redirectWithSuccess(redirectTo, "perm");
}

export async function createUserAction(
  _prevState: CreateUserActionState,
  formData: FormData,
): Promise<CreateUserActionState> {
  const parsed = createUserSchema.safeParse({
    firstName: read(formData, "firstName"),
    lastName: read(formData, "lastName"),
    email: read(formData, "email"),
    phone: read(formData, "phone"),
    role: read(formData, "role"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez corriger les champs du formulaire.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("users.create")) {
    return { status: "error", message: "Permission insuffisante pour créer un compte." };
  }

  if (!session.profile.clinic_id) {
    return {
      status: "error",
      message: "Votre compte n'est rattaché à aucune clinique. Contactez le support.",
    };
  }

  const permissionsManaged = read(formData, "permissionsManaged") === "true";
  const overrides: { key: string; allowed: boolean }[] = [];

  if (permissionsManaged) {
    const requestedPermissions = new Set(
      formData
        .getAll("permissions")
        .filter(
          (value): value is string => typeof value === "string" && ALL_PERMISSION_KEYS.has(value),
        ),
    );
    const defaultsByRole = await getRolePermissionDefaults([parsed.data.role]);
    const roleDefaults = new Set(defaultsByRole[parsed.data.role] ?? []);

    for (const key of ALL_PERMISSION_KEYS) {
      const requested = requestedPermissions.has(key);
      const byRole = roleDefaults.has(key);
      if (requested && !byRole) {
        overrides.push({ key, allowed: true });
      } else if (!requested && byRole) {
        overrides.push({ key, allowed: false });
      }
    }
  }

  if (overrides.length > 0 && !session.permissions.includes(PERMISSIONS.USERS_PERMISSIONS_MANAGE)) {
    return {
      status: "error",
      message: "Permission insuffisante pour personnaliser les permissions du nouveau compte.",
    };
  }

  try {
    const { userId, provisionalPassword } = await createStaffAccount({
      clinicId: session.profile.clinic_id,
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      email: parsed.data.email,
      phone: parsed.data.phone ? parsed.data.phone : null,
    });

    const supabase = await createClient();
    const { error: roleError } = await supabase.rpc("assign_role", {
      p_user_id: userId,
      p_role: parsed.data.role,
      p_is_active: true,
    });

    if (roleError) {
      return {
        status: "error",
        message: `Compte créé mais rôle non attribué : ${roleError.message}`,
      };
    }

    // Le trigger d'inscription attribue un rôle patient : on le retire.
    await supabase.rpc("assign_role", {
      p_user_id: userId,
      p_role: "patient",
      p_is_active: false,
    });

    const permissionErrors: string[] = [];
    for (const override of overrides) {
      const { error: permissionError } = await supabase.rpc("admin_set_user_permission", {
        p_user_id: userId,
        p_permission_key: override.key,
        p_allowed: override.allowed,
      });
      if (permissionError) {
        permissionErrors.push(permissionError.message);
      }
    }

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");

    return {
      status: "success",
      message:
        permissionErrors.length > 0
          ? `Compte créé, mais ${permissionErrors.length} permission(s) n'ont pas pu être appliquées : ${permissionErrors[0]}`
          : "Compte créé. Communiquez le mot de passe provisoire au collaborateur.",
      provisionalPassword,
      createdEmail: parsed.data.email,
      createdUserId: userId,
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Création du compte impossible.",
    };
  }
}

export async function resetUserPasswordAction(
  _prevState: CreateUserActionState,
  formData: FormData,
): Promise<CreateUserActionState> {
  const parsed = userIdMutationSchema.safeParse({ userId: read(formData, "userId") });

  if (!parsed.success) {
    return { status: "error", message: "Utilisateur invalide." };
  }

  const session = await getSessionContext();
  if (!session || !session.permissions.includes("users.update")) {
    return { status: "error", message: "Permission insuffisante." };
  }

  try {
    const { provisionalPassword } = await resetProvisionalPassword(parsed.data.userId);
    revalidateAdminUsers(parsed.data.userId);
    return {
      status: "success",
      message: "Nouveau mot de passe provisoire généré.",
      provisionalPassword,
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Réinitialisation impossible.",
    };
  }
}
