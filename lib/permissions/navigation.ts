import type { PermissionKey } from "@/lib/permissions/catalog";
import type { UserRole } from "@/lib/permissions/roles";

/**
 * Identifiant d'icône sérialisable : les composants React ne peuvent pas
 * traverser la frontière Server → Client Component. `SidebarNav` (client)
 * résout cet identifiant vers le composant lucide correspondant.
 */
export type NavIcon =
  | "dashboard"
  | "calendar"
  | "calendar-plus"
  | "calendar-off"
  | "file"
  | "receipt"
  | "history"
  | "user"
  | "users"
  | "clock"
  | "chart"
  | "stethoscope"
  | "clipboard"
  | "heart"
  | "tags"
  | "banknote"
  | "message"
  | "scroll"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Permission requise pour afficher l'entrée. Absente = toujours visible. */
  permission?: PermissionKey;
  /** Groupe d'affichage (Administration, Réception, Médecin…). */
  section?: string;
};

/**
 * Navigation de base par rôle. Seuls les écrans réellement disponibles sont
 * référencés : aucun lien mort n'est exposé.
 */
export const NAV_BY_ROLE: Record<UserRole, readonly NavItem[]> = {
  patient: [],
  doctor: [
    { href: "/medecin", label: "Tableau de bord", icon: "dashboard", permission: "dashboard.view" },
    { href: "/medecin/agenda", label: "Agenda", icon: "calendar", permission: "appointments.view" },
    {
      href: "/medecin/analyses",
      label: "Analyses",
      icon: "clipboard",
      permission: "lab_requests.view",
    },
    {
      href: "/medecin/patients",
      label: "Mes patients",
      icon: "users",
      permission: "patients.view",
    },
  ],
  receptionist: [
    {
      href: "/reception",
      label: "Guichet",
      icon: "dashboard",
      permission: "dashboard.view",
    },
    {
      href: "/reception/accueil",
      label: "Accueil · Arrivées",
      icon: "users",
      permission: "queue.view",
    },
    {
      href: "/reception/file-attente",
      label: "File d'attente",
      icon: "clock",
      permission: "queue.view",
    },
    {
      href: "/reception/guichet",
      label: "Guichet express",
      icon: "user",
      permission: "patients.view",
    },
    {
      href: "/reception/planning",
      label: "Rendez-vous",
      icon: "calendar",
      permission: "appointments.view",
    },
    {
      href: "/reception/patients",
      label: "Patients",
      icon: "users",
      permission: "patients.view",
    },
    {
      href: "/reception/analyses",
      label: "Analyses",
      icon: "clipboard",
      permission: "lab_requests.view",
    },
    {
      href: "/reception/factures",
      label: "Factures & paiements",
      icon: "receipt",
      permission: "invoices.view",
    },
    {
      href: "/reception/caisse",
      label: "Caisse",
      icon: "banknote",
      permission: "payments.view",
    },
  ],
  admin: [
    { href: "/admin", label: "Tableau de bord", icon: "dashboard", permission: "dashboard.view" },
    {
      href: "/admin/statistiques",
      label: "Statistiques",
      icon: "chart",
      permission: "statistics.view",
    },
    {
      href: "/admin/rendez-vous",
      label: "Rendez-vous",
      icon: "calendar",
      permission: "appointments.view",
    },
    { href: "/admin/utilisateurs", label: "Utilisateurs", icon: "users", permission: "users.view" },
    { href: "/admin/medecins", label: "Médecins", icon: "stethoscope", permission: "users.view" },
    {
      href: "/admin/services",
      label: "Services & spécialités",
      icon: "clipboard",
      permission: "catalog.view",
    },
    { href: "/admin/tarifs", label: "Tarifs", icon: "tags", permission: "catalog.view" },
    {
      href: "/admin/factures",
      label: "Factures & paiements",
      icon: "receipt",
      permission: "invoices.view",
    },
    { href: "/admin/depenses", label: "Dépenses", icon: "banknote", permission: "expenses.view" },
    { href: "/admin/horaires", label: "Horaires", icon: "clock", permission: "settings.view" },
    {
      href: "/admin/audit",
      label: "Journal d'audit",
      icon: "scroll",
      permission: "users.audit.view",
    },
    {
      href: "/admin/parametres",
      label: "Paramètres",
      icon: "settings",
      permission: "settings.view",
    },
  ],
};

/** Filtre la navigation selon les permissions effectives de la session. */
export function filterNavByPermissions(
  items: readonly NavItem[],
  permissions: readonly string[],
): NavItem[] {
  return items.filter((item) => !item.permission || permissions.includes(item.permission));
}

/**
 * Navigation effective : chaque espace a son menu. L'administrateur chapeaute
 * Administration, Réception et Médecin. Une même route n'est jamais répétée ;
 * si deux espaces partagent un libellé pour des pages différentes, le libellé
 * est qualifié par son espace pour lever toute ambiguïté.
 */
const ROLE_SECTION: Record<Exclude<UserRole, "patient">, string> = {
  admin: "Administration",
  receptionist: "Réception",
  doctor: "Médecin",
};

const ADMIN_SECTIONS: { section: string; role: Exclude<UserRole, "patient"> }[] = [
  { section: "Administration", role: "admin" },
  { section: "Réception", role: "receptionist" },
  { section: "Médecin", role: "doctor" },
];

export function navForRole(role: UserRole, permissions: readonly string[]): NavItem[] {
  if (role === "patient") {
    return filterNavByPermissions(NAV_BY_ROLE[role], permissions);
  }

  if (role !== "admin") {
    const section = ROLE_SECTION[role];
    return filterNavByPermissions(NAV_BY_ROLE[role], permissions).map((item) => ({
      ...item,
      section,
    }));
  }

  const seenHrefs = new Set<string>();
  const seenLabels = new Set<string>();
  const menu: NavItem[] = [];

  for (const { section, role: sectionRole } of ADMIN_SECTIONS) {
    for (const item of filterNavByPermissions(NAV_BY_ROLE[sectionRole], permissions)) {
      if (seenHrefs.has(item.href)) {
        continue;
      }
      seenHrefs.add(item.href);

      let label = item.label;
      if (seenLabels.has(label.trim().toLowerCase())) {
        label = `${item.label} (${section.toLowerCase()})`;
      }
      seenLabels.add(label.trim().toLowerCase());

      menu.push({ ...item, label, section });
    }
  }

  return menu;
}
