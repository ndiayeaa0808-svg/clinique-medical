"use client";

import { usePendingOfflineStats } from "@/components/reception/use-pending-offline-stats";
import type {
  PendingOfflineRange,
  PendingOfflineStats,
} from "@/lib/offline/pending-stats";
import { formatXof } from "@/lib/utils/format";

export type PendingOfflineMetric =
  | "newPatients"
  | "appointments"
  | "completedAppointments"
  | "consultations"
  | "tickets"
  | "paymentsCount"
  | "revenue"
  | "expenses"
  | "net"
  | "openInvoices"
  | "outstanding";

export function pendingOfflineMetricDelta(
  stats: PendingOfflineStats,
  metric: PendingOfflineMetric,
): number {
  if (metric === "net") {
    return stats.revenue - stats.expenses;
  }
  return stats[metric];
}

export function LivePendingCountLabel({
  base,
  metric,
  range,
  singular,
  plural: pluralLabel,
}: {
  base: number;
  metric: PendingOfflineMetric;
  range?: PendingOfflineRange;
  singular: string;
  plural?: string;
}) {
  const stats = usePendingOfflineStats(range);
  const value = base + pendingOfflineMetricDelta(stats, metric);
  return (
    <>
      {value} {value > 1 ? (pluralLabel ?? `${singular}s`) : singular}
    </>
  );
}

export function LivePendingNumber({
  base,
  metric,
  range,
  format = "number",
}: {
  base: number;
  metric: PendingOfflineMetric;
  range?: PendingOfflineRange;
  format?: "number" | "xof";
}) {
  const stats = usePendingOfflineStats(range);
  const value = base + pendingOfflineMetricDelta(stats, metric);
  if (format === "xof") {
    return <>{formatXof(value)}</>;
  }
  return <>{value}</>;
}
