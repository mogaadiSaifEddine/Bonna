import { expect, test } from "@playwright/test";

/**
 * Item options, allergens and add-ons on the premium restaurant "Dar Yasmine"
 * (seed: "Grillade mixte" has a required "Cuisson" group and optional paid "Suppléments").
 * Needs a seeded disposable database (scripts/e2e.sh). Do not point at Café El Medina (visual baselines).
 */
const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

async function signInAsAdmin(page: import("@playwright/test").Page) {
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);
}

test("public menu lists options, a 'from' price and allergens with a legend", async ({ page }) => {
  await page.goto("/m/dar-yasmine");
  const grill = page.locator("li.m-item", { hasText: "Grillade mixte" });
  await expect(grill).toContainText("Cuisson:");
  await expect(grill).toContainText("Frites");
  await expect(grill.locator(".m-price")).toContainText("dès");
  await expect(page.locator("li.m-item", { hasText: "Brik à l'œuf" })).toContainText("Allergènes");
  await page.getByText("Allergènes (règlement UE 14)").click();
  await expect(page.getByText("Œufs").last()).toBeVisible();
});

test("diner picks options, the price includes supplements and the staff board shows them", async ({ browser }) => {
  const staffCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const staff = await staffCtx.newPage();
  await signInAsAdmin(staff);
  await staff.goto("/admin/restaurants");
  const href = await staff.getByRole("link", { name: "Dar Yasmine" }).first().getAttribute("href");
  const id = href?.match(/restaurants\/([0-9a-f-]{36})/)?.[1];
  await staff.goto(`/admin/restaurants/${id}/tables`);
  await staff.getByLabel("Commandes en ligne activées").check();
  await staff.getByLabel("Pause (refuse les nouvelles commandes)").uncheck();
  await staff.getByRole("button", { name: "Enregistrer les réglages" }).click();

  const dinerCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 390, height: 844 } });
  const diner = await dinerCtx.newPage();
  await diner.goto("/m/dar-yasmine");
  await diner.locator("li.m-item", { hasText: "Grillade mixte" }).getByRole("button", { name: /Ajouter/ }).click();

  const sheet = diner.getByRole("dialog");
  await expect(sheet).toContainText("Obligatoire · Choisissez 1");
  await sheet.getByLabel("Bien cuit").check();
  await sheet.getByLabel(/Frites/).check();
  await expect(sheet.getByRole("button", { name: /Ajouter · 38,000 DT/ })).toBeVisible();
  await sheet.getByRole("button", { name: /Ajouter ·/ }).click();

  await diner.getByRole("button", { name: /Ma commande/ }).click();
  const cart = diner.getByRole("dialog");
  await expect(cart).toContainText("Bien cuit, Frites");
  await cart.getByLabel(/Votre nom/).fill("Test options");
  await cart.getByLabel(/Téléphone/).fill("22123456");
  await cart.getByRole("button", { name: "Envoyer la commande" }).click();
  await diner.waitForURL(/\/m\/dar-yasmine\/o\/[0-9a-f-]{36}/);
  await expect(diner.getByText("Cuisson: Bien cuit · Suppléments: Frites")).toBeVisible();

  await staff.goto(`/admin/restaurants/${id}/commandes`);
  await expect(staff.getByText("Cuisson: Bien cuit · Suppléments: Frites").first()).toBeVisible();

  await staffCtx.close();
  await dinerCtx.close();
});
