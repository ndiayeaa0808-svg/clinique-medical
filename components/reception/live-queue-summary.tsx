"use client";

import { usePendingOfflineTickets } from "@/components/reception/use-pending-offline-tickets";

function usePendingCount() {
  return usePendingOfflineTickets().length;
}

function plural(count: number, singular: string, pluralLabel = `${singular}s`) {
  return `${count} ${count > 1 ? pluralLabel : singular}`;
}

export function LiveQueueCount({ base }: { base: number }) {
  const pending = usePendingCount();
  return <>{base + pending}</>;
}

export function LiveQueueCardDescription({
  base,
  mode,
}: {
  base: number;
  mode: "dashboard" | "home";
}) {
  const total = base + usePendingCount();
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
  const pending = usePendingOfflineTickets({ startDate, endDate }).length;
  return <>{base + pending}</>;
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
  const pending = usePendingOfflineTickets({ startDate, endDate }).length;
  const total = base + pending;
  return (
    <>
      {total} ticket{total > 1 ? "s" : ""} sur la période
    </>
  );
}
