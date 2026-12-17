"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function subscribeToConnectionChange(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineState(): boolean {
  return navigator.onLine;
}

export function OfflineIndicator() {
  const online = useSyncExternalStore(subscribeToConnectionChange, getOnlineState, () => true);

  if (online) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      <span>
        Vous êtes hors ligne. Vérifiez votre connexion Internet : vos données seront
        synchronisées dès le retour du réseau.
      </span>
    </div>
  );
}
