import { expect, test } from "@playwright/test";

test("pricing page lists the three plans, links to sign-up and is in the sitemap", async ({ page, request }) => {
  await page.goto("/tarifs");
  await expect(page.getByRole("heading", { level: 1, name: "Tarifs du menu digital" })).toBeVisible();
  for (const plan of ["Basic", "Standard", "Premium"]) await expect(page.getByRole("heading", { level: 3, name: plan })).toBeVisible();
  await expect(page.getByText("15,000 DT").first()).toBeVisible();
  await expect(page.locator('a[href*="wa.me"]').first()).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(ld).toContain('"priceCurrency":"TND"');
  await page.getByRole("link", { name: "Essai gratuit de 14 jours" }).first().click();
  await page.waitForURL(/\/inscription/);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/tarifs");
});

test("a new client creates their restaurant with a 14-day premium trial, once", async ({ page }) => {
  const email = `e2e-trial-${Date.now().toString(36)}@example.com`;
  await page.goto("/inscription");
  await page.fill("#name", "Test Essai");
  await page.fill("#email", email);
  await page.fill("#password", "Motdepasse123");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL(/\/compte/);

  await page.fill("#new-restaurant-name", `Café Essai ${Date.now().toString(36)}`);
  await page.getByRole("button", { name: "Démarrer l'essai gratuit" }).click();
  await page.waitForURL(/\/compte\/restaurants\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: /Essai gratuit Premium : 14 jours restants/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Choisir Premium" })).toHaveAttribute("href", /wa\.me/);

  // Only one self-serve restaurant: the form is gone.
  await page.goto("/compte");
  await expect(page.locator("#new-restaurant-name")).toHaveCount(0);
  await expect(page.getByText("Besoin d'ajouter un autre restaurant ?")).toBeVisible();
});
