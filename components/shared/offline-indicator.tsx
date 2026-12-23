"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useOffline } from "next/offline";
import { RefreshCw, WifiOff } from "lucide-react";

import { getOfflinePendingCount, subscribeOfflinePending } from "@/lib/offline/pending";
import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";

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
  const navigatorOnline = useSyncExternalStore(
    subscribeToConnectionChange,
    getOnlineState,
    () => true,
  );
  const nextOffline = useOffline();
  const nextPendingCount = useSyncExternalStore(
    subscribeOfflinePending,
    getOfflinePendingCount,
    () => 0,
  );
  const queuedEntries = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const pendingCount = nextPendingCount + queuedEntries.length;
  const waitingForNetwork =
    nextPendingCount === 0 && queuedEntries.some((entry) => entry.lastError);
  const offline = !navigatorOnline || nextOffline;

  useEffect(() => {
    const root = document.documentElement;
    if (offline) {
      root.dataset.offline = "1";
      return () => {
        delete root.dataset.offline;
      };
    }
    delete root.dataset.offline;
  }, [offline]);

  if (offline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
      >
        <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        <span>
          Vous êtes hors ligne. Vous pouvez continuer à travailler
          {pendingCount > 0
            ? ` (${pendingCount} action${pendingCount > 1 ? "s" : ""} enregistrée${
                pendingCount > 1 ? "s" : ""
              } localement)`
            : ""}
          . La synchronisation se fera automatiquement au retour du réseau.
        </span>
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm ${
          waitingForNetwork ? "bg-amber-600" : "bg-sky-600"
        }`}
      >
        {waitingForNetwork ? (
          <>
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {pendingCount} action{pendingCount > 1 ? "s" : ""} enregistrée
              {pendingCount > 1 ? "s" : ""} sur l&apos;appareil en attente de synchronisation.
              Nouvel essai automatique dès que le serveur sera joignable.
            </span>
          </>
        ) : (
          <>
            <RefreshCw className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>
              Connexion rétablie : synchronisation de {pendingCount} action
              {pendingCount > 1 ? "s" : ""} enregistrée{pendingCount > 1 ? "s" : ""} hors
              connexion…
            </span>
          </>
        )}
      </div>
    );
  }

  return null;
}
