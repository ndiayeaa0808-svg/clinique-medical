import { describe, expect, it } from "vitest";

import { createPatientSchema, staffBookAppointmentSchema } from "@/lib/validations/reception";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("createPatientSchema", () => {
  it("accepte un patient avec téléphone", () => {
    const result = createPatientSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "77 123 45 67",
      email: "",
      address: "",
    });
    expect(result.success).toBe(true);
  });

  it("exige au moins un téléphone ou un email", () => {
    const result = createPatientSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "",
      email: "",
      address: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un email mal formé", () => {
    const result = createPatientSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "",
      email: "aminata@",
      address: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un prénom vide", () => {
    const result = createPatientSchema.safeParse({
      firstName: " ",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "771234567",
      email: "",
      address: "",
    });
    expect(result.success).toBe(false);
  });
});

describe("staffBookAppointmentSchema", () => {
  it("accepte un rendez-vous valide", () => {
    const result = staffBookAppointmentSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      doctorId: uuid,
      startsAt: "2026-12-02T09:00:00.000Z",
      reason: "",
    });
    expect(result.success).toBe(true);
  });

  it("rejette un identifiant de patient invalide", () => {
    const result = staffBookAppointmentSchema.safeParse({
      patientId: "abc",
      serviceId: uuid,
      doctorId: uuid,
      startsAt: "2026-12-02T09:00:00.000Z",
      reason: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un créneau illisible", () => {
    const result = staffBookAppointmentSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      doctorId: uuid,
      startsAt: "demain",
      reason: "",
    });
    expect(result.success).toBe(false);
  });
});
