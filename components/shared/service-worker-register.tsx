"use client";

import { useEffect } from "react";
import { toast } from "sonner";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    let prompted = false;

    function promptUpdate(worker: ServiceWorker) {
      if (prompted) {
        return;
      }
      prompted = true;
      toast("Mise à jour disponible", {
        description: "Une nouvelle version de l'application est prête.",
        duration: Number.POSITIVE_INFINITY,
        action: {
          label: "Mettre à jour",
          onClick: () => {
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    }

    function watchRegistration(registration: ServiceWorkerRegistration) {
      if (registration.waiting && navigator.serviceWorker.controller) {
        promptUpdate(registration.waiting);
      }

      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        if (!installing) {
          return;
        }
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            promptUpdate(installing);
          }
        });
      });
    }

    function handleControllerChange() {
      if (!hadController || refreshing) {
        return;
      }
      refreshing = true;
      window.location.reload();
    }

    let lastUpdateCheckAt = 0;
    const UPDATE_CHECK_MIN_INTERVAL_MS = 15 * 60 * 1000;

    function checkForUpdate(registration: ServiceWorkerRegistration) {
      if (document.visibilityState !== "visible" || !navigator.onLine) {
        return;
      }
      if (Date.now() - lastUpdateCheckAt < UPDATE_CHECK_MIN_INTERVAL_MS) {
        return;
      }
      lastUpdateCheckAt = Date.now();
      registration.update().catch(() => undefined);
    }

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    let registration: ServiceWorkerRegistration | null = null;
    const onVisibilityChange = () => {
      if (registration) {
        checkForUpdate(registration);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registered) => {
        registration = registered;
        watchRegistration(registered);
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
