export type MedicaDraftEntity = "consultation" | "prescription";

export type VersionConflict = {
  entity: MedicaDraftEntity;
  id: string;
  expectedVersion: number;
  currentVersion: number;
  message: string;
  operation?: string;
};

type RpcErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
} | null | undefined;

const CONFLICT_MARKER = "DRAFT_VERSION_CONFLICT";

/**
 * Détecte un conflit de version renvoyé par les RPC de brouillon médical.
 * Aucune autre erreur n'est interprétée comme un conflit.
 */
export function extractVersionConflict(
  error: RpcErrorLike,
  fallback: {
    entity: MedicaDraftEntity;
    id: string;
    expectedVersion: number;
    operation?: string;
  },
): VersionConflict | null {
  if (!error) {
    return null;
  }
  const details = typeof error.details === "string" ? error.details : "";
  const message = typeof error.message === "string" ? error.message : "";
  const isConflict =
    error.code === "P0002" || details.includes(CONFLICT_MARKER) || message.includes("Conflit de version");
  if (!isConflict) {
    return null;
  }

  let currentVersion: number | null = null;
  if (details) {
    try {
      const parsed = JSON.parse(details) as { currentVersion?: unknown };
      if (typeof parsed.currentVersion === "number" && parsed.currentVersion >= 1) {
        currentVersion = parsed.currentVersion;
      }
    } catch {
      currentVersion = null;
    }
  }
  if (currentVersion === null) {
    const match = /version actuelle\s*:\s*(\d+)/i.exec(message);
    if (match?.[1]) {
      currentVersion = Number.parseInt(match[1], 10);
    }
  }

  return {
    entity: fallback.entity,
    id: fallback.id,
    expectedVersion: fallback.expectedVersion,
    currentVersion:
      currentVersion && currentVersion !== fallback.expectedVersion
        ? currentVersion
        : Math.max(fallback.expectedVersion + 1, currentVersion ?? 1),
    message:
      message ||
      "Conflit de version : une version plus récente a été enregistrée sur le serveur.",
    operation: fallback.operation,
  };
}

export function parseExpectedVersion(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return parsed >= 1 ? parsed : null;
  }
  return null;
}

export function buildConflictSearchParams(conflict: VersionConflict): URLSearchParams {
  const params = new URLSearchParams();
  params.set("conflit", "1");
  params.set("entite", conflict.entity);
  params.set("id", conflict.id);
  params.set("versionAttendue", String(conflict.expectedVersion));
  params.set("versionServeur", String(conflict.currentVersion));
  params.set("erreur", conflict.message);
  if (conflict.operation) {
    params.set("action", conflict.operation);
  }
  return params;
}

export function readConflictFromSearch(
  query: Record<string, string | undefined>,
): VersionConflict | null {
  if (query.conflit !== "1") {
    return null;
  }
  const entity = query.entite === "prescription" ? "prescription" : "consultation";
  const expectedVersion = parseExpectedVersion(query.versionAttendue);
  const currentVersion = parseExpectedVersion(query.versionServeur);
  if (!query.id || !expectedVersion || !currentVersion) {
    return null;
  }
  return {
    entity,
    id: query.id,
    expectedVersion,
    currentVersion,
    message:
      query.erreur ||
      "Conflit de version : une version plus récente a été enregistrée sur le serveur.",
    operation: query.action,
  };
}

export const DRAFT_CONFLICT_INFO =
  "Une autre modification a été enregistrée sur le serveur depuis l'ouverture de cette page. " +
  "Comparez les deux versions puis choisissez explicitement de conserver votre saisie ou la version serveur. " +
  "Aucune fusion automatique n'est effectuée.";
