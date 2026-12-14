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
    { href: "/medecin/disponibilites", label: "Disponibilités", icon: "clock" },
    { href: "/medecin/conges", label: "Congés", icon: "calendar-off" },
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
    { href: "/admin/conges", label: "Congés", icon: "calendar-off", permission: "users.view" },
    {
      href: "/admin/contenu",
      label: "Contenu",
      icon: "file",
      permission: "settings.view",
    },
    {
      href: "/admin/messages",
      label: "Messages",
      icon: "message",
      permission: "settings.view",
    },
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
 * Navigation effective : les entrées du rôle, complétées par les modules
 * d'administration auxquels une permission a été explicitement accordée.
 * C'est ce qui rend les autorisations accordées visibles dans le menu.
 */
const ROLE_SECTION: Record<Exclude<UserRole, "patient">, string> = {
  admin: "Administration",
  receptionist: "Réception",
  doctor: "Médecin",
};

function withSection(items: readonly NavItem[], section: string): NavItem[] {
  return items.map((item) => ({ ...item, section }));
}

export function navForRole(role: UserRole, permissions: readonly string[]): NavItem[] {
  if (role === "patient") {
    return filterNavByPermissions(NAV_BY_ROLE[role], permissions);
  }

  const base = withSection(
    filterNavByPermissions(NAV_BY_ROLE[role], permissions),
    ROLE_SECTION[role],
  );

  // L'administrateur chapeaute tous les espaces : le menu est regroupé en
  // sections Administration / Réception / Médecin (plus de doublons à plat).
  if (role === "admin") {
    const existing = new Set(base.map((item) => item.href));
    const additions: NavItem[] = [];

    const addGroup = (items: readonly NavItem[], section: string) => {
      for (const item of withSection(filterNavByPermissions(items, permissions), section)) {
        if (existing.has(item.href)) {
          continue;
        }
        existing.add(item.href);
        additions.push(item);
      }
    };

    addGroup(NAV_BY_ROLE.receptionist, "Réception");
    addGroup(NAV_BY_ROLE.doctor, "Médecin");

    return [...base, ...additions];
  }

  const existing = new Set(base.map((item) => item.href));
  const extras = withSection(
    filterNavByPermissions(NAV_BY_ROLE.admin, permissions).filter(
      (item) => item.href !== "/admin" && !existing.has(item.href),
    ),
    "Administration",
  );

  return [...base, ...extras];
}
