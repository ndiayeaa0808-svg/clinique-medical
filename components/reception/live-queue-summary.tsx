"use client";

import { usePendingOfflineTickets } from "@/components/reception/use-pending-offline-tickets";
import { Card, CardContent } from "@/components/ui/card";
import type { QueueTicketStatus } from "@/types/database";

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

export function LiveQueueActiveTitle({ base }: { base: number }) {
  const active = base + usePendingCount();
  return (
    <>
      {active} passage{active > 1 ? "s" : ""} dans le circuit
    </>
  );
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

export function LiveQueueCountsCards({
  counts,
}: {
  counts: Record<QueueTicketStatus, number>;
}) {
  const pending = usePendingCount();
  const cards = [
    { label: "En attente", value: counts.waiting + pending },
    { label: "Appelés", value: counts.called },
    { label: "En consultation", value: counts.in_consultation },
    { label: "Terminés", value: counts.completed },
    { label: "Absents / annulés", value: counts.no_show + counts.cancelled },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card) => (
        <Card key={card.label} className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-2xl font-semibold">{card.value}</p>
            <p className="text-muted-foreground text-xs">{card.label}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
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
