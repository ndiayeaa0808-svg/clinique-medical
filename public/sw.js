const VERSION = "clinique-v10";
const STATIC_CACHE = `${VERSION}-static`;
const PAGES_CACHE = `${VERSION}-pages`;
const MAX_PAGE_ENTRIES = 120;
const MAX_WARM_ROUTES = 80;
const MAX_WARM_ASSETS = 400;
const NETWORK_TIMEOUT_MS = 5000;
const WARM_MIN_REFRESH_MS = 60000;
const LAST_PAGE_KEY = `${self.location.origin}/__offline-last-page__`;

const PRECACHE_URLS = [
  "/offline.html",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon-180.png",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
];

// Pages d'authentification : jamais mises en cache, et leur consultation
// invalide le cache des pages authentifiées (déconnexion / changement de compte).
const AUTH_PATHS = [
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: "reload" }));
          } catch {
            // Une ressource indisponible ne doit pas empêcher l'installation du SW.
          }
        }),
      );
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== PAGES_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
      await self.clients.matchAll({ type: "window" }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: "SW_ACTIVATED", version: VERSION }));
      });
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (data.type === "WARM_ROUTES") {
    event.waitUntil(warmRoutes(data.urls, { force: data.force === true }));
    return;
  }
  if (data.type === "CLEAR_PAGES") {
    event.waitUntil(clearPages());
  }
});

function pageKey(url) {
  return `${url.origin}${url.pathname}${url.search}`;
}

function offlineNotice() {
  return new Response("Vous êtes hors ligne.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function fetchWithTimeout(request, timeoutMs = NETWORK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function rememberLastPage(path) {
  if (!path || !path.startsWith("/") || path.startsWith("/hors-ligne")) {
    return;
  }
  const cache = await caches.open(STATIC_CACHE);
  await cache.put(
    LAST_PAGE_KEY,
    new Response(path, { headers: { "Content-Type": "text/plain; charset=utf-8" } }),
  );
}

async function getLastPage() {
  const staticCache = await caches.open(STATIC_CACHE);
  const stored = await staticCache.match(LAST_PAGE_KEY);
  if (!stored) {
    return null;
  }
  const path = (await stored.text()).trim();
  if (!path || !path.startsWith("/") || AUTH_PATHS.includes(path)) {
    return null;
  }
  const pages = await caches.open(PAGES_CACHE);
  const cached = await pages.match(`${self.location.origin}${path}`);
  return cached ? path : null;
}

async function serveOfflineNotice() {
  const staticCache = await caches.open(STATIC_CACHE);
  const fallback = await staticCache.match("/offline.html");
  return fallback || offlineNotice();
}

async function redirectToLastPage() {
  const lastPage = await getLastPage();
  if (!lastPage) {
    return null;
  }
  return Response.redirect(new URL(lastPage, self.location.origin).href, 302);
}

async function offlinePageFallback(url) {
  const pages = await caches.open(PAGES_CACHE);
  const cached = await pages.match(pageKey(url));
  if (cached) {
    return cached;
  }
  // Recherche, filtres ou pagination hors ligne : servir la version en cache
  // du même écran sans les paramètres de requête.
  const baseKey = `${url.origin}${url.pathname}`;
  if (baseKey !== pageKey(url)) {
    const baseCached = await pages.match(baseKey);
    if (baseCached) {
      return baseCached;
    }
  }
  if (url.pathname === "/" || url.pathname === "/connexion") {
    const redirected = await redirectToLastPage();
    if (redirected) {
      return redirected;
    }
  }
  return serveOfflineNotice();
}

async function clearPages() {
  await caches.delete(PAGES_CACHE);
  const staticCache = await caches.open(STATIC_CACHE);
  await staticCache.delete(LAST_PAGE_KEY);
}

async function trimPages(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_PAGE_ENTRIES) {
    return;
  }
  const excess = keys.slice(0, keys.length - MAX_PAGE_ENTRIES);
  await Promise.all(excess.map((key) => cache.delete(key)));
}

async function networkFirstPage(request) {
  const url = new URL(request.url);
  const cache = await caches.open(PAGES_CACHE);
  const key = pageKey(url);

  try {
    const response = await fetchWithTimeout(request);
    if (response.redirected) {
      return Response.redirect(response.url, 302);
    }
    const contentType = response.headers.get("content-type") || "";
    if (
      response.ok &&
      response.type === "basic" &&
      !response.redirected &&
      contentType.includes("text/html")
    ) {
      await cache.put(key, response.clone());
      await trimPages(cache);
      await rememberLastPage(key.slice(url.origin.length));
    } else if (response.status >= 500) {
      const cached = await cache.match(key);
      if (cached) {
        return cached;
      }
    }
    return response;
  } catch {
    return offlinePageFallback(url);
  }
}

