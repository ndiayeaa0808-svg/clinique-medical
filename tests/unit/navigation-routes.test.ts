import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@/lib/permissions/catalog";
import { NAV_BY_ROLE, navForRole, type NavItem } from "@/lib/permissions/navigation";
import { USER_ROLES } from "@/lib/permissions/roles";

const APP_DIR = path.resolve(import.meta.dirname, "../../app");

/**
 * Tous les chemins d'URL réellement servis par l'App Router. Les groupes de
 * routes `(admin)`, `(doctor)`… n'apparaissent pas dans l'URL : ils sont donc
 * retirés, contrairement aux segments dynamiques `[id]` qui restent distincts
 * (aucune entrée de navigation ne pointe vers eux).
 */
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

const ALL_STATIC_NAV_ITEMS: NavItem[] = USER_ROLES.flatMap((role) => NAV_BY_ROLE[role]);

describe("navigation", () => {
  it("chaque entrée du menu correspond à une page existante", () => {
    const missing = ALL_STATIC_NAV_ITEMS.filter((item) => !PAGE_ROUTES.has(item.href)).map(
      (item) => `${item.href} (${item.label})`,
    );

    expect(missing, `Routes de navigation sans page : ${missing.join(", ")}`).toEqual([]);
  });

  it("le menu administrateur ne contient aucun doublon", () => {
    const items = navForRole("admin", Object.values(PERMISSIONS));
    const hrefs = items.map((item) => item.href);

    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("le menu administrateur est regroupé par espace", () => {
    const items = navForRole("admin", Object.values(PERMISSIONS));
    const sections = new Set(items.map((item) => item.section));

    expect(sections).toEqual(new Set(["Administration", "Réception", "Médecin"]));
    expect(items.some((item) => item.href === "/admin/statistiques")).toBe(true);
    expect(items.some((item) => item.href === "/admin/contenu")).toBe(true);
    expect(items.some((item) => item.href === "/admin/messages")).toBe(true);
  });
});
