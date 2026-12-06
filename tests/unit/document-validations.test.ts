import { describe, expect, it } from "vitest";

import {
  MAX_DOCUMENT_SIZE_BYTES,
  documentFileError,
  documentUploadSchema,
  safeDocumentFileName,
} from "@/lib/validations/documents";

const PATIENT_ID = "aaaaaaaa-0000-0000-0000-000000000001";

describe("documentUploadSchema", () => {
  it("accepte un dépôt valide", () => {
    const result = documentUploadSchema.safeParse({
      patientId: PATIENT_ID,
      category: "lab_result",
      isConfidential: true,
    });
    expect(result.success).toBe(true);
  });

  it("rejette un patient ou une catégorie invalide", () => {
    expect(
      documentUploadSchema.safeParse({
        patientId: "123",
        category: "lab_result",
        isConfidential: true,
      }).success,
    ).toBe(false);

    expect(
      documentUploadSchema.safeParse({
        patientId: PATIENT_ID,
        category: "facture",
        isConfidential: true,
      }).success,
    ).toBe(false);
  });
});

describe("documentFileError", () => {
  it("accepte les formats autorisés", () => {
    expect(documentFileError({ type: "application/pdf", size: 2048 })).toBeNull();
    expect(documentFileError({ type: "image/png", size: 2048 })).toBeNull();
  });

  it("rejette un format non autorisé, un fichier vide ou trop volumineux", () => {
    expect(documentFileError({ type: "application/zip", size: 2048 })).toContain(
      "Format non autorisé",
    );
    expect(documentFileError({ type: "application/pdf", size: 0 })).toContain("vide");
    expect(
      documentFileError({ type: "application/pdf", size: MAX_DOCUMENT_SIZE_BYTES + 1 }),
    ).toContain("10 Mo");
  });
});

describe("safeDocumentFileName", () => {
  it("supprime les chemins et caractères dangereux", () => {
    const name = safeDocumentFileName("../../<script>analyse.pdf");
    expect(name).not.toContain("/");
    expect(name).not.toContain("<");
    expect(name.endsWith(".pdf")).toBe(true);
  });

  it("retombe sur un nom par défaut", () => {
    expect(safeDocumentFileName("   ")).toBe("document");
  });
});
