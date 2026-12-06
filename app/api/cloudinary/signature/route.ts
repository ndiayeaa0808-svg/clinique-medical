import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { createCloudinarySignature, isCloudinaryConfigured } from "@/lib/cloudinary";

export const runtime = "nodejs";

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * Fournit une signature d'upload Cloudinary aux administrateurs.
 * L'upload du fichier se fait directement du navigateur vers Cloudinary,
 * ce qui évite de faire transiter les fichiers par la fonction Vercel.
 */
export async function POST() {
  const session = await getSessionContext();
  if (!session) {
    return jsonError("Votre session a expiré. Reconnectez-vous.", 401);
  }

  if (session.role !== "admin") {
    return jsonError("Vous n'êtes pas autorisé à envoyer des médias.", 403);
  }

  if (!isCloudinaryConfigured()) {
    return jsonError(
      "Cloudinary n'est pas configuré : renseignez CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET.",
      503,
    );
  }

  try {
    const signature = createCloudinarySignature();
    return NextResponse.json({ ok: true, ...signature });
  } catch {
    return jsonError("Impossible de préparer l'envoi du média.", 500);
  }
}
