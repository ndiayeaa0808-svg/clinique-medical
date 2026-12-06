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
    { href: "/medecin/patients", label: "Mes patients", icon: "users", permission: "patients.view" },
    { href: "/archives", label: "Archives", icon: "history", permission: "archives.view" },
    { href: "/medecin/disponibilites", label: "Disponibilités", icon: "clock" },
    { href: "/medecin/conges", label: "Congés", icon: "calendar-off" },
  ],
  receptionist: [
    {
      href: "/reception",
      label: "Tableau de bord",
      icon: "dashboard",
      permission: "dashboard.view",
    },
    {
      href: "/reception/planning",
      label: "Planning",
      icon: "calendar",
      permission: "appointments.view",
    },
    {
      href: "/reception/file-attente",
      label: "File d'attente",
      icon: "clock",
      permission: "queue.view",
    },
    { href: "/reception/patients", label: "Patients", icon: "users", permission: "patients.view" },
    { href: "/reception/factures", label: "Factures", icon: "receipt", permission: "invoices.view" },
    { href: "/reception/caisse", label: "Caisse", icon: "banknote", permission: "payments.view" },
    { href: "/archives", label: "Archives", icon: "history", permission: "archives.view" },
  ],
  admin: [
    { href: "/admin", label: "Tableau de bord", icon: "dashboard", permission: "dashboard.view" },
    {
      href: "/reception/file-attente",
      label: "Réception · Accueil",
      icon: "clock",
      permission: "queue.view",
    },
    {
      href: "/reception/caisse",
      label: "Réception · Caisse",
      icon: "banknote",
      permission: "payments.view",
    },
    {
      href: "/reception/patients",
      label: "Réception · Patients",
      icon: "users",
      permission: "patients.view",
    },
    {
      href: "/admin/rendez-vous",
      label: "Rendez-vous",
      icon: "calendar",
      permission: "appointments.view",
    },
    {
      href: "/admin/statistiques",
      label: "Statistiques",
      icon: "chart",
      permission: "statistics.view",
    },
    { href: "/admin/utilisateurs", label: "Utilisateurs", icon: "users", permission: "users.view" },
    { href: "/admin/medecins", label: "Médecins", icon: "stethoscope", permission: "users.view" },
    { href: "/admin/services", label: "Services", icon: "clipboard", permission: "catalog.view" },
    {
      href: "/admin/specialites",
      label: "Spécialités",
      icon: "heart",
      permission: "catalog.view",
    },
    { href: "/admin/tarifs", label: "Tarifs", icon: "tags", permission: "catalog.view" },
    { href: "/admin/factures", label: "Factures", icon: "receipt", permission: "invoices.view" },
    { href: "/admin/paiements", label: "Paiements", icon: "banknote", permission: "payments.view" },
    { href: "/admin/depenses", label: "Dépenses", icon: "banknote", permission: "expenses.view" },
    { href: "/archives", label: "Archives", icon: "history", permission: "archives.view" },
    { href: "/admin/contenu", label: "Contenu", icon: "file", permission: "settings.view" },
    { href: "/admin/messages", label: "Messages", icon: "message", permission: "settings.view" },
    { href: "/admin/horaires", label: "Horaires", icon: "clock", permission: "settings.view" },
    { href: "/admin/conges", label: "Congés", icon: "calendar-off", permission: "users.view" },
    { href: "/admin/audit", label: "Journal d'audit", icon: "scroll", permission: "users.audit.view" },
    { href: "/admin/parametres", label: "Paramètres", icon: "settings", permission: "settings.view" },
  ],
};

/** Filtre la navigation selon les permissions effectives de la session. */
export function filterNavByPermissions(
  items: readonly NavItem[],
  permissions: readonly string[],
): NavItem[] {
  return items.filter((item) => !item.permission || permissions.includes(item.permission));
}
