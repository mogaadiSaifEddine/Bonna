import { expect, test } from "@playwright/test";

/** Sign in, waiting out the auth rate limit (3 sign-ins / 10 s) when other specs ran just before. */
async function login(page: import("@playwright/test").Page, email: string, password: string, home: RegExp) {
  for (let i = 0; i < 3; i++) {
    await page.goto("/connexion");
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.getByRole("button", { name: "Se connecter", exact: true }).click();
    try { await page.waitForURL(home, { timeout: 8_000 }); return; } catch { await page.waitForTimeout(11_000); }
  }
  throw new Error("could not sign in");
}

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("admin applies a predefined menu template, copies it, and loads a QR template", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ADMIN.email, ADMIN.password, /\/admin/);

  // Menu templates, on a restaurant's menu page.
  await page.goto("/admin/restaurants");
  // Not Café El Medina: its menu is used by the visual snapshots.
  await page.locator("a[href*='/admin/restaurants/']").filter({ hasNotText: /El Medina/i }).first().click();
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
  await page.getByRole("radio", { name: /Bleu Sidi Bou Saïd/ }).click();
  await expect(page.locator("#fg")).toHaveValue("#1d3a8a");
  await expect(page.locator("#size")).toHaveValue("60");
  await expect(page.getByRole("radio", { name: "Arrondis", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: /Points modernes/ }).click();
  await expect(page.getByRole("radio", { name: "Points", exact: true })).toHaveAttribute("aria-checked", "true");

  // NFC templates: the plan tells which chip to order and what to print.
  await page.getByRole("radio", { name: /Autocollant menu de table/ }).click();
  await expect(page.getByText("NTAG213 · Autocollant").last()).toBeVisible();
  await expect(page.getByText(/l'adresse tient sur cette puce/)).toBeVisible();
  await expect(page.getByText("Approchez votre téléphone pour voir le menu")).toBeVisible();

  // Link templates: quick start in the create dialog.
  await page.goto("/admin/liens");
  await page.getByRole("button", { name: /^Créer|Nouveau lien|Créer un lien/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Avis Google" }).click();
  await expect(page.getByRole("dialog").locator("#kind")).toHaveValue("review");
  await expect(page.getByRole("dialog").locator("#label")).toHaveValue("Avis Google");
});

test("a restaurant owner picks a QR template for their link", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "amine@example.tn", ADMIN.password, /\/compte/);
  // Other specs add restaurants to this account: use the first one that has links.
  const hrefs = await page.locator("a[href*='/compte/restaurants/']").evaluateAll((as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("?")[0].replace(/\/(menu|liens)?$/, "")))]);
  let found = false;
  for (const h of hrefs) {
    await page.goto(`${h}/liens`);
    if ((await page.getByRole("radio", { name: /Encre sur crème/ }).count()) > 0) { found = true; break; }
  }
  expect(found).toBe(true);
  await page.getByRole("radio", { name: /Encre sur crème/ }).click();
  await expect(page.locator("#fg")).toHaveValue("#1f2937");
  await expect(page.locator("#bg")).toHaveValue("#fdf6e3");
});
