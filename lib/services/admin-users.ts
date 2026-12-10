import "server-only";

import { randomInt } from "node:crypto";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  AccountStatus,
  DoctorRow,
  PatientRow,
  ProfileRow,
  ReceptionistRow,
  UserRoleDb,
  UserRoleRow,
} from "@/types/database";

export type AdminUserRole = Pick<UserRoleRow, "role" | "is_active">;

export type AdminUserListItem = ProfileRow & {
  roles: AdminUserRole[];
};

export type AdminUserStats = {
  total: number;
  active: number;
  inactive: number;
  byRole: Record<UserRoleDb, number>;
  byStatus: Record<AccountStatus, number>;
};

export type AdminUserPermissionOverride = {
  permissionKey: string;
  allowed: boolean;
};

export type AdminUserPermissionState = {
  roleDefaults: string[];
  overrides: AdminUserPermissionOverride[];
};

export type AdminUserDetail = {
  profile: ProfileRow;
  roles: UserRoleRow[];
  doctor: DoctorRow | null;
  receptionist: ReceptionistRow | null;
  patient: Pick<PatientRow, "id" | "patient_number" | "first_name" | "last_name"> | null;
  permissions: AdminUserPermissionState;
};

const ACCOUNT_STATUSES: readonly AccountStatus[] = ["active", "disabled", "blocked", "suspended"];

const ROLE_ORDER: readonly UserRoleDb[] = ["admin", "doctor", "receptionist", "patient"];

function roleRank(role: UserRoleDb): number {
  const index = ROLE_ORDER.indexOf(role);
  return index === -1 ? ROLE_ORDER.length : index;
}

function sortByRole<T extends { role: UserRoleDb }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => roleRank(a.role) - roleRank(b.role));
}

function sanitizeSearch(term: string): string {
  return term
    .trim()
    .slice(0, 60)
    .replace(/[%_,()]/g, " ");
}

export async function getAdminUsers(
  filter: {
    q?: string;
    role?: UserRoleDb;
    status?: "active" | "inactive";
    accountStatus?: AccountStatus;
  } = {},
): Promise<AdminUserListItem[]> {
  const supabase = await createClient();

  let allowedIds: string[] | null = null;
  if (filter.role) {
    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", filter.role)
      .eq("is_active", true);

    allowedIds = [...new Set((roleRows ?? []).map((row) => row.user_id))];
    if (allowedIds.length === 0) {
      return [];
    }
  }

  let request = supabase
    .from("profiles")
    .select("*")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  if (filter.status === "active") {
    request = request.eq("is_active", true);
  } else if (filter.status === "inactive") {
    request = request.eq("is_active", false);
  }

  if (filter.accountStatus) {
    request = request.eq("status", filter.accountStatus);
  }

  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    request = request.or(
      [
        `first_name.ilike.${pattern}`,
        `last_name.ilike.${pattern}`,
        `email.ilike.${pattern}`,
        `phone.ilike.${pattern}`,
      ].join(","),
    );
  }

  if (allowedIds) {
    request = request.in("id", allowedIds);
  }

  const { data: profiles } = await request;
  const rows = profiles ?? [];
  if (rows.length === 0) {
    return [];
  }

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("user_id, role, is_active")
    .in(
      "user_id",
      rows.map((row) => row.id),
    );

  const rolesByUser = new Map<string, AdminUserRole[]>();
  for (const roleRow of roleRows ?? []) {
    const list = rolesByUser.get(roleRow.user_id) ?? [];
    list.push({ role: roleRow.role, is_active: roleRow.is_active });
    rolesByUser.set(roleRow.user_id, list);
  }

  return rows.map((profile) => ({
    ...profile,
    roles: sortByRole(rolesByUser.get(profile.id) ?? []),
  }));
}

/**
 * Permissions accordées par défaut à chaque rôle actif. Sert à pré-cocher la
 * matrice lors de la création d'un compte et à déduire les dérogations.
 */
