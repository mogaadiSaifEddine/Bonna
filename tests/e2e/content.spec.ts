import { expect, test } from "@playwright/test";

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const file = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

test("content sections and item photos reach the public menu", async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);

  await page.goto("/admin/restaurants");
  await page.getByRole("link", { name: "Dar Yasmine" }).click();
  await page.waitForURL(/\/admin\/restaurants\/[0-9a-f-]{36}/);
  const base = page.url().split("?")[0].replace(/\/$/, "");

  // Content tab: specials, about, gallery.
  await page.goto(`${base}/contenu`);
  await page.getByRole("button", { name: "Ajouter un plat du jour" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Nom (FR)").fill("Mloukhia E2E");
  await dlg.getByLabel("Prix (DT)").fill("11");
  await dlg.locator("input[name=photo]").setInputFiles(file("mloukhia.png"));
  await dlg.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Mloukhia E2E")).toBeVisible();

  await page.locator("#about-fr").fill("Une maison de famille depuis 1987 E2E.");
  await page.locator("#about-image").setInputFiles(file("about.png"));
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

  await page.locator("input[name=photos]").setInputFiles([file("a.png"), file("b.png"), file("c.png")]);
  await page.locator("form", { has: page.locator("input[name=photos]") }).locator("button[type=submit]").click();
  await expect(page.getByText("3/12")).toBeVisible();

  // Item photo, set while creating the item.
  await page.goto(`${base}/menu`);
  await page.getByRole("button", { name: "Ajouter un plat" }).first().click();
  const item = page.getByRole("dialog");
  await item.locator("#name-fr").fill("Plat photo E2E");
  await item.locator("#price").fill("9");
  await item.locator("#item-photo").setInputFiles(file("plat.png"));
  await item.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Plat photo E2E")).toBeVisible();

  const pub = await ctx.newPage();
  await expect(async () => {
    await pub.goto("/m/dar-yasmine");
    await expect(pub.getByRole("heading", { name: "Plats du jour" })).toBeVisible();
  }).toPass({ timeout: 20_000 });
  await expect(pub.getByText("Mloukhia E2E")).toBeVisible();
  await expect(pub.getByText("11,000 DT")).toBeVisible();
  await expect(pub.getByRole("heading", { name: "À propos" })).toBeVisible();
  await expect(pub.getByText("Une maison de famille depuis 1987 E2E.")).toBeVisible();
  await expect(pub.getByRole("heading", { name: "Galerie" })).toBeVisible();
  await expect(pub.locator("section[aria-labelledby=gallery] img")).toHaveCount(3);
  await expect(pub.locator("li", { hasText: "Plat photo E2E" }).locator("img.m-photo")).toHaveCount(1);
});
