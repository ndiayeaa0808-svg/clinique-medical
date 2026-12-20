"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const PERIODIC_REFRESH_MS = 5 * 60_000;
const MIN_REFRESH_INTERVAL_MS = 60_000;
const MIN_HIDDEN_MS = 2 * 60_000;

/**
 * Rafraîchit les données de session (rôles, permissions, navigation) lorsque
 * l'utilisateur revient sur l'onglet après une absence prolongée, ou
 * périodiquement. Les allers-retours rapides entre fenêtres ne déclenchent
 * plus de rechargement serveur inutile. Indispensable pour voir une
 * autorisation accordée par un administrateur depuis un autre navigateur.
 */
export function SessionRefresh() {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = Date.now();
    let hiddenAt: number | null = null;

    function refreshIfStale() {
      if (document.visibilityState === "hidden" || !navigator.onLine) {
        return;
      }

      const now = Date.now();
      if (now - lastRefresh < MIN_REFRESH_INTERVAL_MS) {
        return;
      }

      lastRefresh = now;
      router.refresh();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }

      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = null;
      if (away >= MIN_HIDDEN_MS) {
        refreshIfStale();
      }
    }

    function onFocus() {
      if (document.visibilityState === "visible" && document.hasFocus()) {
        refreshIfStale();
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(refreshIfStale, PERIODIC_REFRESH_MS);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [router]);

  return null;
}
