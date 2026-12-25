export const OFFLINE_DATA_REFRESHED_EVENT = "clinique:data-refreshed";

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