async function handleAuthNavigation(request) {
  if (self.navigator.onLine === false) {
    return offlinePageFallback(new URL(request.url));
  }
  try {
    const response = await fetchWithTimeout(request);
    // Une page d'authentification consultée invalide les pages protégées
    // (déconnexion / changement de compte).
    await clearPages();
    if (response.redirected) {
      return Response.redirect(response.url, 302);
    }
    return response;
  } catch {
    return offlinePageFallback(new URL(request.url));
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    cache.put(request, response.clone());
  }
  return response;
}

const warmRefreshedAt = new Map();

async function warmRoute(pages, path, force) {
  const key = `${self.location.origin}${path}`;
  const assetPaths = [];
  try {
    if (self.navigator.onLine === false) {
      return { warmed: 0, assetPaths };
    }
    const lastWarmAt = warmRefreshedAt.get(key) ?? 0;
    if (!force && Date.now() - lastWarmAt < WARM_MIN_REFRESH_MS) {
      return { warmed: 0, assetPaths };
    }
    const response = await fetchWithTimeout(
      new Request(new URL(path, self.location.origin).href, {
        credentials: "include",
        redirect: "follow",
        headers: { Accept: "text/html" },
        cache: "no-store",
      }),
      10000,
    );
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || response.redirected || !contentType.includes("text/html")) {
      return { warmed: 0, assetPaths };
    }
    const html = await response.clone().text();
    await pages.put(key, response.clone());
    warmRefreshedAt.set(key, Date.now());
    for (const match of html.matchAll(/\/_next\/static\/[A-Za-z0-9_\-./]+/g)) {
      assetPaths.push(match[0]);
    }
    return { warmed: 1, assetPaths };
  } catch {
    // Page non mise en cache : elle sera retentée à la prochaine connexion.
    return { warmed: 0, assetPaths };
  }
}

const WARM_CONCURRENCY = 4;

async function warmRoutes(rawUrls, options = {}) {
  if (!Array.isArray(rawUrls) || self.navigator.onLine === false) {
    return;
  }
  const force = Boolean(options && options.force);

  const pages = await caches.open(PAGES_CACHE);
  const assets = await caches.open(STATIC_CACHE);
  const paths = [];

  for (const raw of rawUrls) {
    try {
      const url = new URL(raw, self.location.origin);
      if (url.origin !== self.location.origin) {
        continue;
      }
      if (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/auth/") ||
        AUTH_PATHS.includes(url.pathname)
      ) {
        continue;
      }
      const path = `${url.pathname}${url.search}`;
      if (!paths.includes(path) && paths.length < MAX_WARM_ROUTES) {
        paths.push(path);
      }
    } catch {
      // URL invalide ignorée.
    }
  }

  const assetPaths = new Set();
  let warmed = 0;

  for (let index = 0; index < paths.length; index += WARM_CONCURRENCY) {
    if (self.navigator.onLine === false) {
      break;
    }
    const results = await Promise.all(
      paths
        .slice(index, index + WARM_CONCURRENCY)
        .map((path) => warmRoute(pages, path, force)),
    );
    for (const result of results) {
      warmed += result.warmed;
      for (const assetPath of result.assetPaths) {
        assetPaths.add(assetPath);
      }
    }
  }

  if (warmed > 0) {
    await trimPages(pages);
  }

  const existingAssets = new Set(
    (await assets.keys()).map((request) => {
      try {
        return new URL(request.url).pathname;
      } catch {
        return request.url;
      }
    }),
  );

  let fetchedAssets = 0;
  for (const assetPath of assetPaths) {
    if (self.navigator.onLine === false || fetchedAssets >= MAX_WARM_ASSETS) {
      break;
    }
    if (existingAssets.has(assetPath)) {
      continue;
    }
    existingAssets.add(assetPath);
    try {
      const response = await fetch(assetPath, { credentials: "same-origin" });
      if (response.ok) {
        await assets.put(`${self.location.origin}${assetPath}`, response.clone());
        fetchedAssets += 1;
      }
    } catch {
      // Ressource retentée plus tard.
    }
  }

  if (warmed > 0 || fetchedAssets > 0) {
    const clients = await self.clients.matchAll({ type: "window" });
    clients.forEach((client) =>
      client.postMessage({ type: "OFFLINE_WARM_DONE", warmed, assets: fetchedAssets }),
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Les mutations (Server Actions, API) passent par le réseau : Next.js
  // (useOffline) les met en attente et les rejoue automatiquement au retour
  // de la connexion.
  if (request.method !== "GET") {
    return;
  }

  if (AUTH_PATHS.includes(url.pathname)) {
    if (request.mode === "navigate") {
      event.respondWith(handleAuthNavigation(request));
    } else if (
      request.headers.get("RSC") === "1" &&
      !request.headers.get("Next-Router-Prefetch")
    ) {
      event.waitUntil(clearPages());
    }
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/offline.html";

  if (isStaticAsset) {
    event.respondWith(cacheFirst(request));
  }
});
