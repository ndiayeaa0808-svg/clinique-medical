"use client";

import { useEffect } from "react";

import { hydrateOfflineUploads } from "@/lib/offline/files";
import { purgeOfflineLocalData } from "@/lib/offline/purge";
import { hydrateOfflineQueue } from "@/lib/offline/queue";
import {
  getOfflineScope,
  setOfflineScope,
  type OfflineSessionScope,
} from "@/lib/offline/scope";

/**
 * Synchronise le périmètre hors ligne (utilisateur + clinique) avec la session
 * serveur. Si un autre utilisateur ou une autre clinique se connecte, les
 * données locales chiffrées du précédent sont purgées avant toute réutilisation.
 */
export function OfflineSessionBridge({ scope }: { scope: OfflineSessionScope }) {
  const serialized = JSON.stringify(scope);

  useEffect(() => {
    const next = JSON.parse(serialized) as OfflineSessionScope;
    let cancelled = false;
    void (async () => {
      const previous = getOfflineScope();
      const changedOwner =
        previous !== null &&
        (previous.userId !== next.userId || previous.clinicId !== next.clinicId);
      if (changedOwner) {
        await purgeOfflineLocalData({ keepScope: true });
      }
      if (cancelled) {
        return;
      }
      setOfflineScope(next);
      await hydrateOfflineQueue();
      if (cancelled) {
        return;
      }
      await hydrateOfflineUploads();
    })();
    return () => {
      cancelled = true;
    };
  }, [serialized]);

  return null;
}
