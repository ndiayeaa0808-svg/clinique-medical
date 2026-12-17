export const USER_ROLES = ["patient", "doctor", "receptionist", "admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Rôles autorisés à accéder au logiciel interne (l'espace patient est supprimé). */
export const STAFF_ROLES = ["doctor", "receptionist", "admin"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

/** Page d'accueil de chaque rôle après connexion. */
export const ROLE_HOME: Record<UserRole, string> = {
  patient: "/patient",
  doctor: "/medecin",
  receptionist: "/reception",
  admin: "/admin",
};

const ROLE_PRIORITY: readonly UserRole[] = ["admin", "doctor", "receptionist", "patient"];

/** Sélectionne le rôle de plus haut privilège parmi ceux accordés. */
export function pickPrimaryRole(roles: readonly (string | null | undefined)[]): UserRole | null {
  for (const candidate of ROLE_PRIORITY) {
    if (roles.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  patient: "Patient",
  doctor: "Médecin",
  receptionist: "Réception",
  admin: "Administrateur",
};

export const ROLE_DESCRIPTION: Record<UserRole, string> = {
  patient: "Accès à son dossier, à ses rendez-vous et à ses factures.",
  doctor: "Agenda commun, consultations, ordonnances et patients de la clinique.",
  receptionist: "Planning, file d'attente, dossiers patients et facturation.",
  admin: "Gestion complète de la clinique, des comptes et des paramètres.",
};

/** Préfixe d'URL protégé associé à chaque rôle. */
export const PROTECTED_PREFIXES: Record<UserRole, string> = {
  patient: "/patient",
  doctor: "/medecin",
  receptionist: "/reception",
  admin: "/admin",
};

/** Retourne le rôle requis pour un chemin protégé, ou null si public. */
export function roleForPath(pathname: string): UserRole | null {
  for (const role of USER_ROLES) {
    const prefix = PROTECTED_PREFIXES[role];
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return role;
    }
  }
  return null;
}

export const AUTH_ROUTES = [
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
] as const;

/** Page accessible même avec une session active (session de récupération). */
export const PASSWORD_RESET_ROUTE = "/reinitialiser-mot-de-passe";

export function isPasswordResetRoute(pathname: string): boolean {
  return pathname === PASSWORD_RESET_ROUTE;
}

export const ACCESS_DENIED_ROUTE = "/acces-refuse";

export function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}
