import { describe, expect, it } from "vitest";

import {
  DRAFT_CONFLICT_INFO,
  buildConflictSearchParams,
  extractVersionConflict,
  parseExpectedVersion,
  readConflictFromSearch,
} from "@/lib/medical/versioning";

describe("versionnement des brouillons médicaux", () => {
  it("parse une version entière positive uniquement", () => {
    expect(parseExpectedVersion(3)).toBe(3);
    expect(parseExpectedVersion(" 12 ")).toBe(12);
    expect(parseExpectedVersion(0)).toBeNull();
    expect(parseExpectedVersion(-1)).toBeNull();
    expect(parseExpectedVersion("1.5")).toBeNull();
    expect(parseExpectedVersion("abc")).toBeNull();
    expect(parseExpectedVersion(null)).toBeNull();
  });

  it("extrait un conflit structuré depuis une erreur RPC P0002", () => {
    const conflict = extractVersionConflict(
      {
        code: "P0002",
        message: "Conflit de version : la version enregistrée sur le serveur a changé.",
        details: JSON.stringify({
          code: "DRAFT_VERSION_CONFLICT",
          entity: "consultation",
          id: "c1",
          expectedVersion: 2,
          currentVersion: 3,
        }),
      },
      { entity: "consultation", id: "c1", expectedVersion: 2, operation: "save_consultation" },
    );

    expect(conflict).not.toBeNull();
    expect(conflict?.entity).toBe("consultation");
    expect(conflict?.expectedVersion).toBe(2);
    expect(conflict?.currentVersion).toBe(3);
    expect(conflict?.operation).toBe("save_consultation");
    expect(conflict?.message).toContain("Conflit de version");
  });

  it("déduit la version actuelle depuis le message si les détails manquent", () => {
    const conflict = extractVersionConflict(
      {
        message: "Conflit de version (version actuelle : 5).",
        details: null,
      },
      { entity: "prescription", id: "p1", expectedVersion: 4 },
    );

    expect(conflict?.currentVersion).toBe(5);
    expect(conflict?.entity).toBe("prescription");
  });

  it("n'interprète aucune autre erreur comme un conflit", () => {
    expect(
      extractVersionConflict(
        { code: "42501", message: "Accès refusé : autorisation insuffisante." },
        { entity: "consultation", id: "c1", expectedVersion: 1 },
      ),
    ).toBeNull();
    expect(
      extractVersionConflict(null, { entity: "consultation", id: "c1", expectedVersion: 1 }),
    ).toBeNull();
  });

  it("sérialise et relit un conflit dans les paramètres d'URL", () => {
    const params = buildConflictSearchParams({
      entity: "prescription",
      id: "p1",
      expectedVersion: 2,
      currentVersion: 4,
      message: "Conflit de version",
      operation: "save_prescription_draft",
    });

    expect(params.get("conflit")).toBe("1");
    expect(params.get("entite")).toBe("prescription");
    expect(params.get("versionServeur")).toBe("4");
    expect(params.get("action")).toBe("save_prescription_draft");

    const conflict = readConflictFromSearch(Object.fromEntries(params.entries()));
    expect(conflict).toEqual({
      entity: "prescription",
      id: "p1",
      expectedVersion: 2,
      currentVersion: 4,
      message: "Conflit de version",
      operation: "save_prescription_draft",
    });
  });

  it("ignore des paramètres de conflit incomplets", () => {
    expect(readConflictFromSearch({ conflit: "1", entite: "prescription" })).toBeNull();
    expect(
      readConflictFromSearch({
        conflit: "1",
        entite: "prescription",
        id: "p1",
        versionAttendue: "0",
        versionServeur: "3",
      }),
    ).toBeNull();
  });

  it("proscrit toute fusion automatique dans le message de conflit", () => {
    expect(DRAFT_CONFLICT_INFO).toContain("Aucune fusion automatique");
  });
});
