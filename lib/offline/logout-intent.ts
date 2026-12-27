const LOGOUT_INTENT_KEY = "clinique-medicale:offline-logout-intent:v1";

/**
 * Marque une déconnexion volontaire avant l'envoi du formulaire de sortie.
 * Une simple expiration de session ne pose pas ce marqueur : la file locale
 * est donc conservée pour être rejouée après reconnexion du même utilisateur.
 */
export function markOfflineLogoutIntent(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(LOGOUT_INTENT_KEY, String(Date.now()));
  } catch {
    // Stockage indisponible : la purge de sécurité reste assurée par le
    // contrôle de changement de propriétaire ? la prochaine connexion.
  }
}

export function consumeOfflineLogoutIntent(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const present = window.localStorage.getItem(LOGOUT_INTENT_KEY) !== null;
    if (present) {
      window.localStorage.removeItem(LOGOUT_INTENT_KEY);
    }
    return present;
  } catch {
    return false;
  }
}
