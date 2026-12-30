"use client";

import { useMemo, useSyncExternalStore } from "react";

import {
  computePendingOfflineStats,
  type PendingOfflineRange,
  type PendingOfflineStats,
} from "@/lib/offline/pending-stats";
import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";

export function usePendingOfflineStats(range?: PendingOfflineRange): PendingOfflineStats {
  const queue = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const startDate = range?.startDate;
  const endDate = range?.endDate;
  return useMemo(() => {
    const effectiveRange =
      startDate && endDate ? { startDate, endDate } : undefined;
    return computePendingOfflineStats(queue, effectiveRange);
  }, [queue, startDate, endDate]);
}
