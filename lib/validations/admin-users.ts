import { z } from "zod";

import type { ActionResult } from "@/lib/auth/types";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ADMIN_USER_ROLES = ["patient", "doctor", "receptionist", "admin"] as const;

const booleanField = z.enum(["true", "false"]).transform((value) => value === "true");

export const userRoleMutationSchema = z.object({
  userId: z.string().regex(uuidPattern, "Utilisateur invalide"),
  role: z.enum(ADMIN_USER_ROLES),
  isActive: booleanField,
});

export const userStatusMutationSchema = z.object({
  userId: z.string().regex(uuidPattern, "Utilisateur invalide"),
  isActive: booleanField,
});

export const ADMIN_STAFF_ROLES = ["doctor", "receptionist", "admin"] as const;

export const ACCOUNT_STATUSES = ["active", "disabled", "blocked", "suspended"] as const;

export const accountStatusMutationSchema = z
  .object({
    userId: z.string().regex(uuidPattern, "Utilisateur invalide"),
    status: z.enum(ACCOUNT_STATUSES),
    blockedUntil: z.string().trim().optional().or(z.literal("")),
    reason: z.string().trim().max(500, "Motif trop long").optional().or(z.literal("")),
  })
  .transform((value) => ({
    userId: value.userId,
    status: value.status,
    blockedUntil: value.blockedUntil ? value.blockedUntil : null,
    reason: value.reason ? value.reason : null,
  }));

export const PERMISSION_OVERRIDE_STATES = ["allow", "deny", "inherit"] as const;

export const userPermissionMutationSchema = z.object({
  userId: z.string().regex(uuidPattern, "Utilisateur invalide"),
  permissionKey: z.string().trim().min(1, "Permission requise").max(120),
  state: z.enum(PERMISSION_OVERRIDE_STATES),
});

export const createUserSchema = z.object({
  firstName: z.string().trim().min(2, "Le prénom est requis").max(80),
  lastName: z.string().trim().min(2, "Le nom est requis").max(80),
  email: z
    .string()
    .trim()
    .min(1, "L'adresse email est requise")
    .email("Adresse email invalide")
    .transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(30, "Numéro de téléphone trop long").optional().or(z.literal("")),
  role: z.enum(ADMIN_STAFF_ROLES),
});

export const userIdMutationSchema = z.object({
  userId: z.string().regex(uuidPattern, "Utilisateur invalide"),
});

export const adminRoleFilterSchema = z.enum(ADMIN_USER_ROLES).optional();
export const adminStatusFilterSchema = z.enum(["active", "inactive"]).optional();
export const adminAccountStatusFilterSchema = z.enum(ACCOUNT_STATUSES).optional();

export type UserRoleMutationInput = z.infer<typeof userRoleMutationSchema>;
export type UserStatusMutationInput = z.infer<typeof userStatusMutationSchema>;
export type AccountStatusMutationInput = z.infer<typeof accountStatusMutationSchema>;
export type UserPermissionMutationInput = z.infer<typeof userPermissionMutationSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;

export type CreateUserActionState = ActionResult & {
  provisionalPassword?: string;
  createdEmail?: string;
  createdUserId?: string;
};
