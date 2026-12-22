import { describe, expect, it } from "vitest";

import {
  catalogStatusFilterSchema,
  serviceCreateSchema,
  servicePricingSchema,
  serviceUpdateSchema,
  specialtyCreateSchema,
  specialtyUpdateSchema,
} from "@/lib/validations/admin-catalog";
import { slugify } from "@/lib/utils/slug";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

const validService = {
  name: "Consultation cardiologique",
  slug: "",
  description: "",
  specialtyId: "",
  priceXof: "25000",
  imageUrl: "",
  sortOrder: "1",
  isActive: "true",
};

describe("slugify", () => {
  it("convertit un nom accentué en identifiant URL", () => {
    expect(slugify("Cardiologie générale")).toBe("cardiologie-generale");
    expect(slugify("Échographie")).toBe("echographie");
    expect(slugify("L'échographie du cœur")).toBe("l-echographie-du-coeur");
  });

  it("nettoie les séparateurs et les espaces", () => {
    expect(slugify("  --Soins   intensifs--  ")).toBe("soins-intensifs");
  });

  it("retourne une chaîne vide si aucun caractère exploitable", () => {
    expect(slugify("")).toBe("");
    expect(slugify("!!!")).toBe("");
  });
});

describe("specialtyCreateSchema", () => {
  it("accepte une spécialité valide", () => {
    const result = specialtyCreateSchema.safeParse({
      name: "Cardiologie",
      slug: "cardiologie",
      description: "",
      icon: "heart-pulse",
      sortOrder: "2",
      isActive: "true",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sortOrder).toBe(2);
      expect(result.data.isActive).toBe(true);
    }
  });

  it("rejette un identifiant URL invalide", () => {
    expect(
      specialtyCreateSchema.safeParse({
        name: "Cardiologie",
        slug: "Cardiologie Générale",
        description: "",
        icon: "",
        sortOrder: "0",
        isActive: "true",
      }).success,
    ).toBe(false);
  });

  it("rejette un ordre négatif", () => {
    expect(
      specialtyCreateSchema.safeParse({
        name: "Cardiologie",
        slug: "",
        description: "",
        icon: "",
        sortOrder: "-1",
        isActive: "true",
      }).success,
    ).toBe(false);
  });
});

describe("specialtyUpdateSchema", () => {
  it("exige un identifiant valide", () => {
    expect(
      specialtyUpdateSchema.safeParse({
        specialtyId: uuid,
        name: "Cardiologie",
        slug: "",
        description: "",
        icon: "",
        sortOrder: "0",
        isActive: "false",
      }).success,
    ).toBe(true);
    expect(
      specialtyUpdateSchema.safeParse({
        specialtyId: "abc",
        name: "Cardiologie",
        slug: "",
        description: "",
        icon: "",
        sortOrder: "0",
        isActive: "false",
      }).success,
    ).toBe(false);
  });
});

describe("serviceCreateSchema", () => {
  it("accepte un service valide et convertit les nombres", () => {
    const result = serviceCreateSchema.safeParse(validService);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.priceXof).toBe(25000);
      expect(result.data.category).toBe("consultation");
    }
  });

  it("accepte une catégorie d'acte de séjour et rejette une catégorie inconnue", () => {
    const result = serviceCreateSchema.safeParse({ ...validService, category: "perfusion" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.category).toBe("perfusion");
    }
    expect(
      serviceCreateSchema.safeParse({ ...validService, category: "inconnue" }).success,
    ).toBe(false);
  });

  it("accepte une image HTTPS", () => {
    expect(
      serviceCreateSchema.safeParse({
        ...validService,
        imageUrl: "https://res.cloudinary.com/demo/image.jpg",
      }).success,
    ).toBe(true);
  });

  it("rejette une image non HTTP", () => {
    expect(
      serviceCreateSchema.safeParse({ ...validService, imageUrl: "javascript:alert(1)" }).success,
    ).toBe(false);
  });

  it("rejette un tarif négatif", () => {
    expect(serviceCreateSchema.safeParse({ ...validService, priceXof: "-1" }).success).toBe(false);
  });

  it("rejette une spécialité invalide", () => {
    expect(serviceCreateSchema.safeParse({ ...validService, specialtyId: "abc" }).success).toBe(
      false,
    );
  });
});

describe("serviceUpdateSchema et tarifs", () => {
  it("accepte une mise à jour complète", () => {
    expect(serviceUpdateSchema.safeParse({ ...validService, serviceId: uuid }).success).toBe(true);
  });

  it("accepte une mise à jour de tarif", () => {
    const result = servicePricingSchema.safeParse({
      serviceId: uuid,
      priceXof: "15000",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.priceXof).toBe(15000);
    }
  });

  it("filtre un statut optionnel", () => {
    expect(catalogStatusFilterSchema.safeParse(undefined).success).toBe(true);
    expect(catalogStatusFilterSchema.safeParse("active").success).toBe(true);
    expect(catalogStatusFilterSchema.safeParse("deleted").success).toBe(false);
  });
});
