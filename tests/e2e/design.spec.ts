import { expect, test } from "@playwright/test";

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("admin restyles a menu: live preview, contrast guard, save, public page", async ({ page }) => {
  test.setTimeout(120_000);
  for (let i = 0; i < 3; i++) {
    await page.goto("/connexion");
    await page.fill("#email", ADMIN.email);
    await page.fill("#password", ADMIN.password);
    await page.getByRole("button", { name: "Se connecter", exact: true }).click();
    try { await page.waitForURL(/\/admin/, { timeout: 8_000 }); break; } catch { await page.waitForTimeout(11_000); }
  }
  // Not Café El Medina: its menu is used by the visual snapshots.
  await page.goto("/admin/restaurants");
  await page.locator("a[href*='/admin/restaurants/']").filter({ hasNotText: /El Medina/i }).first().click();
  await page.waitForURL(/\/admin\/restaurants\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("?")[0].replace(/\/$/, "")}/design`);

  const root = page.frameLocator("iframe").locator("#menu-root");
  await expect(root).toBeVisible();

  // Picking a template changes the preview instantly, without saving.
  await page.getByRole("radio", { name: /Nuit café/ }).click();
  await expect(root).toHaveAttribute("data-m-layout", "cards");
  await expect(root).toHaveAttribute("data-m-header", "centered");
  await expect(root).toHaveCSS("background-color", "rgb(28, 20, 16)");

  // Style controls update the preview too.
  await page.getByRole("radio", { name: "Grille" }).click();
  await expect(root).toHaveAttribute("data-m-layout", "grid");
  await page.getByRole("radio", { name: "Pointillés" }).click();
  await expect(root).toHaveAttribute("data-m-price", "leader");

  // Unreadable colours are flagged and cannot be saved.
  await page.locator("#c-text").fill("#1c1410");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer le design" })).toBeDisabled();
  await page.locator("#c-text").fill("#f8efe4");

  // Announcement + save.
  await page.getByLabel("Annonce (FR)").fill("Fermé lundi");
  await expect(page.frameLocator("iframe").locator(".m-announce")).toHaveText("Fermé lundi");
  await page.getByRole("button", { name: "Enregistrer le design" }).click();
  await expect(page.getByText("Modifications non enregistrées")).toHaveCount(0);

  // The public page now uses the saved theme.
  const slug = new URL((await page.locator("iframe").getAttribute("src"))!, "http://x").pathname.split("/")[2];
  await expect(async () => {
    await page.goto(`/m/${slug}`);
    await expect(page.locator("#menu-root")).toHaveAttribute("data-m-layout", "grid");
  }).toPass({ timeout: 20_000 });
  await expect(page.locator("#menu-root")).toHaveAttribute("data-m-price", "leader");
  await expect(page.locator(".m-announce")).toHaveText("Fermé lundi");
});
