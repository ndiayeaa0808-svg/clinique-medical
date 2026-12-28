export type DraftEntity = "consultation" | "prescription";

export type StoredDraftSnapshot = {
  operation: string;
  savedAt: number;
  entries: [string, string][];
};

const SNAPSHOT_PREFIX = "clinique-medicale:draft-snapshot:";

function storageKey(entity: DraftEntity, id: string): string {
  return `${SNAPSHOT_PREFIX}${entity}:${id}`;
}

export function saveDraftSnapshot(
  entity: DraftEntity,
  id: string,
  operation: string,
  entries: [string, string][],
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const payload: StoredDraftSnapshot = { operation, savedAt: Date.now(), entries };
    window.sessionStorage.setItem(storageKey(entity, id), JSON.stringify(payload));
  } catch {
    // sessionStorage indisponible : la résolution de conflit sera limitée.
  }
}

export function readDraftSnapshot(entity: DraftEntity, id: string): StoredDraftSnapshot | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey(entity, id));
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const candidate = parsed as Partial<StoredDraftSnapshot>;
    if (
      typeof candidate.operation !== "string" ||
      !Array.isArray(candidate.entries) ||
      !candidate.entries.every(
        (entry) =>
          Array.isArray(entry) &&
          entry.length === 2 &&
          typeof entry[0] === "string" &&
          typeof entry[1] === "string",
      )
    ) {
      return null;
    }
    return {
      operation: candidate.operation,
      savedAt: typeof candidate.savedAt === "number" ? candidate.savedAt : Date.now(),
      entries: candidate.entries as [string, string][],
    };
  } catch {
    return null;
  }
}

export function clearDraftSnapshot(entity: DraftEntity, id: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(storageKey(entity, id));
  } catch {
    // ignore
  }
}

export function entriesToRecord(entries: [string, string][]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const [key, value] of entries) {
    record[key] = value;
  }
  return record;
}
