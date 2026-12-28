"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useOffline } from "next/offline";
import { RefreshCw, WifiOff } from "lucide-react";

import {
  getServerReachableServerSnapshot,
  getServerReachableSnapshot,
  probeServerConnectivity,
  setServerReachable,
  subscribeServerReachable,
} from "@/lib/offline/connectivity";
import {
  getOfflineUploadsServerSnapshot,
  getOfflineUploadsSnapshot,
  subscribeOfflineUploads,
} from "@/lib/offline/files";
import { getSyncJournal, getSyncJournalServerSnapshot, subscribeSyncJournal } from "@/lib/offline/journal";
import { getOfflinePendingCount, subscribeOfflinePending } from "@/lib/offline/pending";
import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";

const CONNECTIVITY_PROBE_INTERVAL_MS = 20000;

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

function pluralActions(count: number): string {
  return `${count} action${count > 1 ? "s" : ""}`;
}

export function OfflineIndicator() {
  const navigatorOnline = useSyncExternalStore(
    subscribeToConnectionChange,
    getOnlineState,
    () => true,
  );
  const serverReachable = useSyncExternalStore(
    subscribeServerReachable,
    getServerReachableSnapshot,
    getServerReachableServerSnapshot,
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
  const queuedUploads = useSyncExternalStore(
    subscribeOfflineUploads,
    getOfflineUploadsSnapshot,
    getOfflineUploadsServerSnapshot,
  );
  const journal = useSyncExternalStore(
    subscribeSyncJournal,
    getSyncJournal,
    getSyncJournalServerSnapshot,
  );

  const blockedEntries = queuedEntries.filter((entry) => entry.status === "blocked");
  const pendingCount = nextPendingCount + queuedEntries.length + queuedUploads.length;
  const waitingForNetwork =
    nextPendingCount === 0 &&
    (queuedEntries.some((entry) => entry.lastError) || queuedUploads.some((entry) => entry.lastError));
  const offline = !navigatorOnline || !serverReachable || nextOffline;
  const lastError = journal.lastError ?? queuedEntries.find((entry) => entry.lastError)?.lastError ?? queuedUploads.find((entry) => entry.lastError)?.lastError ?? null;

  useEffect(() => {
    function probe() {
      if (document.visibilityState === "hidden") {
        return;
      }
      void probeServerConnectivity();
    }

    function handleOffline() {
      setServerReachable(false);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        probe();
      }
    }

    if (navigator.onLine === false) {
      setServerReachable(false);
    } else {
      void probeServerConnectivity();
    }

    const interval = window.setInterval(probe, CONNECTIVITY_PROBE_INTERVAL_MS);
    window.addEventListener("online", probe);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", probe);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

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

  if (blockedEntries.length > 0) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-rose-700 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
      >
        <span>
          Conflit de version : {blockedEntries[0]?.label} en attente de votre décision. Ouvrez la
          fiche concernée pour comparer et choisir explicitement la version à conserver.
        </span>
      </div>
    );
  }

  if (pendingCount > 0) {
    const isWaiting = waitingForNetwork && !journal.syncing;
    return (
      <div
        role="status"
        aria-live="polite"
        className={`fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm ${
          isWaiting ? "bg-amber-600" : "bg-sky-600"
        }`}
      >
        {isWaiting ? (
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
              Connexion rétablie : synchronisation de {pluralActions(pendingCount)} enregistrée
              {pendingCount > 1 ? "s" : ""} hors connexion…
            </span>
          </>
        )}
      </div>
    );
  }

  if (lastError) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-rose-600 px-4 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
      >
        <span>Synchronisation partielle : {lastError}</span>
      </div>
    );
  }

  return null;
}
