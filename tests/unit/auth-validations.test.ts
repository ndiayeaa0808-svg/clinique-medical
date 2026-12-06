import { describe, expect, it } from "vitest";

import { signInSchema, signUpSchema } from "@/lib/validations/auth";

describe("auth validations", () => {
  it("normalise l'email en minuscules et accepte une connexion valide", () => {
    const result = signInSchema.safeParse({
      email: "Utilisateur@Exemple.COM",
      password: "motdepasse",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("utilisateur@exemple.com");
    }
  });

  it("rejette une adresse email invalide", () => {
    const result = signInSchema.safeParse({ email: "invalide", password: "motdepasse" });
    expect(result.success).toBe(false);
  });

  it("rejette une inscription lorsque les mots de passe diffèrent", () => {
    const result = signUpSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diop",
      email: "aminata@example.com",
      phone: "",
      password: "motdepasse1",
      confirmPassword: "motdepasse2",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const keys = result.error.issues.map((issue) => issue.path[0]);
      expect(keys).toContain("confirmPassword");
    }
  });

  it("accepte une inscription complète valide", () => {
    const result = signUpSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diop",
      email: "aminata@example.com",
      phone: "+221770000000",
      password: "motdepasse1",
      confirmPassword: "motdepasse1",
    });

    expect(result.success).toBe(true);
  });
});
