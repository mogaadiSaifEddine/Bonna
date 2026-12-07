import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";

/**
 * order → brief → proof v1 → pinned comment → request changes → proof v2 →
 * approve → deposit receipt → admin confirms deposit.
 */

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

async function png(label: string, color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1130"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="50%" font-size="60" fill="#fff" text-anchor="middle" font-family="sans-serif">${label}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function adminPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);
  return page;
}

async function adminUploadProof(admin: Page, orderId: string, label: string, color: string) {
  await admin.goto(`/admin/commandes/${orderId}`);
  const form = admin.locator("form", { hasText: "Envoyer une épreuve" }).first();
  await form.locator('input[type="file"]').setInputFiles({ name: `${label}.png`, mimeType: "image/png", buffer: await png(label, color) });
  await form.getByRole("button", { name: "Envoyer" }).click();
  await expect(admin.getByText("Fait").first()).toBeVisible();
}

test("order → proof → comment → approve → deposit", async ({ page, browser }) => {
  const email = `e2e+${Date.now()}@example.tn`;

  // 1. Client configures a product and checks out as a guest.
  await page.goto("/produits/menu-imprime");
  await page.fill("#qty", "10");
  await expect(page.locator('div[aria-live="polite"]')).toContainText("130,000 DT"); // 10 × 10,000 + 30,000 design
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await page.waitForURL(/\/panier$/);
  await expect(page.getByText("Sous-total")).toBeVisible();
  await page.getByRole("link", { name: "Passer la commande" }).click();
  await page.waitForURL(/\/commande$/);
  await page.fill("#name", "Client E2E");
  await page.fill("#phone", "98123456");
  await page.fill("#email", email);
  await page.selectOption("#governorate", "tunis");
  await page.fill("#address", "1 Avenue Habib Bourguiba");
  await page.locator("#terms").click();
  await expect(page.locator("aside")).toContainText("137,000 DT"); // + 7,000 delivery
  await page.getByRole("button", { name: "Confirmer la commande" }).click();
  await page.waitForURL(/\/suivi\/[0-9a-f-]{36}\?t=/);
  const trackingUrl = page.url().replace("&new=1", "");
  const orderId = new URL(trackingUrl).pathname.split("/")[2];
  await expect(page.getByText("Merci ! Votre commande est enregistrée.")).toBeVisible();

  // 2. Client completes the design brief.
  await page.getByRole("link", { name: "Compléter le brief" }).click();
  await page.fill("#texts", "Café E2E — 22 123 456 — ouvert 7h-22h");
  await page.getByRole("button", { name: "Traditionnel tunisien" }).click();
  await page.getByRole("button", { name: "Envoyer le brief" }).click();
  await page.waitForURL(/\/suivi\/[0-9a-f-]{36}\?t=[^&]+$/);
  await expect(page.getByText("En conception").first()).toBeVisible();

  // 3. Designer/admin uploads proof v1.
  const admin = await adminPage(browser);
  await adminUploadProof(admin, orderId, "v1", "#7c2d12");

  // 4. Client pins a comment on the proof and requests changes.
  await page.goto(trackingUrl);
  await page.getByRole("link", { name: /Voir l'épreuve · v1/ }).click();
  const img = page.getByRole("img", { name: "Épreuve v1" });
  await img.click({ position: { x: 120, y: 80 } });
  await page.fill("#pin-text", "Agrandir le logo");
  await page.locator("div", { has: page.locator("#pin-text") }).last().getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("button", { name: "#1: Agrandir le logo" })).toBeVisible();
  await page.getByRole("button", { name: "Demander des modifications" }).click();
  await page.fill("#changes-msg", "Et mettre les prix en gras");
  await page.getByRole("dialog").getByRole("button", { name: "Demander des modifications" }).click();
  await expect(page.getByText("Demande envoyée")).toBeVisible();

  // 5. Proof v2.
  await adminUploadProof(admin, orderId, "v2", "#065f46");

  // 6. Client approves v2.
  await page.goto(trackingUrl);
  await page.getByRole("link", { name: /Voir l'épreuve · v2/ }).click();
  await page.getByRole("button", { name: "Valider cette version" }).click();
  await page.getByRole("dialog").locator("#approve-check").click();
  await page.getByRole("button", { name: "Oui, je valide" }).click();
  await expect(page.getByText(/Version validée le/)).toBeVisible();

  // 7. Deposit is now due: client uploads a transfer receipt.
  await page.goto(trackingUrl);
  await expect(page.getByText("Acompte en attente").first()).toBeVisible();
  await page.getByRole("link", { name: "Payer l'acompte" }).click();
  await page.fill("#reference", "VIR-E2E-1");
  await page.setInputFiles("#receipt", { name: "recu.png", mimeType: "image/png", buffer: await png("recu", "#334155") });
  await page.getByRole("button", { name: "Envoyer le reçu" }).click();
  await expect(page.getByText("Reçu envoyé").first()).toBeVisible();

  // 8. Admin confirms the deposit → order moves to "deposit paid".
  await admin.goto(`/admin/commandes/${orderId}`);
  await admin.getByRole("button", { name: "Confirmer" }).click();
  await expect(admin.getByText("Fait").first()).toBeVisible();
  await admin.reload();
  await expect(admin.locator("h1")).toContainText("Acompte payé");

  await page.goto(trackingUrl);
  await expect(page.getByText("Acompte payé").first()).toBeVisible();
});
