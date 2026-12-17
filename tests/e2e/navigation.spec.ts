import { expect, test } from "@playwright/test";

const AUTH_ROUTES = [
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/acces-refuse",
] as const;

const REMOVED_ROUTES = [
  "/services",
  "/specialites",
  "/equipe",
  "/tarifs",
  "/blog",
  "/contact",
  "/rendez-vous",
  "/faq",
  "/mentions-legales",
  "/confidentialite",
  "/cgu",
  "/verifier-email",
  "/patient",
  "/admin/contenu",
  "/admin/messages",
  "/admin/conges",
  "/medecin/conges",
  "/medecin/disponibilites",
] as const;

const PROTECTED_ROUTES = [
  "/admin",
  "/admin/rendez-vous",
  "/medecin",
  "/medecin/agenda",
  "/medecin/patients",
  "/medecin/dossiers",
  "/medecin/consultations",
  "/medecin/ordonnances",
  "/medecin/historique",
  "/reception",
  "/reception/guichet",
  "/reception/tableau-de-bord",
  "/reception/dossiers",
  "/profil",
  "/notifications",
] as const;

for (const route of AUTH_ROUTES) {
  test(`page accessible ${route}`, async ({ page }) => {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator("main")).toBeVisible();
  });
}

for (const route of REMOVED_ROUTES) {
  test(`route supprimée ${route}`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/connexion/);
  });
}

for (const route of PROTECTED_ROUTES) {
  test(`protection de ${route}`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/connexion/);
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
    await expect(page.getByText("Page introuvable")).toHaveCount(0);
  });
}

test("les pages d'authentification s'affichent", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page.getByLabel("Adresse email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Créer un compte/ })).toHaveCount(0);

  await page.goto("/mot-de-passe-oublie");
  await expect(page.getByLabel("Adresse email")).toBeVisible();
});

test("les ressources techniques répondent", async ({ request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect((await health.json()).status).toBe("ok");

  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const manifestBody = await manifest.json();
  expect(manifestBody.start_url).toBe("/connexion");
  expect(manifestBody.display).toBe("standalone");
  expect(manifestBody.name).toBe("Clinique Médicale");
  expect(manifestBody.background_color).toBeTruthy();
  expect(manifestBody.theme_color).toBeTruthy();
  expect(Array.isArray(manifestBody.icons)).toBe(true);
  const iconPurposes = manifestBody.icons.map(
    (icon: { sizes: string; purpose?: string }) => `${icon.sizes}:${icon.purpose ?? "any"}`,
  );
  expect(iconPurposes).toContain("192x192:any");
  expect(iconPurposes).toContain("512x512:any");
  expect(iconPurposes).toContain("192x192:maskable");
  expect(iconPurposes).toContain("512x512:maskable");

  for (const asset of [
    "/sw.js",
    "/offline.html",
    "/apple-touch-icon.png",
    "/icons/apple-touch-icon-180.png",
    "/icons/icon-maskable-512.png",
    "/icons/splash/splash-390x844@3x.png",
  ]) {
    const response = await request.get(asset);
    expect(response.status(), asset).toBe(200);
  }

  const login = await request.get("/connexion");
  const html = await login.text();
  expect(html).toContain('rel="manifest"');
  expect(html).toContain("apple-mobile-web-app-capable");
  expect(html).toContain("apple-touch-icon");
  expect(html).toContain("apple-touch-startup-image");

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Disallow: /");

  const unknown = await request.get("/cette-page-nexiste-pas", { maxRedirects: 0 });
  expect([307, 308]).toContain(unknown.status());
});
