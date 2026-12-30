"use client";

import { useMemo, useSyncExternalStore } from "react";

import {
  getOfflineQueueServerSnapshot,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
} from "@/lib/offline/queue";
import {
  filterPendingOfflineTickets,
  getOfflineTicketsServerSnapshot,
  getOfflineTicketsSnapshot,
  listVisibleOfflineTicketItems,
  subscribeOfflineTickets,
  type OfflineTicketItem,
} from "@/lib/offline/tickets";

export function useOfflineTicketItems(serverTicketIds?: readonly string[]): OfflineTicketItem[] {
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
  const serverIdsKey = serverTicketIds ? serverTicketIds.join("|") : "";
  return useMemo(() => {
    const serverIds = serverIdsKey ? new Set(serverIdsKey.split("|")) : undefined;
    return listVisibleOfflineTicketItems(tickets, queue, serverIds);
  }, [tickets, queue, serverIdsKey]);
}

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
