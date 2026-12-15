"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { NAV_BY_ROLE } from "@/lib/permissions/navigation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EXTRA_LABELS: Record<string, string> = {
  "/admin/factures/nouveau": "Nouvelle facture",
  "/admin/contenu/pages/nouveau": "Nouvelle page",
  "/admin/contenu/articles/nouveau": "Nouvel article",
  "/admin/patients/nouveau": "Nouveau patient",
  "/reception/factures/nouvelle": "Nouvelle facture",
  "/reception/patients/nouveau": "Nouveau patient",
  "/profil": "Mon profil",
};

function buildLabels(): Record<string, string> {
  const labels: Record<string, string> = { ...EXTRA_LABELS };
  for (const items of Object.values(NAV_BY_ROLE)) {
    for (const item of items) {
      if (!labels[item.href]) {
        labels[item.href] = item.label;
      }
      for (const child of item.children ?? []) {
        if (!labels[child.href]) {
          labels[child.href] = child.label;
        }
      }
    }
  }
  return labels;
}

const LABELS = buildLabels();

function humanize(segment: string): string {
  if (UUID.test(segment) || /^\d+$/.test(segment)) {
    return "Détail";
  }
  const value = decodeURIComponent(segment).replace(/[-_]+/g, " ").trim();
  return value.charAt(0).toUpperCase() + value.slice(1);
}

type Crumb = { href: string; label: string };

function buildCrumbs(pathname: string): Crumb[] {
  const crumbs: Crumb[] = [{ href: "/", label: "Accueil" }];
  const segments = pathname.split("/").filter(Boolean);
  let path = "";

  for (const segment of segments) {
    path += `/${segment}`;
    crumbs.push({ href: path, label: LABELS[path] ?? humanize(segment) });
  }

  return crumbs;
}

export function BreadcrumbNav() {
  const pathname = usePathname() ?? "/";
  const crumbs = buildCrumbs(pathname);
  const lastIndex = crumbs.length - 1;

  return (
    <nav
      aria-label="Fil d'Ariane"
      className="text-muted-foreground hidden min-w-0 items-center gap-1 text-sm md:flex"
    >
      {crumbs.map((crumb, index) => {
        const isLast = index === lastIndex;
        return (
          <span key={crumb.href} className="flex min-w-0 items-center gap-1">
            {index > 0 ? <ChevronRight className="size-3.5 shrink-0 opacity-60" /> : null}
            {isLast ? (
              <span className="text-foreground truncate font-medium" aria-current="page">
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} className="hover:text-foreground shrink-0 transition-colors">
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
