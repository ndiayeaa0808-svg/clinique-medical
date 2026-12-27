export const RECEPTION_ROUTES = [
  "/reception",
  "/reception/accueil",
  "/reception/guichet",
  "/reception/patients",
  "/reception/patients/nouveau",
  "/reception/file-attente",
  "/reception/file-attente/nouveau",
  "/reception/planning",
  "/reception/planning/nouveau",
  "/reception/factures",
  "/reception/caisse",
  "/reception/dossiers",
  "/reception/analyses",
  "/reception/hospitalisations",
  "/reception/tableau-de-bord",
] as const;

export const ADMIN_ROUTES = [
  "/admin",
  "/admin/audit",
  "/admin/catalogues",
  "/admin/depenses",
  "/admin/factures",
  "/admin/horaires",
  "/admin/medecins",
  "/admin/medecins/nouveau",
  "/admin/paiements",
  "/admin/parametres",
  "/admin/rendez-vous",
  "/admin/services",
  "/admin/services/nouveau",
  "/admin/specialites",
  "/admin/specialites/nouveau",
  "/admin/statistiques",
  "/admin/tarifs",
  "/admin/utilisateurs",
  "/admin/utilisateurs/nouveau",
] as const;

export const DOCTOR_ROUTES = [
  "/medecin",
  "/medecin/agenda",
  "/medecin/analyses",
  "/medecin/analyses/nouvelle",
  "/medecin/consultations",
  "/medecin/dossiers",
  "/medecin/historique",
  "/medecin/ordonnances",
  "/medecin/ordonnances/nouvelle",
  "/medecin/patients",
  "/medecin/rendez-vous",
] as const;

/**
 * Écrans statiques à préchauffer dans le cache hors ligne selon l'espace courant.
 * L'administrateur a accès aux trois espaces : depuis `/admin`, on précharge
 * également la réception et l'espace médecin.
 */
export function offlineWarmRoutesForPath(pathname: string): readonly string[] {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return [...ADMIN_ROUTES, ...RECEPTION_ROUTES, ...DOCTOR_ROUTES];
  }
  if (pathname === "/reception" || pathname.startsWith("/reception/")) {
    return RECEPTION_ROUTES;
  }
  if (pathname === "/medecin" || pathname.startsWith("/medecin/")) {
    return DOCTOR_ROUTES;
  }
  return [];
}
