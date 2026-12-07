import { expect, test } from "@playwright/test";

/**
 * Orders v1 on the premium restaurant "Dar Yasmine" (see docs/orders-v1-plan.md).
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

async function restaurantId(page: import("@playwright/test").Page, name: string) {
  await page.goto("/admin/restaurants");
  const href = await page.getByRole("link", { name }).first().getAttribute("href");
  const id = href?.match(/restaurants\/([0-9a-f-]{36})/)?.[1];
  if (!id) throw new Error(`restaurant ${name} not found`);
  return id;
}

test("dine-in order from a table QR is accepted, served and paid at the counter", async ({ browser }) => {
  const staffCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const staff = await staffCtx.newPage();
  await signInAsAdmin(staff);
  const id = await restaurantId(staff, "Dar Yasmine");

  // Owner-side setup: a table, ordering on.
  await staff.goto(`/admin/restaurants/${id}/tables`);
  const label = `T${Date.now().toString(36).slice(-4)}`;
  await staff.getByLabel("Libellé").last().fill(label);
  await staff.getByRole("button", { name: "Ajouter" }).last().click();
  const link = await staff.locator("[data-table-link]").filter({ hasText: /\?t=/ }).first().getAttribute("href");
  expect(link).toMatch(/\/m\/dar-yasmine\?t=[a-z0-9]{10,}/);
  await staff.getByLabel("Commandes en ligne activées").check();
  await staff.getByLabel("Commandes sur place (QR table)").check();
  await staff.getByRole("button", { name: "Enregistrer les réglages" }).click();

  // Diner: scan the table QR, add a dish, send the order.
  const dinerCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 390, height: 844 } });
  const diner = await dinerCtx.newPage();
  await diner.goto(link!);
  await diner.getByRole("button", { name: /Ajouter/ }).first().click();
  await diner.getByRole("button", { name: /Ma commande/ }).click();
  await diner.getByRole("button", { name: "Envoyer la commande" }).click();
  await diner.waitForURL(/\/m\/dar-yasmine\/o\/[0-9a-f-]{36}/);
  const orderUrl = diner.url();
  await expect(diner.getByRole("status")).toContainText("En attente de confirmation");

  // Staff: accept, prepare, ready, served.
  await staff.goto(`/admin/restaurants/${id}/commandes`);
  await staff.getByRole("button", { name: "Accepter" }).first().click();
  await staff.getByRole("button", { name: "En préparation" }).first().click();
  await staff.getByRole("button", { name: "Prête" }).first().click();
  await staff.getByRole("button", { name: "Servie" }).first().click();

  // Diner sees the progress (polled every 5 s).
  await expect(diner.getByRole("status")).toContainText("Servie", { timeout: 20_000 });
  await diner.goto(orderUrl);

  // Staff closes the tab with cash from the Notes view.
  await staff.getByRole("tab", { name: /Notes/ }).click();
  await staff.getByRole("button", { name: "Clôturer" }).first().click();
  await staff.getByRole("button", { name: "Confirmer" }).first().click();

  await staffCtx.close();
  await dinerCtx.close();
});

test("paused ordering refuses new orders on the menu", async ({ browser }) => {
  const staffCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const staff = await staffCtx.newPage();
  await signInAsAdmin(staff);
  const id = await restaurantId(staff, "Dar Yasmine");
  await staff.goto(`/admin/restaurants/${id}/tables`);
  await staff.getByLabel("Pause (refuse les nouvelles commandes)").check();
  await staff.getByRole("button", { name: "Enregistrer les réglages" }).click();

  const menuCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 390, height: 844 } });
  const menu = await menuCtx.newPage();
  await menu.goto("/m/dar-yasmine");
  await expect(menu.getByRole("button", { name: /Ajouter/ })).toHaveCount(0);

  await staff.getByLabel("Pause (refuse les nouvelles commandes)").uncheck();
  await staff.getByRole("button", { name: "Enregistrer les réglages" }).click();
  await staffCtx.close();
  await menuCtx.close();
});

test("a client who does not own the restaurant cannot read its board or tables", async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const ctx = await browser.newContext({ locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/inscription");
  await page.fill("#name", `Other ${stamp}`);
  await page.fill("#email", `other-${stamp}@example.com`);
  await page.fill("#password", "Motdepasse123");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL(/\/compte/);

  const staffCtx = await browser.newContext({ locale: "fr-FR" });
  const staff = await staffCtx.newPage();
  await signInAsAdmin(staff);
  const id = await restaurantId(staff, "Dar Yasmine");

  const board = await page.request.get(`/api/restaurants/${id}/board`);
  expect([401, 403]).toContain(board.status());
  const sheet = await page.request.get(`/api/restaurants/${id}/tables/sheet`);
  expect([401, 403]).toContain(sheet.status());
  const orders = await page.goto(`/compte/restaurants/${id}/commandes`);
  expect(orders?.status()).toBe(404);

  await ctx.close();
  await staffCtx.close();
});
