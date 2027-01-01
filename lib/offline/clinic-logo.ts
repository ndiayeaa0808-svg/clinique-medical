const LOGO_CACHE_KEY = "clinique-medicale:clinic-logo:v1";
const MAX_LOGO_BYTES = 400 * 1024;

type StoredLogo = {
  url: string;
  dataUrl: string;
};

function normalizeUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  return trimmed ? trimmed : null;
}

function readStoredLogo(): StoredLogo | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(LOGO_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as StoredLogo).url === "string" &&
      typeof (parsed as StoredLogo).dataUrl === "string"
    ) {
      return parsed as StoredLogo;
    }
  } catch {
    // Cache illisible : le logo sera simplement ignoré hors ligne.
  }
  return null;
}

/**
 * Retourne le logo de la clinique sous forme de data URL utilisable hors
 * connexion pour une URL donnée, ou null si aucun logo n'a été mis en cache.
 */
export function getOfflineClinicLogo(url: string | null | undefined): string | null {
  const normalized = normalizeUrl(url);
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith("data:")) {
    return normalized;
  }
  const stored = readStoredLogo();
  return stored && stored.url === normalized ? stored.dataUrl : null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Lecture du logo impossible"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Télécharge le logo de la clinique et le conserve en data URL dans le
 * stockage local afin qu'il reste imprimable sur les tickets et reçus hors
 * ligne. Échoue silencieusement si le logo est inaccessible (hors ligne,
 * CORS, quota dépassé…).
 */
export async function prefetchOfflineClinicLogo(url: string | null | undefined): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }
  const normalized = normalizeUrl(url);
  if (!normalized || normalized.startsWith("data:")) {
    return;
  }
  if (getOfflineClinicLogo(normalized)) {
    return;
  }
  try {
    const response = await fetch(normalized, {
      mode: "cors",
      credentials: "omit",
      cache: "force-cache",
    });
    if (!response.ok) {
      return;
    }
    const blob = await response.blob();
    if (!blob || blob.size === 0 || blob.size > MAX_LOGO_BYTES) {
      return;
    }
    const dataUrl = await blobToDataUrl(blob);
    if (!dataUrl.startsWith("data:")) {
      return;
    }
    const record: StoredLogo = { url: normalized, dataUrl };
    window.localStorage.setItem(LOGO_CACHE_KEY, JSON.stringify(record));
  } catch {
    // Logo non mis en cache : les documents restent utilisables sans logo.
  }
}
