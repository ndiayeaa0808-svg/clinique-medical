const HEALTH_ENDPOINT = "/api/health";
const PROBE_TIMEOUT_MS = 4000;

let serverReachable = true;
let activeProbe: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function isEffectivelyOffline(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  return !serverReachable;
}

export function setServerReachable(next: boolean) {
  if (serverReachable === next) {
    return;
  }
  serverReachable = next;
  emit();
}

/**
 * Vérifie que le serveur répond réellement. `navigator.onLine` reste souvent
 * `true` quand le Wi-Fi est connecté mais que l'accès Internet est coupé.
 */
export function probeServerConnectivity(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setServerReachable(false);
    return Promise.resolve(false);
  }
  if (activeProbe) {
    return activeProbe;
  }

  activeProbe = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(HEALTH_ENDPOINT, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const reachable = response.ok;
      setServerReachable(reachable);
      return reachable;
    } catch {
      setServerReachable(false);
      return false;
    } finally {
      clearTimeout(timeout);
      activeProbe = null;
    }
  })();

  return activeProbe;
}

export function subscribeServerReachable(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getServerReachableSnapshot(): boolean {
  return serverReachable;
}

export function getServerReachableServerSnapshot(): boolean {
  return true;
}
