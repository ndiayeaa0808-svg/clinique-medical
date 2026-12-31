import { expect, test } from "@playwright/test";

test.describe("Service Worker en production", () => {
  test("enregistre le SW, précache la page hors ligne et la sert hors connexion", async ({
    context,
    page,
  }) => {
    await page.goto("/connexion");
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();

    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return {
        active: Boolean(ready.active),
        scriptURL: ready.active?.scriptURL ?? "",
      };
    });
    expect(registration.active).toBe(true);
    expect(registration.scriptURL).toContain("/sw.js");

    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    const precache = await page.evaluate(async () => {
      const names = await caches.keys();
      const staticName = names.find((name) => name.startsWith("clinique-v12-static"));
      if (!staticName) {
        return { found: false, offline: false, icons: false };
      }
      const cache = await caches.open(staticName);
      const [offline, icon] = await Promise.all([
        cache.match("/offline.html"),
        cache.match("/icons/icon-192.png"),
      ]);
      return { found: true, offline: Boolean(offline), icons: Boolean(icon) };
    });
    expect(precache).toEqual({ found: true, offline: true, icons: true });

    await context.setOffline(true);
    await page.goto("/connexion");
    await expect(page.getByRole("heading", { name: /Vous êtes hors ligne/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Réessayer/i })).toBeVisible();

    await context.setOffline(false);
    await page.goto("/connexion");
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  });
});
