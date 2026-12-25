import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  ADMIN_ROUTES,
  DOCTOR_ROUTES,
  RECEPTION_ROUTES,
  offlineWarmRoutesForPath,
} from "@/lib/offline/routes";

const APP_DIR = path.resolve(import.meta.dirname, "../../app");

function collectPageRoutes(dir: string, segments: string[] = []): string[] {
  const routes: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const isGroup = entry.name.startsWith("(") && entry.name.endsWith(")");
      routes.push(
        ...collectPageRoutes(
          path.join(dir, entry.name),
          isGroup ? segments : [...segments, entry.name],
        ),
      );
    } else if (entry.name === "page.tsx" || entry.name === "page.ts") {
      routes.push(`/${segments.join("/")}`);
    }
  }

  return routes;
}

const PAGE_ROUTES = new Set(collectPageRoutes(APP_DIR));

describe("préchauffage hors ligne", () => {
  it("toutes les routes préchauffées correspondent à des pages existantes", () => {
    const missing = [...ADMIN_ROUTES, ...DOCTOR_ROUTES, ...RECEPTION_ROUTES].filter(
      (route) => !PAGE_ROUTES.has(route),
    );

    expect(missing).toEqual([]);
  });

  it("précharge l'administration, la réception et le médecin depuis /admin", () => {
    const routes = offlineWarmRoutesForPath("/admin/factures");
    expect(routes).toContain("/admin/utilisateurs");
    expect(routes).toContain("/reception/patients");
    expect(routes).toContain("/medecin/agenda");
  });

  it("précharge uniquement l'espace médecin depuis /medecin", () => {
    const routes = offlineWarmRoutesForPath("/medecin/patients");
    expect(routes).toEqual(DOCTOR_ROUTES);
  });

  it("précharge uniquement la réception depuis /reception", () => {
    const routes = offlineWarmRoutesForPath("/reception/file-attente");
    expect(routes).toEqual(RECEPTION_ROUTES);
  });

  it("ne précharge rien hors des espaces de travail", () => {
    expect(offlineWarmRoutesForPath("/notifications")).toEqual([]);
    expect(offlineWarmRoutesForPath("/connexion")).toEqual([]);
  });
});
