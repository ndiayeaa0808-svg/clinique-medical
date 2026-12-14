import { expect, test } from "@playwright/test";

test("la racine redirige vers la connexion", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/connexion/);
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("un espace protégé redirige vers la connexion", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/connexion/);
});

test("l'inscription reste accessible depuis la connexion", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: /Créer un espace clinique/ }).click();
  await expect(page).toHaveURL(/\/inscription/);
  await expect(page.getByRole("heading", { name: "Créer une clinique" })).toBeVisible();
});
