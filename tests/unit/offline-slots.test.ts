import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildManualSlotIso, cacheSlots, readCachedSlots } from "@/lib/offline/slots";

describe("cache hors ligne des créneaux", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("conserve les créneaux par prestation, médecin et date", () => {
    cacheSlots("service-1", undefined, "2026-03-10", [
      "2026-03-10T09:00:00+00:00",
      "2026-03-10T09:30:00+00:00",
    ]);

    expect(readCachedSlots("service-1", null, "2026-03-10")).toEqual([
      "2026-03-10T09:00:00+00:00",
      "2026-03-10T09:30:00+00:00",
    ]);
    expect(readCachedSlots("service-1", "doctor-1", "2026-03-10")).toBeNull();
    expect(readCachedSlots("service-1", undefined, "2026-03-11")).toBeNull();
  });

  it("distingue les créneaux d'un médecin désigné", () => {
    cacheSlots("service-1", "doctor-1", "2026-03-10", ["2026-03-10T10:00:00+00:00"]);

    expect(readCachedSlots("service-1", "doctor-1", "2026-03-10")).toEqual([
      "2026-03-10T10:00:00+00:00",
    ]);
    expect(readCachedSlots("service-1", undefined, "2026-03-10")).toBeNull();
  });

  it("construit un horodatage ISO pour une heure saisie manuellement", () => {
    expect(buildManualSlotIso("2026-03-10", "09:30")).toBe("2026-03-10T09:30:00.000Z");
    expect(buildManualSlotIso("2026-03-10", "25:00")).toBeNull();
    expect(buildManualSlotIso("10/03/2026", "09:30")).toBeNull();
  });
});
