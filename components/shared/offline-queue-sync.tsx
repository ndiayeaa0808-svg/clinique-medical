"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { isEffectivelyOffline, probeServerConnectivity } from "@/lib/offline/connectivity";
import {
  notifyOfflineDataRefreshed,
  OFFLINE_PENDING_CHANGED_EVENT,
} from "@/lib/offline/events";
import { flushOfflineUploads, getPendingOfflineUploadCount } from "@/lib/offline/files";
import { setSyncError, setSyncFinished, setSyncStarted } from "@/lib/offline/journal";
import {
  flushOfflineQueue,
  getPendingOfflineQueueCount,
  hydrateOfflineQueue,
} from "@/lib/offline/queue";

const SYNC_INTERVAL_MS = 15000;
const ONLINE_SETTLE_MS = 700;
const PENDING_SETTLE_MS = 300;

export function OfflineQueueSync() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let onlineTimer: number | undefined;
    let pendingTimer: number | undefined;
    let active = false;

    async function syncAll() {
      if (
        cancelled ||
        active ||
        document.visibilityState === "hidden" ||
        isEffectivelyOffline()
      ) {
        return;
      }
      active = true;
      try {
        await hydrateOfflineQueue();
        const pendingActions = getPendingOfflineQueueCount();
        const pendingUploads = getPendingOfflineUploadCount();
        if (pendingActions === 0 && pendingUploads === 0) {
          return;
        }

        setSyncStarted();
        let synced = 0;
        let rejected = 0;
        let failed = 0;
        const errors: string[] = [];

        if (pendingActions > 0) {
          const summary = await flushOfflineQueue();
          if (cancelled) {
            return;
          }
          synced += summary.synced;
          failed += summary.failed;
          errors.push(...summary.errors);
          const results = Object.values(summary.results);
          rejected += results.filter((result) => !result.ok && result.retryable === false).length;
        }

        if (pendingUploads > 0) {
          const uploadSummary = await flushOfflineUploads();
          if (cancelled) {
            return;
          }
          synced += uploadSummary.uploaded;
          failed += uploadSummary.failed;
          errors.push(...uploadSummary.errors);
          rejected += uploadSummary.failed;
        }

        setSyncFinished({
          synced,
          rejected,
          errors,
          pending: getPendingOfflineQueueCount() + getPendingOfflineUploadCount(),
        });

        if (synced > 0) {
          toast.success(
            `${synced} action${synced > 1 ? "s" : ""} synchronisée${synced > 1 ? "s" : ""}`,
            {
              description:
                "Les enregistrements effectués hors connexion sont maintenant dans la base.",
            },
          );
          router.refresh();
          notifyOfflineDataRefreshed();
        }

        if (failed > 0) {
          toast.error(
            `${failed} action${failed > 1 ? "s" : ""} refusée${failed > 1 ? "s" : ""}`,
            {
              description:
                errors[0] ?? "Un enregistrement hors connexion n'a pas pu être appliqué.",
            },
          );
          router.refresh();
          notifyOfflineDataRefreshed();
        }

        if (failed === 0 && synced === 0 && errors.length > 0) {
          setSyncError(errors[0] ?? null);
        }
      } finally {
        active = false;
      }
    }

    function handleOnline() {
      window.clearTimeout(onlineTimer);
      onlineTimer = window.setTimeout(() => {
        void probeServerConnectivity().then(() => syncAll());
      }, ONLINE_SETTLE_MS);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        void syncAll();
      }
    }

    function handlePendingChanged() {
      window.clearTimeout(pendingTimer);
      pendingTimer = window.setTimeout(() => {
        void syncAll();
      }, PENDING_SETTLE_MS);
    }

    void syncAll();
    window.addEventListener("online", handleOnline);
    window.addEventListener(OFFLINE_PENDING_CHANGED_EVENT, handlePendingChanged);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      // Aucun sondage tant qu'aucune action n'attend : la synchronisation est
      // déclenchée par les événements (mise en file, retour réseau, visibilité).
      if (getPendingOfflineQueueCount() + getPendingOfflineUploadCount() > 0) {
        void syncAll();
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(onlineTimer);
      window.clearTimeout(pendingTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(OFFLINE_PENDING_CHANGED_EVENT, handlePendingChanged);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [router]);

  return null;
}
