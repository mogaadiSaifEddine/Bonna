import { expect, test } from "@playwright/test";

/** Staff edits a menu (category, dish, availability) → public /m page is revalidated. */

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("menu editor → public menu revalidation", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);

  // Public menu before: premium plan shows lunch/dinner prices, no "Desserts" yet.
  const pub = await ctx.newPage();
  await pub.goto("/m/dar-yasmine");
  await expect(pub.getByText("Couscous au poisson")).toBeVisible();
  await expect(pub.getByText("24,000 DT")).toBeVisible();
  await expect(pub.getByText("Desserts E2E")).toHaveCount(0);

  await page.goto("/admin/restaurants");
  await page.getByRole("link", { name: "Dar Yasmine" }).click();
  await page.getByRole("link", { name: "Menu", exact: true }).click();
  await page.waitForURL(/\/menu$/);

  await page.getByRole("button", { name: "Ajouter une catégorie" }).click();
  await page.getByRole("dialog").locator("#name-fr").fill("Desserts E2E");
  await page.getByRole("dialog").getByRole("tab", { name: "English" }).click();
  await page.getByRole("dialog").locator("#name-en").fill("Desserts");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  // innermost <section> holding the heading (the outer "Contenu" section also matches)
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Desserts E2E" }) }).last();
  await expect(section).toBeVisible();

  await section.getByRole("button", { name: "Ajouter un plat" }).click();
  await page.getByRole("dialog").locator("#name-fr").fill("Assida E2E");
  await page.getByRole("dialog").locator("#price").fill("6,5");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(section.getByText("Assida E2E")).toBeVisible();
  await expect(section.getByText("6,500 DT")).toBeVisible();

  await pub.reload();
  await expect(pub.getByRole("heading", { name: "Desserts E2E" })).toBeVisible();
  await expect(pub.getByText("Assida E2E")).toBeVisible();
  await expect(pub.getByText("6,500 DT")).toBeVisible();
  await pub.goto("/m/dar-yasmine/en");
  await expect(pub.getByRole("heading", { name: "Desserts", exact: true })).toBeVisible();
  await expect(pub.getByText("Assida E2E")).toBeVisible(); // falls back to the default language

  // Sold out → shown as unavailable.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/menu")),
    section.getByLabel("Disponible").uncheck(),
  ]);
  await expect(section.getByLabel("Disponible")).not.toBeChecked();
  await pub.goto("/m/dar-yasmine");
  const li = pub.locator("li", { hasText: "Assida E2E" });
  await expect(li.getByText("Indisponible")).toBeVisible();
});
