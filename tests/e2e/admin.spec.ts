import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

/** Back-office smoke: dashboard, catalogue CRUD guard rails, reports CSV, production sheet. */

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("admin back-office", async ({ browser, request }) => {
  expect((await request.get("/api/reports/payments")).status()).toBe(404);

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);

  // Dashboard cards.
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByText("À imprimer")).toBeVisible();
  await expect(page.getByText("Scans (7 jours)")).toBeVisible();

  // A pack priced above its components is refused and switched off.
  const slug = `e2e-pack-${Date.now().toString(36)}`;
  await page.goto("/admin/packs/nouveau");
  await page.fill("#name-fr", `Pack E2E ${slug}`);
  await page.fill("#slug", slug);
  await page.fill("#price", "99999");
  await page.getByLabel("Actif").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Prix du pack ≥ valeur des composants" })).toBeVisible();
  await page.goto("/admin/packs");
  const row = page.locator("li, tr").filter({ hasText: `Pack E2E ${slug}` }).first();
  await expect(row.getByText("Prix ≥ valeur : désactivé")).toBeVisible();

  // The change is in the activity log, and the board view renders.
  await page.goto("/admin/journal");
  await expect(page.getByText("Pack enregistré").first()).toBeVisible();
  await page.goto("/admin/commandes?view=board");
  await expect(page.getByRole("heading", { name: /À concevoir/ })).toBeVisible();

  // Other admin screens render.
  for (const [path, heading] of [
    ["/admin/produits", "Produits"],
    ["/admin/livraison", "Livraison"],
    ["/admin/parametres", "Paramètres"],
    ["/admin/clients", "Clients"],
    ["/admin/rapports", "Rapports"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }

  // CSV export (BOM, ";" separator).
  const csv = await page.request.get("/api/reports/payments?from=2020-01-01&to=2099-12-31");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body.charCodeAt(0)).toBe(0xfeff);
  expect(body.split("\r\n")[0]).toContain(";");

  // Production sheet for a seeded order.
  await page.goto("/admin/commandes");
  const href = await page.locator('a[href*="/admin/commandes/"]').first().getAttribute("href");
  const orderId = href!.split("/").pop()!;
  expect((await request.get(`/api/orders/${orderId}/production-sheet`)).status()).toBe(404);
  const sheet = await page.request.get(`/api/orders/${orderId}/production-sheet`);
  expect(sheet.status()).toBe(200);
  expect(sheet.headers()["content-type"]).toBe("application/pdf");
  const pdf = await PDFDocument.load(await sheet.body());
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
  expect(pdf.getTitle()).toMatch(/^Fiche de production BN-/);

  await ctx.close();
});
