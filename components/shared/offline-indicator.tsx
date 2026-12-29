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

const BASE_PROBE_INTERVAL_MS = 15000;
const MAX_PROBE_INTERVAL_MS = 2 * 60 * 1000;
const VISIBILITY_PROBE_MIN_GAP_MS = 15000;
const BANNER_CLASS =
  "notice-auto-dismiss fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-3xl items-center justify-center gap-2 rounded-lg px-4 py-2 text-center text-xs font-medium text-white shadow-lg sm:text-sm";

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
  // La clé remonte l'élément (et donc son animation CSS) dès que l'état change.
  const noticeKey = offline
    ? `offline:${pendingCount}`
    : pendingCount > 0
      ? `${journal.syncing ? "syncing" : "pending"}:${pendingCount}`
      : lastError
        ? `error:${lastError}`
        : "idle";

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let delay = BASE_PROBE_INTERVAL_MS;
    let lastProbeAt = 0;

    function schedule() {
      window.clearTimeout(timer);
      if (cancelled) {
        return;
      }
      timer = window.setTimeout(() => {
        void runProbe();
      }, delay);
    }

    async function runProbe() {
      if (cancelled) {
        return;
      }
      if (document.visibilityState === "hidden") {
        // Onglet masqué : inutile d'interroger le serveur, on réessaiera à la
        // prochaine visite ou au prochain réveil planifié.
        schedule();
        return;
      }
      lastProbeAt = Date.now();
      if (navigator.onLine === false) {
        setServerReachable(false);
        delay = BASE_PROBE_INTERVAL_MS;
        schedule();
        return;
      }
      const reachable = await probeServerConnectivity();
      if (cancelled) {
        return;
      }
      // Intervalle progressif quand tout va bien (30 s → 2 min) et retour
      // rapide (15 s) dès que le serveur redevient injoignable.
      delay = reachable
        ? Math.min(MAX_PROBE_INTERVAL_MS, Math.round(delay * 1.5))
        : BASE_PROBE_INTERVAL_MS;
      schedule();
    }

    function triggerProbe() {
      delay = BASE_PROBE_INTERVAL_MS;
      lastProbeAt = 0;
      window.clearTimeout(timer);
      void runProbe();
    }

    function handleOffline() {
      setServerReachable(false);
      delay = BASE_PROBE_INTERVAL_MS;
      schedule();
    }

    function handleVisibility() {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastProbeAt >= VISIBILITY_PROBE_MIN_GAP_MS
      ) {
        triggerProbe();
      }
    }

    if (navigator.onLine === false) {
      setServerReachable(false);
      schedule();
    } else {
      triggerProbe();
    }

    window.addEventListener("online", triggerProbe);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", triggerProbe);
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
        key={noticeKey}
        role="status"
        aria-live="polite"
        className={`${BANNER_CLASS} bg-amber-600`}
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
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-3xl items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-center text-xs font-medium text-white shadow-lg sm:text-sm"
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
        key={noticeKey}
        role="status"
        aria-live="polite"
        className={`${BANNER_CLASS} ${isWaiting ? "bg-amber-600" : "bg-sky-600"}`}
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
        key={noticeKey}
        role="status"
        aria-live="polite"
        className={`${BANNER_CLASS} bg-rose-600`}
      >
        <span>Synchronisation partielle : {lastError}</span>
      </div>
    );
  }

  return null;
}
