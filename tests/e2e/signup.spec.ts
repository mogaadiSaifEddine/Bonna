import { expect, test } from "@playwright/test";

test("client signs up and lands on their account", async ({ page }) => {
  const email = `e2e-${Date.now().toString(36)}@example.com`;
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.waitForURL(/\/inscription/);
  await page.fill("#name", "Test Inscription");
  await page.fill("#email", email);
  await page.fill("#phone", "21699000111");
  await page.fill("#password", "Motdepasse123");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL(/\/compte/);
  await expect(page.getByRole("heading", { name: "Bonjour Test Inscription" })).toBeVisible();

  // Same e-mail again is rejected.
  const ctx = await page.context().browser()!.newContext();
  const p2 = await ctx.newPage();
  await p2.goto("/inscription");
  await p2.fill("#name", "Autre");
  await p2.fill("#email", email);
  await p2.fill("#password", "Motdepasse123");
  await p2.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(p2.getByText("Un compte existe déjà")).toBeVisible();
  await ctx.close();
});
