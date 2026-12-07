import { expect, test } from "@playwright/test";

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("admin applies a predefined menu template, copies it, and loads a QR template", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);

  // Menu templates, on a restaurant's menu page.
  await page.goto("/admin/restaurants");
  await page.getByRole("link", { name: /Café El Medina|El Medina/i }).first().click();
  await page.waitForURL(/\/admin\/restaurants\/[0-9a-f-]{36}/);
  const base = page.url().split("?")[0].replace(/\/$/, "");
  await page.goto(`${base}/menu`);
  const card = page.getByRole("listitem").filter({ hasText: "Café tunisien" }).first();
  await expect(card).toBeVisible();
  await expect(card.getByText("Prédéfini")).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Utiliser" }).click();
  await expect(page.getByText("Boissons chaudes").first()).toBeVisible();

  // Copy → a private, editable duplicate that can be renamed.
  await card.getByRole("button", { name: "Copier" }).click();
  const copy = page.getByRole("listitem").filter({ hasText: "Café tunisien (copie)" }).first();
  await expect(copy).toBeVisible();
  await expect(copy.getByText("Mon modèle")).toBeVisible();
  await expect(copy.getByRole("button", { name: "Renommer" })).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await copy.getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Café tunisien (copie)")).toHaveCount(0);

  // QR templates, in the QR designer of a link.
  await page.goto("/admin/liens");
  await page.locator("a[href*='/admin/liens/']").first().click();
  await page.waitForURL(/\/admin\/liens\/[0-9a-f-]{36}/);
  await page.locator("#qr-tpl").selectOption({ label: /Bleu Sidi Bou Saïd/ as never }).catch(async () => {
    const v = await page.locator("#qr-tpl option", { hasText: "Bleu Sidi Bou Saïd" }).getAttribute("value");
    await page.locator("#qr-tpl").selectOption(v!);
  });
  await expect(page.locator("#fg")).toHaveValue("#1d3a8a");
  await expect(page.locator("#size")).toHaveValue("60");
});

test("a restaurant owner picks a QR template for their link", async ({ page }) => {
  await page.goto("/connexion");
  await page.fill("#email", "amine@example.tn");
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/compte/);
  await page.locator("a[href*='/compte/restaurants/']").first().click();
  await page.waitForURL(/\/compte\/restaurants\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("?")[0].replace(/\/$/, "")}/liens`);
  const v = await page.locator("#qr-tpl option", { hasText: "Encre sur crème" }).getAttribute("value");
  await page.locator("#qr-tpl").selectOption(v!);
  await expect(page.locator("#fg")).toHaveValue("#1f2937");
  await expect(page.locator("#bg")).toHaveValue("#fdf6e3");
});
