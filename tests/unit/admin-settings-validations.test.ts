import { describe, expect, it } from "vitest";

import { clinicHourSchema, clinicSettingsSchema } from "@/lib/validations/admin-settings";

const validSettings = {
  clinicId: "",
  name: "Clinique Exemple",
  legalName: "",
  address: "12 rue des Jardins",
  city: "Dakar",
  country: "SN",
  phone: "",
  email: "contact@exemple.sn",
  timezone: "Africa/Dakar",
  currency: "xof",
  logoUrl: "",
  primaryColor: "#0f766e",
};

describe("clinicSettingsSchema", () => {
  it("accepte des paramètres valides et normalise la devise", () => {
    const result = clinicSettingsSchema.safeParse(validSettings);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe("XOF");
    }
  });

  it("rejette une devise qui n'a pas 3 lettres", () => {
    expect(clinicSettingsSchema.safeParse({ ...validSettings, currency: "FCFA" }).success).toBe(
      false,
    );
  });

  it("rejette un email invalide", () => {
    expect(clinicSettingsSchema.safeParse({ ...validSettings, email: "nope" }).success).toBe(false);
  });

  it("rejette une couleur non hexadécimale", () => {
    expect(clinicSettingsSchema.safeParse({ ...validSettings, primaryColor: "teal" }).success).toBe(
      false,
    );
  });

  it("rejette une URL de logo non HTTP", () => {
    expect(
      clinicSettingsSchema.safeParse({
        ...validSettings,
        logoUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });
});

describe("clinicHourSchema", () => {
  it("accepte une journée ouverte cohérente", () => {
    const result = clinicHourSchema.safeParse({
      dayOfWeek: "1",
      openTime: "08:00",
      closeTime: "17:00",
      isClosed: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.dayOfWeek).toBe(1);
      expect(result.data.isClosed).toBe(false);
    }
  });

  it("accepte une journée fermée même avec des heures inversées", () => {
    expect(
      clinicHourSchema.safeParse({
        dayOfWeek: "0",
        openTime: "17:00",
        closeTime: "08:00",
        isClosed: "true",
      }).success,
    ).toBe(true);
  });

  it("rejette une fermeture antérieure à l'ouverture", () => {
    expect(
      clinicHourSchema.safeParse({
        dayOfWeek: "2",
        openTime: "17:00",
        closeTime: "08:00",
        isClosed: "false",
      }).success,
    ).toBe(false);
  });

  it("rejette un jour ou une heure invalide", () => {
    expect(
      clinicHourSchema.safeParse({
        dayOfWeek: "7",
        openTime: "08:00",
        closeTime: "17:00",
        isClosed: "false",
      }).success,
    ).toBe(false);
    expect(
      clinicHourSchema.safeParse({
        dayOfWeek: "1",
        openTime: "8:00",
        closeTime: "17:00",
        isClosed: "false",
      }).success,
    ).toBe(false);
  });
});
