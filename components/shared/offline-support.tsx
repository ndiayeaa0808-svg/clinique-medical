"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { OFFLINE_DATA_REFRESHED_EVENT } from "@/lib/offline/events";
import { consumeOfflineLogoutIntent, markOfflineLogoutIntent } from "@/lib/offline/logout-intent";
import { purgeOfflineLocalData } from "@/lib/offline/purge";
import { clearOfflineQueue } from "@/lib/offline/queue";
import {
  getOfflinePendingCount,
  incrementOfflinePending,
  resetOfflinePending,
} from "@/lib/offline/pending";
import { offlineWarmRoutesForPath } from "@/lib/offline/routes";

const EXCLUDED_PREFIXES = ["/api/", "/auth/", "/_next/"];
const AUTH_PATHS = new Set([
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
]);
const WARM_DELAY_MS = 3500;
const WARM_REFRESH_MS = 8 * 60 * 1000;
const DATA_REFRESH_THROTTLE_MS = 60 * 1000;
const MAX_WARM_ROUTES = 72;
const MAX_DYNAMIC_LINKS = 12;
const RECONNECT_SETTLE_MS = 5000;

function isOffline(): boolean {
  return document.documentElement.dataset.offline === "1" || navigator.onLine === false;
}

function prefersReducedData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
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
  const lastWarmAtRef = useRef(0);
  const lastDataRefreshAtRef = useRef(0);

  useEffect(() => {
    // Une simple expiration de session (redirection vers /connexion) ne doit
    // pas effacer les actions non synchronisées : seul un déconnexion
    // volontaire, marquée avant l'envoi du formulaire, purge les données.
    if (AUTH_PATHS.has(pathname) && consumeOfflineLogoutIntent()) {
      clearOfflineQueue();
      void purgeOfflineLocalData();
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
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) {
        return;
      }
      if (form.dataset.offlineSkip !== undefined && !isOffline()) {
        markOfflineLogoutIntent();
        return;
      }
      if (!isOffline()) {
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

    function canWarm(): boolean {
      return (
        !cancelled &&
        navigator.onLine &&
        document.documentElement.dataset.offline !== "1" &&
        document.visibilityState === "visible" &&
        !prefersReducedData()
      );
    }

    function postWarm(urls: string[], force: boolean, signature: string) {
      navigator.serviceWorker.ready
        .then((registration) => {
          if (!registration.active) {
            return;
          }
          registration.active.postMessage({ type: "WARM_ROUTES", urls, force });
          lastWarmSignatureRef.current = signature;
          lastWarmAtRef.current = Date.now();
        })
        .catch(() => undefined);
    }

    function warm(force = false, currentOnly = false) {
      if (!canWarm()) {
        return;
      }
      const current = `${window.location.pathname}${window.location.search}`;
      if (currentOnly) {
        postWarm([current], true, current);
        return;
      }
      if (AUTH_PATHS.has(window.location.pathname)) {
        return;
      }
      const urls = new Set<string>([current, "/hors-ligne"]);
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

      offlineWarmRoutesForPath(window.location.pathname).forEach((route) => addUrl(route));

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
      if (!force && signature === lastWarmSignatureRef.current) {
        return;
      }
      postWarm(list, force, signature);
    }

    function schedule(force = false) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => warm(force), WARM_DELAY_MS);
    }

    function retryWarm(force = false) {
      if (document.visibilityState === "hidden") {
        return;
      }
      if (Date.now() - lastWarmAtRef.current < WARM_REFRESH_MS) {
        return;
      }
      lastWarmSignatureRef.current = "";
      schedule(force);
    }

    function onOnlineWarm() {
      retryWarm();
    }

    function onVisibilityWarm() {
      retryWarm();
    }

    function onDataRefreshed() {
      // Les données ont changé : on rafraîchit uniquement l'écran courant, pas
      // tout le parc de pages, et au plus une fois par minute.
      if (Date.now() - lastDataRefreshAtRef.current < DATA_REFRESH_THROTTLE_MS) {
        return;
      }
      lastDataRefreshAtRef.current = Date.now();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => warm(true, true), 1200);
    }

    schedule();
    const refreshInterval = window.setInterval(() => {
      if (canWarm()) {
        warm(true);
      }
    }, WARM_REFRESH_MS);
    window.addEventListener("online", onOnlineWarm);
    document.addEventListener("visibilitychange", onVisibilityWarm);
    window.addEventListener(OFFLINE_DATA_REFRESHED_EVENT, onDataRefreshed);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearInterval(refreshInterval);
      window.removeEventListener("online", onOnlineWarm);
      document.removeEventListener("visibilitychange", onVisibilityWarm);
      window.removeEventListener(OFFLINE_DATA_REFRESHED_EVENT, onDataRefreshed);
    };
  }, [pathname]);

  return null;
}
