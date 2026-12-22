import { describe, expect, it } from "vitest";

import {
  accountStatusMutationSchema,
  adminAccountStatusFilterSchema,
  adminRoleFilterSchema,
  adminStatusFilterSchema,
  createUserSchema,
  userIdMutationSchema,
  userPermissionMutationSchema,
  userRoleMutationSchema,
  userStatusMutationSchema,
} from "@/lib/validations/admin-users";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("userRoleMutationSchema", () => {
  it("accepte l'attribution d'un rôle", () => {
    const result = userRoleMutationSchema.safeParse({
      userId: uuid,
      role: "doctor",
      isActive: "true",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isActive).toBe(true);
    }
  });

  it("convertit la désactivation en booléen", () => {
    const result = userRoleMutationSchema.safeParse({
      userId: uuid,
      role: "admin",
      isActive: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isActive).toBe(false);
    }
  });

  it("rejette un rôle inconnu", () => {
    const result = userRoleMutationSchema.safeParse({
      userId: uuid,
      role: "superadmin",
      isActive: "true",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un identifiant invalide", () => {
    const result = userRoleMutationSchema.safeParse({
      userId: "abc",
      role: "patient",
      isActive: "true",
    });
    expect(result.success).toBe(false);
  });

  it("rejette une valeur booléenne arbitraire", () => {
    const result = userRoleMutationSchema.safeParse({
      userId: uuid,
      role: "patient",
      isActive: "1",
    });
    expect(result.success).toBe(false);
  });
});

describe("userStatusMutationSchema", () => {
  it("accepte la désactivation d'un compte", () => {
    const result = userStatusMutationSchema.safeParse({
      userId: uuid,
      isActive: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isActive).toBe(false);
    }
  });
});

describe("admin filters", () => {
  it("accepte un rôle valide et ignore une valeur vide", () => {
    expect(adminRoleFilterSchema.safeParse("receptionist").success).toBe(true);
    expect(adminRoleFilterSchema.safeParse("").success).toBe(false);
    expect(adminRoleFilterSchema.safeParse(undefined).success).toBe(true);
  });

  it("accepte un statut valide", () => {
    expect(adminStatusFilterSchema.safeParse("active").success).toBe(true);
    expect(adminStatusFilterSchema.safeParse("inactive").success).toBe(true);
    expect(adminStatusFilterSchema.safeParse("deleted").success).toBe(false);
  });

  it("accepte les statuts de compte", () => {
    expect(adminAccountStatusFilterSchema.safeParse("blocked").success).toBe(true);
    expect(adminAccountStatusFilterSchema.safeParse("suspended").success).toBe(true);
    expect(adminAccountStatusFilterSchema.safeParse("unknown").success).toBe(false);
  });
});

describe("accountStatusMutationSchema", () => {
  it("normalise les champs optionnels vides en null", () => {
    const result = accountStatusMutationSchema.safeParse({
      userId: uuid,
      status: "active",
      blockedUntil: "",
      reason: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.blockedUntil).toBeNull();
      expect(result.data.reason).toBeNull();
    }
  });

  it("accepte un blocage temporaire motivé", () => {
    const result = accountStatusMutationSchema.safeParse({
      userId: uuid,
      status: "blocked",
      blockedUntil: "2026-12-31T10:00",
      reason: "Mesure disciplinaire",
    });
    expect(result.success).toBe(true);
  });

  it("rejette un statut inconnu", () => {
    const result = accountStatusMutationSchema.safeParse({
      userId: uuid,
      status: "deleted",
    });
    expect(result.success).toBe(false);
  });
});

describe("userPermissionMutationSchema", () => {
  it("accepte les trois états", () => {
    for (const state of ["allow", "deny", "inherit"] as const) {
      const result = userPermissionMutationSchema.safeParse({
        userId: uuid,
        permissionKey: "users.view",
        state,
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejette une permission vide", () => {
    const result = userPermissionMutationSchema.safeParse({
      userId: uuid,
      permissionKey: "",
      state: "allow",
    });
    expect(result.success).toBe(false);
  });
});

describe("createUserSchema", () => {
  it("accepte un compte du personnel et normalise l'email", () => {
    const result = createUserSchema.safeParse({
      firstName: "Awa",
      lastName: "Diop",
      email: "AWA.DIOP@EXEMPLE.COM",
      phone: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("awa.diop@exemple.com");
    }
  });

  it("ignore un rôle fourni : les accès sont toujours administrateur et médecin", () => {
    const result = createUserSchema.safeParse({
      firstName: "Awa",
      lastName: "Diop",
      email: "awa@exemple.com",
      role: "patient",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect("role" in result.data).toBe(false);
    }
  });

  it("refuse un email invalide", () => {
    const result = createUserSchema.safeParse({
      firstName: "Awa",
      lastName: "Diop",
      email: "invalide",
    });
    expect(result.success).toBe(false);
  });
});

describe("userIdMutationSchema", () => {
  it("accepte un uuid valide et refuse le reste", () => {
    expect(userIdMutationSchema.safeParse({ userId: uuid }).success).toBe(true);
    expect(userIdMutationSchema.safeParse({ userId: "abc" }).success).toBe(false);
  });
});
