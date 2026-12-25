"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { isEffectivelyOffline, probeServerConnectivity } from "@/lib/offline/connectivity";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";
import {
  flushOfflineQueue,
  getPendingOfflineQueueCount,
  loadOfflineQueue,
} from "@/lib/offline/queue";

const SYNC_INTERVAL_MS = 15000;
const ONLINE_SETTLE_MS = 700;

export function OfflineQueueSync() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let onlineTimer: number | undefined;

    async function syncQueue() {
      if (cancelled || isEffectivelyOffline()) {
        return;
      }
      loadOfflineQueue();
      if (getPendingOfflineQueueCount() === 0) {
        return;
      }

      const summary = await flushOfflineQueue();
      if (cancelled) {
        return;
      }

      if (summary.synced > 0) {
        toast.success(
          `${summary.synced} action${summary.synced > 1 ? "s" : ""} synchronisée${
            summary.synced > 1 ? "s" : ""
          }`,
          {
            description:
              "Les enregistrements effectués hors connexion sont maintenant dans la base.",
          },
        );
        router.refresh();
        notifyOfflineDataRefreshed();
      }

      if (summary.failed > 0) {
        const failed = Object.values(summary.results).find((result) => !result.ok);
        toast.error(
          `${summary.failed} action${summary.failed > 1 ? "s" : ""} refusée${
            summary.failed > 1 ? "s" : ""
          }`,
          {
            description:
              failed?.error ?? "Un enregistrement hors connexion n'a pas pu être appliqué.",
          },
        );
        router.refresh();
        notifyOfflineDataRefreshed();
      }
    }

    function handleOnline() {
      window.clearTimeout(onlineTimer);
      onlineTimer = window.setTimeout(() => {
        void probeServerConnectivity().then(() => syncQueue());
      }, ONLINE_SETTLE_MS);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        void syncQueue();
      }
    }

    void syncQueue();
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      void syncQueue();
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
