import { describe, expect, it } from "vitest";

import {
  checkInSchema,
  createPatientSchema,
  staffBookAppointmentSchema,
} from "@/lib/validations/reception";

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

describe("checkInSchema", () => {
  it("accepte un arrivant avec plusieurs prestations et prix libres", () => {
    const result = checkInSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "77 123 45 67",
      email: "",
      address: "",
      patientType: "permanent",
      items: [
        { serviceId: uuid, quantity: "1", unitPriceXof: "5000" },
        { serviceId: "223e4567-e89b-12d3-a456-426614174000", quantity: "2", unitPriceXof: "1500" },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(2);
    }
  });

  it("exige au moins une prestation valide", () => {
    const base = {
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "77 123 45 67",
      email: "",
      address: "",
    };
    expect(
      checkInSchema.safeParse({
        ...base,
        items: [{ serviceId: "consultation", quantity: "1", unitPriceXof: "0" }],
      }).success,
    ).toBe(false);
    expect(checkInSchema.safeParse({ ...base, items: [] }).success).toBe(false);
  });

  it("exige toujours un téléphone ou un email", () => {
    const result = checkInSchema.safeParse({
      firstName: "Aminata",
      lastName: "Diallo",
      dateOfBirth: "",
      sex: "F",
      phone: "",
      email: "",
      address: "",
      items: [{ serviceId: uuid, quantity: "1", unitPriceXof: "0" }],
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

  it("accepte un rendez-vous sans médecin désigné", () => {
    const result = staffBookAppointmentSchema.safeParse({
      patientId: uuid,
      serviceId: uuid,
      doctorId: "",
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
