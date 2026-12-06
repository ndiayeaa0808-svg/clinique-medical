import { describe, expect, it } from "vitest";

import {
  adminBlockedSlotSchema,
  adminCreateDoctorSchema,
  adminLeaveDecisionSchema,
  adminLeaveStatusFilterSchema,
  adminScheduleSchema,
  adminUpdateDoctorSchema,
} from "@/lib/validations/admin-doctors";

const uuid = "123e4567-e89b-12d3-a456-426614174000";
const otherUuid = "223e4567-e89b-12d3-a456-426614174000";

const validSchedule = {
  doctorId: uuid,
  dayOfWeek: "1",
  startTime: "08:00",
  endTime: "17:00",
  breakStart: "",
  breakEnd: "",
  slotMinutes: "30",
  effectiveFrom: "2026-12-01",
};

describe("adminCreateDoctorSchema", () => {
  it("accepte une fiche sans spécialité", () => {
    const result = adminCreateDoctorSchema.safeParse({
      profileId: uuid,
      specialtyId: "",
      duration: "30",
      bio: "",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.duration).toBe(30);
    }
  });

  it("accepte une spécialité valide", () => {
    const result = adminCreateDoctorSchema.safeParse({
      profileId: uuid,
      specialtyId: otherUuid,
      duration: 45,
      bio: "Cardiologue",
    });
    expect(result.success).toBe(true);
  });

  it("rejette une durée hors bornes", () => {
    expect(
      adminCreateDoctorSchema.safeParse({
        profileId: uuid,
        specialtyId: "",
        duration: "2",
        bio: "",
      }).success,
    ).toBe(false);
    expect(
      adminCreateDoctorSchema.safeParse({
        profileId: uuid,
        specialtyId: "",
        duration: "300",
        bio: "",
      }).success,
    ).toBe(false);
  });

  it("rejette une spécialité invalide", () => {
    expect(
      adminCreateDoctorSchema.safeParse({
        profileId: uuid,
        specialtyId: "abc",
        duration: "30",
        bio: "",
      }).success,
    ).toBe(false);
  });
});

describe("adminUpdateDoctorSchema", () => {
  it("convertit le statut en booléen", () => {
    const result = adminUpdateDoctorSchema.safeParse({
      doctorId: uuid,
      specialtyId: "",
      duration: "30",
      bio: "",
      isActive: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isActive).toBe(false);
    }
  });

  it("rejette un statut arbitraire", () => {
    expect(
      adminUpdateDoctorSchema.safeParse({
        doctorId: uuid,
        specialtyId: "",
        duration: "30",
        bio: "",
        isActive: "maybe",
      }).success,
    ).toBe(false);
  });
});

describe("adminLeaveDecisionSchema", () => {
  it("accepte une décision sans note", () => {
    const result = adminLeaveDecisionSchema.safeParse({
      leaveId: uuid,
      status: "approved",
      note: "",
    });
    expect(result.success).toBe(true);
  });

  it("rejette un statut inconnu", () => {
    expect(
      adminLeaveDecisionSchema.safeParse({
        leaveId: uuid,
        status: "cancelled",
        note: "",
      }).success,
    ).toBe(false);
  });

  it("filtre un statut de congé optionnel", () => {
    expect(adminLeaveStatusFilterSchema.safeParse(undefined).success).toBe(true);
    expect(adminLeaveStatusFilterSchema.safeParse("pending").success).toBe(true);
    expect(adminLeaveStatusFilterSchema.safeParse("open").success).toBe(false);
  });
});

describe("adminScheduleSchema", () => {
  it("accepte une plage sans pause", () => {
    const result = adminScheduleSchema.safeParse(validSchedule);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.dayOfWeek).toBe(1);
      expect(result.data.slotMinutes).toBe(30);
    }
  });

  it("accepte une plage avec pause complète", () => {
    const result = adminScheduleSchema.safeParse({
      ...validSchedule,
      breakStart: "12:00",
      breakEnd: "13:00",
    });
    expect(result.success).toBe(true);
  });

  it("rejette une fin antérieure au début", () => {
    const result = adminScheduleSchema.safeParse({
      ...validSchedule,
      startTime: "17:00",
      endTime: "08:00",
    });
    expect(result.success).toBe(false);
  });

  it("rejette une pause incomplète", () => {
    const result = adminScheduleSchema.safeParse({
      ...validSchedule,
      breakStart: "12:00",
    });
    expect(result.success).toBe(false);
  });

  it("rejette un jour hors bornes et une heure mal formée", () => {
    expect(adminScheduleSchema.safeParse({ ...validSchedule, dayOfWeek: "7" }).success).toBe(false);
    expect(adminScheduleSchema.safeParse({ ...validSchedule, startTime: "8:00" }).success).toBe(
      false,
    );
  });
});

describe("adminBlockedSlotSchema", () => {
  it("accepte une période valide", () => {
    const result = adminBlockedSlotSchema.safeParse({
      doctorId: uuid,
      startAt: "2026-12-01T08:00",
      endAt: "2026-12-01T12:00",
      reason: "Réunion",
    });
    expect(result.success).toBe(true);
  });

  it("rejette une fin antérieure au début", () => {
    expect(
      adminBlockedSlotSchema.safeParse({
        doctorId: uuid,
        startAt: "2026-12-01T12:00",
        endAt: "2026-12-01T08:00",
        reason: "",
      }).success,
    ).toBe(false);
  });

  it("rejette une date invalide", () => {
    expect(
      adminBlockedSlotSchema.safeParse({
        doctorId: uuid,
        startAt: "nope",
        endAt: "2026-12-01T08:00",
        reason: "",
      }).success,
    ).toBe(false);
  });
});
