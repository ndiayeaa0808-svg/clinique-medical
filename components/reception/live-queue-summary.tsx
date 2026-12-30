"use client";

import { usePendingOfflineStats } from "@/components/reception/use-pending-offline-stats";
import { addDaysToIsoDate, todayInDakar } from "@/lib/utils/format";

function todayRange() {
  const startDate = todayInDakar();
  return { startDate, endDate: addDaysToIsoDate(startDate, 1) };
}

function plural(count: number, singular: string, pluralLabel = `${singular}s`) {
  return `${count} ${count > 1 ? pluralLabel : singular}`;
}

export function LiveQueueCount({
  base,
  startDate,
  endDate,
}: {
  base: number;
  startDate?: string;
  endDate?: string;
}) {
  const range =
    startDate && endDate ? { startDate, endDate } : todayRange();
  const stats = usePendingOfflineStats(range);
  return <>{base + stats.tickets}</>;
}

export function LiveQueueCardDescription({
  base,
  mode,
  startDate,
  endDate,
}: {
  base: number;
  mode: "dashboard" | "home";
  startDate?: string;
  endDate?: string;
}) {
  const range =
    startDate && endDate ? { startDate, endDate } : todayRange();
  const stats = usePendingOfflineStats(range);
  const total = base + stats.tickets;
  if (mode === "dashboard") {
    return <>{plural(total, "patient")} en attente ou en consultation.</>;
  }
  return <>{plural(total, "patient")} dans le circuit.</>;
}

export function LiveActivityWaitingValue({
  base,
  startDate,
  endDate,
}: {
  base: number;
  startDate: string;
  endDate: string;
}) {
  const stats = usePendingOfflineStats({ startDate, endDate });
  return <>{base + stats.tickets}</>;
}

export function LiveActivityWaitingDetail({
  base,
  startDate,
  endDate,
}: {
  base: number;
  startDate: string;
  endDate: string;
}) {
  const stats = usePendingOfflineStats({ startDate, endDate });
  const total = base + stats.tickets;
  return (
    <>
      {total} ticket{total > 1 ? "s" : ""} sur la période
    </>
  );
}
