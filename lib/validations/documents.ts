import { z } from "zod";

import type { DocumentCategory } from "@/types/database";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DOCUMENT_CATEGORIES = [
  "prescription",
  "lab_result",
  "report",
  "imaging",
  "admin",
] as const satisfies readonly DocumentCategory[];

export const documentUploadSchema = z.object({
  patientId: z.string().regex(uuidPattern, "Patient invalide"),
  category: z.enum(DOCUMENT_CATEGORIES, { message: "Catégorie invalide" }),
  isConfidential: z.boolean(),
});

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export function isAllowedDocumentMimeType(mimeType: string): boolean {
  return (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function documentFileError(file: { type: string; size: number }): string | null {
  if (!isAllowedDocumentMimeType(file.type)) {
    return "Format non autorisé. Utilisez un PDF, une image JPEG, PNG ou WebP.";
  }
  if (file.size <= 0) {
    return "Le fichier est vide.";
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return "Le fichier dépasse la taille maximale de 10 Mo.";
  }
  return null;
}

export function safeDocumentFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "document";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : "document";
}
