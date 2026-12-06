"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

const ACTIVITY_EVENTS: readonly (keyof WindowEventMap)[] = [
  "mousemove",
  "keydown",
  "click",
  "scroll",
  "touchstart",
];

const HEARTBEAT_MS = 5 * 60 * 1000;

export function SessionInactivity({ timeoutMinutes = 30 }: { timeoutMinutes?: number }) {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signingOutRef = useRef(false);

  const signOut = useCallback(async () => {
    if (signingOutRef.current) {
      return;
    }
    signingOutRef.current = true;

    try {
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
    } finally {
      router.replace("/connexion?expire=1");
    }
  }, [router]);

  const reset = useCallback(() => {
    if (signingOutRef.current) {
      return;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(signOut, timeoutMinutes * 60 * 1000);
  }, [signOut, timeoutMinutes]);

  useEffect(() => {
    reset();

    const handler = () => reset();
    ACTIVITY_EVENTS.forEach((event) =>
      window.addEventListener(event, handler, { passive: true }),
    );

    return () => {
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, handler));
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [reset]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }

    const supabase = createClient();
    const interval = setInterval(() => {
      void supabase.rpc("touch_last_seen");
    }, HEARTBEAT_MS);

    return () => clearInterval(interval);
  }, []);

  return null;
}
