"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { clearOfflineQueue } from "@/lib/offline/queue";
import {
  getOfflinePendingCount,
  incrementOfflinePending,
  resetOfflinePending,
} from "@/lib/offline/pending";

const EXCLUDED_PREFIXES = ["/api/", "/auth/", "/_next/"];
const AUTH_PATHS = new Set([
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
]);
// Écrans réception sans identifiant dynamique : préchauffés dès qu'un écran
// réception est ouvert pour rester accessibles hors ligne sans visite préalable.
const RECEPTION_ROUTES = [
  "/reception",
  "/reception/patients",
  "/reception/patients/nouveau",
  "/reception/file-attente",
  "/reception/planning",
  "/reception/planning/nouveau",
  "/reception/factures",
  "/reception/caisse",
  "/reception/dossiers",
  "/reception/analyses",
  "/reception/hospitalisations",
  "/reception/tableau-de-bord",
];
const WARM_DELAY_MS = 2500;
const MAX_WARM_ROUTES = 40;
const MAX_DYNAMIC_LINKS = 12;
const RECONNECT_SETTLE_MS = 5000;

function isOffline(): boolean {
  return document.documentElement.dataset.offline === "1" || navigator.onLine === false;
}

/**
 * Support hors ligne global :
 * - force une navigation complète (servie par le cache du service worker)
 *   lorsqu'on clique sur un lien interne hors ligne ;
 * - bloque les actions marquées `data-offline-skip` (déconnexion) ;
 * - préchauffe le cache des pages de la navigation (HTML + assets) pour un
 *   accès hors ligne sans navigation préalable.
 */
export function OfflineSupport() {
  const pathname = usePathname();
  const lastWarmSignatureRef = useRef("");

  useEffect(() => {
    // La file contient des données de réception liées à la session : elle ne
    // doit jamais être rejouée sous un autre compte après déconnexion.
    if (AUTH_PATHS.has(pathname)) {
      clearOfflineQueue();
    }
  }, [pathname]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!isOffline() || event.defaultPrevented || event.button !== 0) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) {
        return;
      }
      if (anchor.target && anchor.target !== "_self") {
        return;
      }
      if (anchor.hasAttribute("download")) {
        return;
      }
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) {
        return;
      }
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) {
        return;
      }
      if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
        return;
      }
      const samePage =
        url.pathname === window.location.pathname && url.search === window.location.search;
      if (samePage && url.hash) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (getOfflinePendingCount() > 0) {
        toast.warning("Actions en attente de synchronisation", {
          description:
            "Restez sur cette page jusqu'au retour du réseau pour ne pas perdre votre saisie hors ligne.",
        });
        return;
      }

      window.location.assign(url.href);
    }

    function handleSubmit(event: SubmitEvent) {
      if (!isOffline()) {
        return;
      }
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) {
        return;
      }
      if (form.dataset.offlineSkip !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        toast.error("Connexion Internet requise", {
          description: "Cette action est impossible hors ligne.",
        });
        return;
      }

      // Les formulaires de la file locale (OfflineForm) gèrent eux-mêmes la
      // persistance hors ligne : ne pas les compter comme actions Next en attente.
      if (form.dataset.offlineQueue !== undefined) {
        return;
      }

      // React 19 marque les formulaires liés à une Server Action par une action
      // `javascript:throw...` : seuls ceux-là sont mis en attente par Next.js.
      const actionAttribute = form.getAttribute("action") || "";
      if (actionAttribute.startsWith("javascript:throw")) {
        incrementOfflinePending();
      }
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (isOffline() && getOfflinePendingCount() > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    }

    document.addEventListener("click", handleClick, true);
    document.addEventListener("submit", handleSubmit, true);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("submit", handleSubmit, true);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  useEffect(() => {
    let settleTimer: number | undefined;

    function onOnline() {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (navigator.onLine) {
          resetOfflinePending();
        }
      }, RECONNECT_SETTLE_MS);
    }

    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    let timer: number | undefined;
    let cancelled = false;

    function warm() {
      if (cancelled || !navigator.onLine) {
        return;
      }
      const urls = new Set<string>([
        `${window.location.pathname}${window.location.search}`,
        "/hors-ligne",
      ]);
      const addUrl = (href: string, onSite: string = window.location.href) => {
        const url = new URL(href, onSite);
        if (url.origin !== window.location.origin) {
          return;
        }
        if (EXCLUDED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
          return;
        }
        if (AUTH_PATHS.has(url.pathname)) {
          return;
        }
        urls.add(`${url.pathname}${url.search}`);
      };

      document
        .querySelectorAll<HTMLAnchorElement>('aside a[href^="/"], nav a[href^="/"]')
        .forEach((anchor) => addUrl(anchor.href));

      if (
        window.location.pathname === "/reception" ||
        window.location.pathname.startsWith("/reception/")
      ) {
        RECEPTION_ROUTES.forEach((route) => addUrl(route));
      }

      let dynamicLinks = 0;
      document.querySelectorAll<HTMLAnchorElement>('main a[href^="/"]').forEach((anchor) => {
        if (dynamicLinks >= MAX_DYNAMIC_LINKS) {
          return;
        }
        const before = urls.size;
        addUrl(anchor.href);
        if (urls.size > before) {
          dynamicLinks += 1;
        }
      });

      const list = [...urls].slice(0, MAX_WARM_ROUTES);
      const signature = list.join("|");
      if (signature === lastWarmSignatureRef.current) {
        return;
      }
      navigator.serviceWorker.ready
        .then((registration) => {
          if (!registration.active) {
            return;
          }
          registration.active.postMessage({ type: "WARM_ROUTES", urls: list });
          lastWarmSignatureRef.current = signature;
        })
        .catch(() => undefined);
    }

    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(warm, WARM_DELAY_MS);
    }

    function retryWarm() {
      if (document.visibilityState === "hidden") {
        return;
      }
      lastWarmSignatureRef.current = "";
      schedule();
    }

    schedule();
    window.addEventListener("online", retryWarm);
    document.addEventListener("visibilitychange", retryWarm);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", retryWarm);
      document.removeEventListener("visibilitychange", retryWarm);
    };
  }, [pathname]);

  return null;
}
