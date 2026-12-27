"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { isEffectivelyOffline, probeServerConnectivity } from "@/lib/offline/connectivity";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";
import { flushOfflineUploads, getPendingOfflineUploadCount } from "@/lib/offline/files";
import { setSyncError, setSyncFinished, setSyncStarted } from "@/lib/offline/journal";
import {
  flushOfflineQueue,
  getPendingOfflineQueueCount,
  hydrateOfflineQueue,
} from "@/lib/offline/queue";

const SYNC_INTERVAL_MS = 15000;
const ONLINE_SETTLE_MS = 700;

export function OfflineQueueSync() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let onlineTimer: number | undefined;

    async function syncAll() {
      if (cancelled || isEffectivelyOffline()) {
        return;
      }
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

    void syncAll();
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      void syncAll();
    }, SYNC_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(onlineTimer);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [router]);

  return null;
}
