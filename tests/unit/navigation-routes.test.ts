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
    const labels = items.map((item) => item.label.trim().toLowerCase());

    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("l'admin voit les trois espaces, les autres un seul", () => {
    const admin = navForRole("admin", Object.values(PERMISSIONS));
    const reception = navForRole("receptionist", Object.values(PERMISSIONS));
    const doctor = navForRole("doctor", Object.values(PERMISSIONS));

    expect(new Set(admin.map((item) => item.section))).toEqual(
      new Set(["Administration", "Réception", "Médecin"]),
    );
    expect(new Set(reception.map((item) => item.section))).toEqual(new Set(["Réception"]));
    expect(new Set(doctor.map((item) => item.section))).toEqual(new Set(["Médecin"]));

    expect(admin.some((item) => item.href.startsWith("/reception"))).toBe(true);
    expect(admin.some((item) => item.href.startsWith("/medecin"))).toBe(true);
    expect(reception.some((item) => item.href.startsWith("/admin"))).toBe(false);
    expect(doctor.some((item) => item.href.startsWith("/admin"))).toBe(false);
  });

  it("l'admin retrouve toutes les entrées Réception et Médecin", () => {
    const adminHrefs = new Set(
      navForRole("admin", Object.values(PERMISSIONS)).map((item) => item.href),
    );

    for (const item of [...NAV_BY_ROLE.receptionist, ...NAV_BY_ROLE.doctor]) {
      expect(adminHrefs.has(item.href), `entrée manquante : ${item.href}`).toBe(true);
    }
  });

  it("les onglets retirés ne sont plus exposés", () => {
    const hrefs = Object.values(NAV_BY_ROLE)
      .flat()
      .map((item) => item.href);

    for (const removed of [
      "/admin/contenu",
      "/admin/messages",
      "/admin/conges",
      "/medecin/conges",
      "/medecin/disponibilites",
    ]) {
      expect(hrefs).not.toContain(removed);
    }

    const admin = navForRole("admin", Object.values(PERMISSIONS));
    expect(admin.some((item) => item.href === "/admin/statistiques")).toBe(true);
  });
});
