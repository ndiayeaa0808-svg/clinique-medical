import { describe, expect, it } from "vitest";

import { blogPostCreateSchema, publicPageCreateSchema } from "@/lib/validations/admin-content";
import { contactStatusSchema } from "@/lib/validations/admin-messages";

const validPage = {
  title: "Mentions légales",
  slug: "mentions-legales",
  content: '{"blocks": []}',
  status: "draft",
  ogImage: "",
  seoTitle: "",
  seoDescription: "",
};

const validPost = {
  title: "Prévenir les maladies cardiovasculaires",
  slug: "prevenir-les-maladies-cardiovasculaires",
  excerpt: "Quelques habitudes simples au quotidien.",
  content: "Un contenu d'article suffisamment long pour être valide.",
  coverUrl: "",
  status: "draft",
  seoTitle: "",
  seoDescription: "",
};

describe("publicPageCreateSchema", () => {
  it("accepte une page valide", () => {
    expect(publicPageCreateSchema.safeParse(validPage).success).toBe(true);
  });

  it("accepte un slug vide (généré automatiquement)", () => {
    expect(publicPageCreateSchema.safeParse({ ...validPage, slug: "" }).success).toBe(true);
  });

  it("rejette un slug avec majuscules ou espaces", () => {
    expect(
      publicPageCreateSchema.safeParse({ ...validPage, slug: "Mentions Légales" }).success,
    ).toBe(false);
  });

  it("rejette un statut inconnu", () => {
    expect(publicPageCreateSchema.safeParse({ ...validPage, status: "online" }).success).toBe(
      false,
    );
  });

  it("rejette une image de partage non HTTP", () => {
    expect(
      publicPageCreateSchema.safeParse({ ...validPage, ogImage: "javascript:alert(1)" }).success,
    ).toBe(false);
  });
});

describe("blogPostCreateSchema", () => {
  it("accepte un article valide", () => {
    expect(blogPostCreateSchema.safeParse(validPost).success).toBe(true);
  });

  it("rejette un contenu trop court", () => {
    expect(blogPostCreateSchema.safeParse({ ...validPost, content: "Trop court" }).success).toBe(
      false,
    );
  });

  it("rejette une accroche trop longue", () => {
    expect(blogPostCreateSchema.safeParse({ ...validPost, excerpt: "a".repeat(301) }).success).toBe(
      false,
    );
  });

  it("rejette une URL de couverture non HTTP", () => {
    expect(
      blogPostCreateSchema.safeParse({ ...validPost, coverUrl: "ftp://image.png" }).success,
    ).toBe(false);
  });
});

describe("contactStatusSchema", () => {
  it("accepte un statut valide", () => {
    const result = contactStatusSchema.safeParse({
      messageId: "00000000-0000-4000-8000-000000000000",
      status: "replied",
    });
    expect(result.success).toBe(true);
  });

  it("rejette un identifiant non UUID", () => {
    expect(contactStatusSchema.safeParse({ messageId: "abc", status: "read" }).success).toBe(false);
  });

  it("rejette un statut inconnu", () => {
    expect(
      contactStatusSchema.safeParse({
        messageId: "00000000-0000-4000-8000-000000000000",
        status: "spam",
      }).success,
    ).toBe(false);
  });
});
