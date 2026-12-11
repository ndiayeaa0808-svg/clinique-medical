"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Rafraîchit les données de session (rôles, permissions, navigation) lorsque
 * l'utilisateur revient sur l'onglet. Indispensable pour voir immédiatement une
 * autorisation accordée par un administrateur depuis un autre navigateur.
 */
export function SessionRefresh() {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = 0;
    const minInterval = 30_000;

    function refresh() {
      if (document.visibilityState === "hidden") {
        return;
      }

      const now = Date.now();
      if (now - lastRefresh < minInterval) {
        return;
      }

      lastRefresh = now;
      router.refresh();
    }

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const interval = window.setInterval(refresh, 5 * 60_000);

    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(interval);
    };
  }, [router]);

  return null;
}
