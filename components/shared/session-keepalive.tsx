"use client";

import { useEffect } from "react";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

const HEARTBEAT_MS = 5 * 60 * 1000;
const REFRESH_CHECK_MS = 10 * 60 * 1000;

/**
 * Maintient la session ouverte tant que l'utilisateur ne se déconnecte pas.
 * Le jeton d'accès est renouvelé automatiquement via le refresh token ; ce
 * composant force une vérification au retour sur l'onglet (après une mise en
 * veille ou une fermeture prolongée) et alimente `touch_last_seen` pour le
 * suivi d'activité côté administration.
 */
export function SessionKeepAlive() {
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }

    const supabase = createClient();

    const heartbeat = () => {
      void supabase.rpc("touch_last_seen");
    };

    const checkSession = () => {
      if (document.visibilityState === "hidden") {
        return;
      }
      // `getSession` déclenche le renouvellement si le jeton arrive à expiration.
      void supabase.auth.getSession();
    };

    heartbeat();

    const heartbeatInterval = window.setInterval(heartbeat, HEARTBEAT_MS);
    const refreshInterval = window.setInterval(checkSession, REFRESH_CHECK_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkSession();
      }
    };
    const onOnline = () => checkSession();

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", checkSession);
    window.addEventListener("online", onOnline);

    return () => {
      window.clearInterval(heartbeatInterval);
      window.clearInterval(refreshInterval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", checkSession);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
