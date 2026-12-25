const SLOTS_KEY_PREFIX = "clinique-medicale:offline-slots:v1";

function storageKey(serviceId: string, doctorId: string | null | undefined, date: string): string {
  return `${SLOTS_KEY_PREFIX}:${serviceId}:${doctorId || "any"}:${date}`;
}

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function readCachedSlots(
  serviceId: string,
  doctorId: string | null | undefined,
  date: string,
): string[] | null {
  if (!canUseStorage()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(storageKey(serviceId, doctorId, date));
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return null;
    }
    const slots = parsed.filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
    return slots;
  } catch {
    return null;
  }
}

export function cacheSlots(
  serviceId: string,
  doctorId: string | null | undefined,
  date: string,
  slots: string[],
): void {
  if (!canUseStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(
      storageKey(serviceId, doctorId, date),
      JSON.stringify(slots.filter((value) => typeof value === "string" && value.length > 0)),
    );
  } catch {
    // Stockage indisponible : les créneaux restent utilisables en ligne.
  }
}

/**
 * Construit un horodatage ISO pour un créneau saisi manuellement hors ligne.
 * La clinique est dans le fuseau Africa/Dakar (UTC+0, sans heure d'été).
 */
export function buildManualSlotIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    return null;
  }
  const candidate = new Date(`${date}T${time}:00+00:00`);
  return Number.isNaN(candidate.getTime()) ? null : candidate.toISOString();
}
