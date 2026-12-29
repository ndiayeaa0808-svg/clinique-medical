"use client";

import { useSyncExternalStore } from "react";

import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";
import {
  filterPendingOfflineTickets,
  getOfflineTicketsServerSnapshot,
  getOfflineTicketsSnapshot,
  subscribeOfflineTickets,
} from "@/lib/offline/tickets";

export function usePendingOfflineTickets(range?: { startDate: string; endDate: string }) {
  const queue = useSyncExternalStore(
    subscribeOfflineQueue,
    getOfflineQueueSnapshot,
    getOfflineQueueServerSnapshot,
  );
  const tickets = useSyncExternalStore(
    subscribeOfflineTickets,
    getOfflineTicketsSnapshot,
    getOfflineTicketsServerSnapshot,
  );
  const pending = filterPendingOfflineTickets(tickets, queue);
  if (!range) {
    return pending;
  }
  return pending.filter(
    (ticket) => ticket.ticketDate >= range.startDate && ticket.ticketDate < range.endDate,
  );
}
