import "server-only";

import { createHash } from "crypto";

import { getServerEnv } from "@/lib/env";

/** Dossier Cloudinary cible des médias publics (logo, services, blog). */
export const CLOUDINARY_FOLDER = "clinique/media";

export type CloudinarySignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
};

/**
 * Vérifie la présence des secrets Cloudinary sans lever d'exception.
 * Utilisé pour renvoyer une erreur explicite côté API.
 */
export function isCloudinaryConfigured(): boolean {
  const env = process.env;
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
}

/**
 * Génère une signature d'upload non signé côté navigateur.
 * Seuls `folder` et `timestamp` sont signés (tri alphabétique puis SHA-1
 * avec le secret API ajouté en fin de chaîne, sans séparateur).
 */
export function createCloudinarySignature(): CloudinarySignature {
  const env = getServerEnv();
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary n'est pas configuré.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = CLOUDINARY_FOLDER;
  const signature = createHash("sha1")
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest("hex");

  return { cloudName, apiKey, timestamp, signature, folder };
}
