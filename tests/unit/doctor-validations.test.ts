import { describe, expect, it } from "vitest";

import {
  amendConsultationSchema,
  blockedSlotSchema,
  leaveSchema,
  prescriptionSchema,
  saveConsultationSchema,
  scheduleSchema,
} from "@/lib/validations/doctor";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("saveConsultationSchema", () => {
  it("accepte un compte rendu minimal", () => {
    const result = saveConsultationSchema.safeParse({
      consultationId: uuid,
      expectedVersion: "3",
      chiefComplaint: "Fièvre",
      symptoms: "",
      observations: "",
      bloodPressure: "",
      temperature: "38.5",
      weight: "",
      height: "",
      pulse: "",
      diagnosisSummary: "",
      treatmentPlan: "",
      recommendations: "",
      followUpDate: "",
    });
    expect(result.success).toBe(true);
  });

  it("rejette un identifiant invalide", () => {
    const result = saveConsultationSchema.safeParse({ consultationId: "abc" });
    expect(result.success).toBe(false);
  });

  it("rejette une date de suivi mal formée", () => {
    const result = saveConsultationSchema.safeParse({
      consultationId: uuid,
      expectedVersion: 1,
      followUpDate: "2026/01/01",
    });
    expect(result.success).toBe(false);
  });

  it("exige la version attendue du brouillon", () => {
    for (const expectedVersion of [undefined, "", 0, -1, "abc", 1.5]) {
      expect(
        saveConsultationSchema.safeParse({
          consultationId: uuid,
          expectedVersion,
          chiefComplaint: "Fièvre",
        }).success,
      ).toBe(false);
    }
  });
});

describe("amendConsultationSchema", () => {
  it("exige un motif suffisamment explicite", () => {
    expect(
      amendConsultationSchema.safeParse({
        consultationId: uuid,
        expectedVersion: 2,
        reason: "ok",
      }).success,
    ).toBe(false);
    expect(
      amendConsultationSchema.safeParse({
        consultationId: uuid,
        expectedVersion: "2",
        reason: "Correction du dosage",
      }).success,
    ).toBe(true);
  });

  it("exige la version attendue pour amender", () => {
    expect(
      amendConsultationSchema.safeParse({
        consultationId: uuid,
        reason: "Correction du dosage",
      }).success,
    ).toBe(false);
  });
});

describe("scheduleSchema", () => {
  const base = {
    dayOfWeek: "1",
    startTime: "08:00",
    endTime: "17:00",
    breakStart: "12:00",
    breakEnd: "13:00",
    slotMinutes: "30",
    effectiveFrom: "2026-03-01",
  };

  it("accepte une plage cohérente", () => {
    expect(scheduleSchema.safeParse(base).success).toBe(true);
  });

  it("rejette une fin avant le début", () => {
    expect(scheduleSchema.safeParse({ ...base, endTime: "07:00" }).success).toBe(false);
  });

  it("rejette une pause incomplète", () => {
    expect(scheduleSchema.safeParse({ ...base, breakEnd: "" }).success).toBe(false);
  });
});

describe("leaveSchema", () => {
  it("rejette une fin antérieure au début", () => {
    const result = leaveSchema.safeParse({
      type: "leave",
      startDate: "2026-03-10",
      endDate: "2026-03-09",
    });
    expect(result.success).toBe(false);
  });

  it("accepte une période valide", () => {
    const result = leaveSchema.safeParse({
      type: "leave",
      startDate: "2026-03-10",
      endDate: "2026-03-12",
      reason: "Congé annuel",
    });
    expect(result.success).toBe(true);
  });
});

describe("blockedSlotSchema", () => {
  it("rejette une fin antérieure au début", () => {
    const result = blockedSlotSchema.safeParse({
      startAt: "2026-03-10T10:00",
      endAt: "2026-03-10T09:00",
    });
    expect(result.success).toBe(false);
  });
});

describe("prescriptionSchema", () => {
  it("exige au moins un médicament", () => {
    expect(prescriptionSchema.safeParse({ consultationId: uuid, items: [] }).success).toBe(false);
  });

  it("accepte une version de brouillon optionnelle mais la valide si fournie", () => {
    const base = {
      prescriptionId: uuid,
      consultationId: uuid,
      items: [
        {
          medicationName: "Paracétamol",
          dosage: "500 mg",
          frequency: "3 fois par jour",
          duration: "5 jours",
          instructions: "",
        },
      ],
    };
    expect(prescriptionSchema.safeParse({ ...base, expectedVersion: "" }).success).toBe(true);
    expect(prescriptionSchema.safeParse({ ...base, expectedVersion: "4" }).success).toBe(true);
    expect(prescriptionSchema.safeParse({ ...base, expectedVersion: 0 }).success).toBe(false);
  });

  it("accepte une ligne complète", () => {
    const result = prescriptionSchema.safeParse({
      consultationId: uuid,
      items: [
        {
          medicationName: "Paracétamol",
          dosage: "500 mg",
          frequency: "3 fois par jour",
          duration: "5 jours",
          instructions: "",
        },
      ],
    });
    expect(result.success).toBe(true);
  });
});
