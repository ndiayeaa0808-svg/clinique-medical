"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

const TABLES = ["appointments", "medical_consultations", "appointment_responsibility_history"];
const REFRESH_DEBOUNCE_MS = 800;

function isEditingField(): boolean {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  return (
    element.isContentEditable ||
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT"
  );
}

export function ClinicRealtimeRefresh() {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    const supabase = createClient();
    let channel = supabase.channel("clinic-doctor-workspace");

    const flush = () => {
      timerRef.current = null;
      if (document.visibilityState === "hidden" || isEditingField()) {
        pendingRef.current = true;
        return;
      }
      pendingRef.current = false;
      router.refresh();
    };

    const scheduleRefresh = () => {
      pendingRef.current = true;
      if (document.visibilityState === "hidden") {
        return;
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(flush, REFRESH_DEBOUNCE_MS);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && pendingRef.current) {
        scheduleRefresh();
      }
    };

    const onFocusOut = () => {
      if (pendingRef.current && document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    for (const table of TABLES) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        scheduleRefresh,
      );
    }

    const onOnline = () => {
      scheduleRefresh();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("focusout", onFocusOut);
    window.addEventListener("online", onOnline);
    channel.subscribe();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("online", onOnline);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
