import type { DocumentCategory } from "@/types/database";

export const DOCUMENT_CATEGORY_LABEL: Record<DocumentCategory, string> = {
  prescription: "Ordonnance",
  lab_result: "Résultat d'analyse",
  report: "Compte rendu",
  imaging: "Imagerie",
  admin: "Document administratif",
};
