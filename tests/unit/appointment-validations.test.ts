import { describe, expect, it } from "vitest";

import {
  bookAppointmentSchema,
  cancelAppointmentSchema,
} from "@/lib/validations/appointment";
import {
  addDaysToIsoDate,
  formatSlotTime,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

const SERVICE_ID = "aaaaaaaa-0000-0000-0000-000000000001";
const DOCTOR_ID = "bbbbbbbb-0000-0000-0000-000000000001";

describe("appointment validations", () => {
  it("accepte une réservation valide", () => {
    const result = bookAppointmentSchema.safeParse({
      serviceId: SERVICE_ID,
      doctorId: DOCTOR_ID,
      startsAt: "2026-12-01T10:00:00.000Z",
      reason: "Consultation de suivi",
    });

    expect(result.success).toBe(true);
  });

  it("rejette un identifiant de prestation invalide", () => {
    const result = bookAppointmentSchema.safeParse({
      serviceId: "pas-un-uuid",
      doctorId: DOCTOR_ID,
      startsAt: "2026-12-01T10:00:00.000Z",
      reason: "",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path[0]).toBe("serviceId");
    }
  });

  it("rejette un créneau non parsable", () => {
    const result = bookAppointmentSchema.safeParse({
      serviceId: SERVICE_ID,
      doctorId: DOCTOR_ID,
      startsAt: "demain matin",
      reason: "",
    });

    expect(result.success).toBe(false);
  });

  it("rejette un identifiant d'annulation invalide", () => {
    const result = cancelAppointmentSchema.safeParse({
      appointmentId: "123",
      reason: "",
    });

    expect(result.success).toBe(false);
  });
});

describe("date helpers", () => {
  it("ajoute des jours en gérant le changement d'année", () => {
    expect(addDaysToIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("valide le format de date ISO", () => {
    expect(isValidIsoDate("2026-11-30")).toBe(true);
    expect(isValidIsoDate("30/11/2026")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
  });

  it("produit la date du jour au format ISO", () => {
    expect(todayInDakar()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("formate un horaire dans le fuseau de Dakar", () => {
    expect(formatSlotTime("2026-12-01T10:00:00.000Z")).toBe("10:00");
  });
});
