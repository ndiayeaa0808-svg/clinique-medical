const SCOPE_STORAGE_KEY = "clinique-medicale:offline-scope:v1";

export type OfflineSessionScope = {
  userId: string;
  clinicId: string | null;
  role: string;
  fullName: string;
  permissions: string[];
};

let currentScope: OfflineSessionScope | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function readStorage(): OfflineSessionScope | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SCOPE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<OfflineSessionScope>;
    if (typeof parsed.userId !== "string" || typeof parsed.role !== "string") {
      return null;
    }
    return {
      userId: parsed.userId,
      clinicId: typeof parsed.clinicId === "string" ? parsed.clinicId : null,
      role: parsed.role,
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : "",
      permissions: Array.isArray(parsed.permissions)
        ? parsed.permissions.filter((entry): entry is string => typeof entry === "string")
        : [],
    };
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

export function getOfflineScope(): OfflineSessionScope | null {
  if (!loaded) {
    currentScope = readStorage();
    loaded = true;
  }
  return currentScope;
}

export function getOfflineScopeKey(): string | null {
  const scope = getOfflineScope();
  if (!scope) {
    return null;
  }
  return `${scope.userId}:${scope.clinicId ?? "none"}`;
}

export function setOfflineScope(scope: OfflineSessionScope): void {
  const serialized = JSON.stringify(scope);
  const previous = getOfflineScope();
  currentScope = scope;
  loaded = true;
  if (typeof window !== "undefined") {
    try {
      if (window.localStorage.getItem(SCOPE_STORAGE_KEY) !== serialized) {
        window.localStorage.setItem(SCOPE_STORAGE_KEY, serialized);
      }
    } catch {
      // Stockage indisponible : le périmètre reste en mémoire.
    }
  }
  if (
    !previous ||
    previous.userId !== scope.userId ||
    previous.clinicId !== scope.clinicId ||
    previous.role !== scope.role
  ) {
    emit();
  }
}

export function clearOfflineScope(): void {
  currentScope = null;
  loaded = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SCOPE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  emit();
}

export function subscribeOfflineScope(listener: () => void): () => void {
  getOfflineScope();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
