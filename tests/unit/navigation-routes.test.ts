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

type FlatNavLink = { href: string; label: string };

function flattenNav(items: readonly NavItem[]): FlatNavLink[] {
  return items.flatMap((item) => [
    { href: item.href, label: item.label },
    ...(item.children ?? []).map((child) => ({ href: child.href, label: child.label })),
  ]);
}

const ALL_STATIC_NAV_ITEMS: FlatNavLink[] = USER_ROLES.flatMap((role) =>
  flattenNav(NAV_BY_ROLE[role]),
);

describe("navigation", () => {
  it("chaque entrée du menu correspond à une page existante", () => {
    const missing = ALL_STATIC_NAV_ITEMS.filter((item) => !PAGE_ROUTES.has(item.href)).map(
      (item) => `${item.href} (${item.label})`,
    );

    expect(missing, `Routes de navigation sans page : ${missing.join(", ")}`).toEqual([]);
  });

  it("le menu administrateur ne contient aucun doublon", () => {
    const admin = navForRole("admin", Object.values(PERMISSIONS));
    const topHrefs = admin.map((item) => item.href);
    expect(new Set(topHrefs).size).toBe(topHrefs.length);

    const links = flattenNav(admin);
    const labels = links.map((item) => item.label.trim().toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);

    // Un sous-menu peut pointer vers la page de son parent, jamais ailleurs.
    const selfLinkedChildren = admin.filter((item) =>
      (item.children ?? []).some((child) => child.href === item.href),
    ).length;
    const hrefs = links.map((item) => item.href);
    expect(hrefs.length - new Set(hrefs).size).toBe(selfLinkedChildren);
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
      flattenNav(navForRole("admin", Object.values(PERMISSIONS))).map((item) => item.href),
    );

    for (const item of [
      ...flattenNav(NAV_BY_ROLE.receptionist),
      ...flattenNav(NAV_BY_ROLE.doctor),
    ]) {
      expect(adminHrefs.has(item.href), `entrée manquante : ${item.href}`).toBe(true);
    }
  });

  it("les onglets retirés ne sont plus exposés", () => {
    const hrefs = Object.values(NAV_BY_ROLE)
      .flat()
      .flatMap((item) => [item.href, ...(item.children ?? []).map((child) => child.href)]);

    for (const removed of [
      "/admin/contenu",
      "/admin/messages",
      "/admin/conges",
      "/admin/rendez-vous",
      "/medecin",
      "/medecin/conges",
      "/medecin/disponibilites",
    ]) {
      expect(hrefs).not.toContain(removed);
    }

    const admin = navForRole("admin", Object.values(PERMISSIONS));
    expect(admin.some((item) => item.href === "/admin/statistiques")).toBe(true);
    expect(admin.some((item) => item.href === "/admin")).toBe(false);
  });
});
