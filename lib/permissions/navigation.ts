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
  | "settings"
  | "search"
  | "user-plus"
  | "flask"
  | "pill"
  | "folder";

/** Clés de compteurs réels affichés en pastille dans le menu. */
export type NavBadgeKey =
  | "queueWaiting"
  | "pendingAdmissions"
  | "todayAppointments"
  | "unpaidInvoices"
  | "availableLabResults";

export type NavBadges = Partial<Record<NavBadgeKey, number>>;

export type NavChildItem = {
  href: string;
  label: string;
  /** Permission requise pour afficher l'entrée. Absente = toujours visible. */
  permission?: PermissionKey;
  badge?: NavBadgeKey;
};

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Permission requise pour afficher l'entrée. Absente = toujours visible. */
  permission?: PermissionKey;
  /** Groupe d'affichage (Administration, Réception, Médecin…). */
  section?: string;
  /** Compteur dynamique affiché en pastille. */
  badge?: NavBadgeKey;
  /** Sous-entrées dépliables. */
  children?: readonly NavChildItem[];
};

/**
 * Navigation de base par rôle. Seuls les écrans réellement disponibles sont
 * référencés : aucun lien mort n'est exposé.
 */
export const NAV_BY_ROLE: Record<UserRole, readonly NavItem[]> = {
  patient: [],
  doctor: [
    { href: "/medecin", label: "Tableau de bord", icon: "dashboard", permission: "dashboard.view" },
    {
      href: "/medecin/agenda",
      label: "Agenda commun",
      icon: "calendar",
      permission: "appointments.view",
      badge: "todayAppointments",
      children: [
        { href: "/medecin/agenda", label: "Agenda de la clinique" },
        {
          href: "/medecin/rendez-vous",
          label: "Mes rendez-vous",
          permission: "appointments.view",
        },
      ],
    },
    {
      href: "/medecin/patients",
      label: "Patients",
      icon: "users",
      permission: "patients.view",
      children: [
        { href: "/medecin/patients", label: "Patients de la clinique" },
        {
          href: "/medecin/dossiers",
          label: "Dossiers médicaux",
          permission: "medical_records.view",
        },
      ],
    },
    {
      href: "/medecin/consultations",
      label: "Consultations",
      icon: "stethoscope",
      permission: "consultations.view",
      children: [
        { href: "/medecin/consultations", label: "Consultations" },
        {
          href: "/medecin/historique",
          label: "Historique",
          permission: "consultations.view",
        },
      ],
    },
    {
      href: "/medecin/ordonnances",
      label: "Ordonnances",
      icon: "pill",
      permission: "prescriptions.view",
      children: [
        { href: "/medecin/ordonnances", label: "Toutes les ordonnances" },
        {
          href: "/medecin/ordonnances/nouvelle",
          label: "Nouvelle ordonnance",
          permission: "prescriptions.create",
        },
      ],
    },
    {
      href: "/medecin/analyses",
      label: "Analyses",
      icon: "flask",
      permission: "lab_requests.view",
      badge: "availableLabResults",
      children: [
        { href: "/medecin/analyses", label: "Suivi des analyses" },
        {
          href: "/medecin/analyses/nouvelle",
          label: "Nouvelle analyse",
          permission: "lab_requests.create",
        },
      ],
    },
  ],
  receptionist: [
    {
      href: "/reception/tableau-de-bord",
      label: "Tableau de bord",
      icon: "dashboard",
      permission: "dashboard.view",
    },
    {
      href: "/reception",
      label: "Accueil & guichet",
      icon: "user-plus",
      permission: "queue.view",
      badge: "pendingAdmissions",
      children: [
        { href: "/reception", label: "Guichet", permission: "queue.view" },
        { href: "/reception/accueil", label: "Arrivées", permission: "queue.view" },
        {
          href: "/reception/file-attente",
          label: "File d'attente",
          permission: "queue.view",
          badge: "queueWaiting",
        },
        {
          href: "/reception/file-attente/nouveau",
          label: "Nouveau ticket",
          permission: "queue.ticket.create",
        },
        {
          href: "/reception/guichet",
          label: "Guichet express",
          permission: "patients.view",
        },
      ],
    },
    {
      href: "/reception/planning",
      label: "Rendez-vous",
      icon: "calendar",
      permission: "appointments.view",
      badge: "todayAppointments",
    },
    {
      href: "/reception/patients",
      label: "Patients",
      icon: "users",
      permission: "patients.view",
    },
    {
      href: "/reception/dossiers",
      label: "Dossiers & analyses",
      icon: "folder",
      permission: "medical_records.view",
      children: [
        { href: "/reception/dossiers", label: "Dossiers et ordonnances" },
        {
          href: "/reception/analyses",
          label: "Analyses",
          permission: "lab_requests.view",
          badge: "availableLabResults",
        },
      ],
    },
    {
      href: "/reception/factures",
      label: "Factures & paiements",
      icon: "receipt",
      permission: "invoices.view",
      badge: "unpaidInvoices",
      children: [
        { href: "/reception/factures", label: "Factures et paiements" },
        {
          href: "/reception/caisse",
          label: "Caisse",
          permission: "payments.view",
        },
      ],
    },
  ],
  admin: [
    { href: "/admin", label: "Tableau de bord", icon: "dashboard", permission: "dashboard.view" },
    {
      href: "/admin/statistiques",
      label: "Statistiques et rapports",
      icon: "chart",
      permission: "statistics.view",
    },
    {
      href: "/admin/rendez-vous",
      label: "Rendez-vous",
      icon: "calendar",
      permission: "appointments.view",
      badge: "todayAppointments",
    },
    {
      href: "/admin/utilisateurs",
      label: "Utilisateurs et gestion des accès",
      icon: "users",
      permission: "users.view",
      children: [
        { href: "/admin/utilisateurs", label: "Liste des comptes" },
        {
          href: "/admin/utilisateurs/nouveau",
          label: "Nouvel utilisateur",
          permission: "users.create",
        },
      ],
    },
    {
      href: "/admin/medecins",
      label: "Médecins",
      icon: "stethoscope",
      permission: "users.view",
      children: [
        { href: "/admin/medecins", label: "Liste des médecins" },
        {
          href: "/admin/medecins/nouveau",
          label: "Nouveau médecin",
          permission: "users.update",
        },
      ],
    },
    {
      href: "/admin/services",
      label: "Services et spécialités",
      icon: "clipboard",
      permission: "catalog.view",
    },
    { href: "/admin/tarifs", label: "Tarifs", icon: "tags", permission: "catalog.view" },
    {
      href: "/admin/catalogues",
      label: "Catalogues médicaux",
      icon: "pill",
      permission: "catalog.view",
    },
    {
      href: "/admin/factures",
      label: "Factures et paiements",
      icon: "receipt",
      permission: "invoices.view",
      badge: "unpaidInvoices",
    },
    { href: "/admin/depenses", label: "Dépenses", icon: "banknote", permission: "expenses.view" },
    {
      href: "/admin/horaires",
      label: "Horaires et disponibilités",
      icon: "clock",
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

/** Filtre la navigation (et ses sous-entrées) selon les permissions effectives. */
export function filterNavByPermissions(
  items: readonly NavItem[],
  permissions: readonly string[],
): NavItem[] {
  const filtered: NavItem[] = [];

  for (const item of items) {
    if (item.permission && !permissions.includes(item.permission)) {
      continue;
    }

    const children = item.children?.filter(
      (child) => !child.permission || permissions.includes(child.permission),
    );

    filtered.push({
      ...item,
      children: children && children.length > 0 ? children : undefined,
    });
  }

  return filtered;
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

const DOCTOR_DASHBOARD_ONLY_HREFS = new Set(["/medecin", "/medecin/agenda", "/medecin/rendez-vous"]);

export type NavOptions = {
  /**
   * Indique si le médecin (ou l'administrateur) possède une fiche praticien
   * active. Quand elle vaut `false`, les écrans nécessitant cette fiche sont
   * masqués pour éviter des pages vides.
   */
  hasDoctorProfile?: boolean;
};

export function navForRole(
  role: UserRole,
  permissions: readonly string[],
  options: NavOptions = {},
): NavItem[] {
  if (role === "patient") {
    return filterNavByPermissions(NAV_BY_ROLE[role], permissions);
  }

  if (role !== "admin") {
    const section = ROLE_SECTION[role];
    let items = filterNavByPermissions(NAV_BY_ROLE[role], permissions);

    if (role === "doctor" && options.hasDoctorProfile === false) {
      items = items
        .filter((item) => DOCTOR_DASHBOARD_ONLY_HREFS.has(item.href))
        .map((item) => {
          if (!item.children) {
            return item;
          }
          const children = item.children.filter((child) =>
            DOCTOR_DASHBOARD_ONLY_HREFS.has(child.href),
          );
          return { ...item, children: children.length > 0 ? children : undefined };
        });
    }

    return items.map((item) => ({ ...item, section }));
  }

  const seenHrefs = new Set<string>();
  const seenLabels = new Set<string>();
  const menu: NavItem[] = [];

  const qualifyLabel = (raw: string, context: string): string => {
    let label = raw;
    if (seenLabels.has(label.trim().toLowerCase())) {
      label = `${raw} (${context})`;
      let suffix = 2;
      while (seenLabels.has(label.trim().toLowerCase())) {
        label = `${raw} (${context} ${suffix})`;
        suffix += 1;
      }
    }
    seenLabels.add(label.trim().toLowerCase());
    return label;
  };

  for (const { section, role: sectionRole } of ADMIN_SECTIONS) {
    if (sectionRole === "doctor" && options.hasDoctorProfile === false) {
      continue;
    }
    for (const item of filterNavByPermissions(NAV_BY_ROLE[sectionRole], permissions)) {
      if (seenHrefs.has(item.href)) {
        continue;
      }
      seenHrefs.add(item.href);

      const context = section.toLowerCase();
      const label = qualifyLabel(item.label, context);
      const children = item.children?.map((child) => ({
        ...child,
        label: qualifyLabel(child.label, context),
      }));

      menu.push({ ...item, label, children, section });
    }
  }

  return menu;
}
