export const OFFLINE_DATA_REFRESHED_EVENT = "clinique:data-refreshed";
export const OFFLINE_PENDING_CHANGED_EVENT = "clinique:offline-pending-changed";

/**
 * Signale que les données serveur ont changé (action synchronisée ou enregistrée)
 * afin que le cache des pages de réception soit rafraîchi pendant que le réseau
 * est disponible.
 */
export function notifyOfflineDataRefreshed() {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event(OFFLINE_DATA_REFRESHED_EVENT));
}

/**
 * Signale qu'une action ou un fichier vient d'être mis en file localement afin
 * que la synchronisation tente immédiatement un envoi si le réseau est présent.
 */
export function notifyOfflinePendingChanged() {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event(OFFLINE_PENDING_CHANGED_EVENT));
}
