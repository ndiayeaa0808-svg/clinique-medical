const VERSION = "clinique-v7";
const STATIC_CACHE = `${VERSION}-static`;
const PAGES_CACHE = `${VERSION}-pages`;
const MAX_PAGE_ENTRIES = 40;
const MAX_WARM_ROUTES = 40;
const MAX_WARM_ASSETS = 200;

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
    event.waitUntil(warmRoutes(data.urls));
    return;
  }
  if (data.type === "CLEAR_PAGES") {
    event.waitUntil(clearPages());
  }
});

function pageKey(url) {
  return `${url.origin}${url.pathname}${url.search}`;
}

async function clearPages() {
  await caches.delete(PAGES_CACHE);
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
    const response = await fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (
      response.ok &&
      response.type === "basic" &&
      !response.redirected &&
      contentType.includes("text/html")
    ) {
      await cache.put(key, response.clone());
      await trimPages(cache);
    } else if (response.status >= 500) {
      const cached = await cache.match(key);
      if (cached) {
        return cached;
      }
    }
    return response;
  } catch {
    const cached = await cache.match(key);
    if (cached) {
      return cached;
    }
    const staticCache = await caches.open(STATIC_CACHE);
    const fallback = await staticCache.match("/offline.html");
    if (fallback) {
      return fallback;
    }
    return new Response("Vous êtes hors ligne.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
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

async function warmRoute(pages, path) {
  const key = `${self.location.origin}${path}`;
  const assetPaths = [];
  try {
    if (self.navigator.onLine === false) {
      return { warmed: 0, assetPaths };
    }
    if (await pages.match(key)) {
      return { warmed: 0, assetPaths };
    }
    const response = await fetch(path, {
      credentials: "include",
      redirect: "follow",
      headers: { Accept: "text/html" },
    });
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || response.redirected || !contentType.includes("text/html")) {
      return { warmed: 0, assetPaths };
    }
    const html = await response.clone().text();
    await pages.put(key, response.clone());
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

async function warmRoutes(rawUrls) {
  if (!Array.isArray(rawUrls) || self.navigator.onLine === false) {
    return;
  }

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
      paths.slice(index, index + WARM_CONCURRENCY).map((path) => warmRoute(pages, path)),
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
    event.waitUntil(clearPages());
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
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/offline.html";

  if (isStaticAsset) {
    event.respondWith(cacheFirst(request));
  }
});
