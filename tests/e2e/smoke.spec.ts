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

test("l'inscription publique a été retirée", async ({ page }) => {
  await page.goto("/inscription");
  await expect(page).toHaveURL(/\/connexion/);
});