export async function getRolePermissionDefaults(
  roles: readonly UserRoleDb[],
): Promise<Record<string, string[]>> {
  const defaults: Record<string, string[]> = {};
  for (const role of roles) {
    defaults[role] = [];
  }

  if (roles.length === 0) {
    return defaults;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("role_permissions")
    .select("role, permission_key")
    .in("role", roles)
    .eq("allowed", true);

  for (const row of data ?? []) {
    (defaults[row.role] ??= []).push(row.permission_key);
  }

  return defaults;
}

export async function getAdminUserPermissionState(
  userId: string,
): Promise<AdminUserPermissionState> {
  const supabase = await createClient();

  const [{ data: roles }, { data: overrides }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId).eq("is_active", true),
    supabase.from("user_permissions").select("permission_key, allowed").eq("user_id", userId),
  ]);

  const activeRoles = [...new Set((roles ?? []).map((row) => row.role))];

  let roleDefaults: string[] = [];
  if (activeRoles.length > 0) {
    const { data: rolePermissions } = await supabase
      .from("role_permissions")
      .select("permission_key")
      .in("role", activeRoles)
      .eq("allowed", true);

    roleDefaults = [...new Set((rolePermissions ?? []).map((row) => row.permission_key))];
  }

  return {
    roleDefaults,
    overrides: (overrides ?? []).map((row) => ({
      permissionKey: row.permission_key,
      allowed: row.allowed,
    })),
  };
}

export async function getAdminUserDetail(id: string): Promise<AdminUserDetail | null> {
  const supabase = await createClient();

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();

  if (!profile) {
    return null;
  }

  const [
    { data: roles },
    { data: doctor },
    { data: receptionist },
    { data: patient },
    permissions,
  ] = await Promise.all([
    supabase.from("user_roles").select("*").eq("user_id", id),
    supabase.from("doctors").select("*").eq("profile_id", id).maybeSingle(),
    supabase.from("receptionists").select("*").eq("profile_id", id).maybeSingle(),
    supabase
      .from("patients")
      .select("id, patient_number, first_name, last_name")
      .eq("profile_id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    getAdminUserPermissionState(id),
  ]);

  return {
    profile,
    roles: sortByRole(roles ?? []),
    doctor: doctor ?? null,
    receptionist: receptionist ?? null,
    patient: patient ?? null,
    permissions,
  };
}

export async function getAdminUserStats(): Promise<AdminUserStats> {
  const supabase = await createClient();

  const [total, active, inactive, ...rest] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("is_active", false),
    ...ROLE_ORDER.map((role) =>
      supabase
        .from("user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role", role)
        .eq("is_active", true),
    ),
    ...ACCOUNT_STATUSES.map((status) =>
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null)
        .eq("status", status),
    ),
  ]);

  const byRole = {} as Record<UserRoleDb, number>;
  ROLE_ORDER.forEach((role, index) => {
    byRole[role] = rest[index]?.count ?? 0;
  });

  const byStatus = {} as Record<AccountStatus, number>;
  ACCOUNT_STATUSES.forEach((status, index) => {
    byStatus[status] = rest[ROLE_ORDER.length + index]?.count ?? 0;
  });

  return {
    total: total.count ?? 0,
    active: active.count ?? 0,
    inactive: inactive.count ?? 0,
    byRole,
    byStatus,
  };
}

function generateProvisionalPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let body = "";
  for (let index = 0; index < 8; index += 1) {
    body += alphabet[randomInt(alphabet.length)];
  }
  return `${body}!7`;
}

export async function createStaffAccount(input: {
  clinicId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
}): Promise<{ userId: string; provisionalPassword: string }> {
  const admin = createAdminClient();
  const provisionalPassword = generateProvisionalPassword();

  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: provisionalPassword,
    email_confirm: true,
    user_metadata: {
      first_name: input.firstName,
      last_name: input.lastName,
    },
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? "Création du compte impossible.");
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({
      clinic_id: input.clinicId,
      first_name: input.firstName,
      last_name: input.lastName,
      phone: input.phone,
      status: "active",
      is_active: true,
      must_change_password: true,
    })
    .eq("id", data.user.id);

  if (profileError) {
    throw new Error(profileError.message);
  }

  return { userId: data.user.id, provisionalPassword };
}

export async function resetProvisionalPassword(
  userId: string,
): Promise<{ provisionalPassword: string }> {
  const admin = createAdminClient();
  const provisionalPassword = generateProvisionalPassword();

  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: provisionalPassword,
  });

  if (error) {
    throw new Error(error.message);
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", userId);

  if (profileError) {
    throw new Error(profileError.message);
  }

  return { provisionalPassword };
}
