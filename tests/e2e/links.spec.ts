import { expect, test } from "@playwright/test";
import jsQR from "jsqr";
import sharp from "sharp";

/** Short link → 302, admin changes the target (printed codes follow), QR downloads decode. */

const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("dynamic short links and QR downloads", async ({ browser, request, baseURL }) => {
  const seeded = await request.get("/r/medina-menu", { maxRedirects: 0 });
  expect(seeded.status()).toBe(302);
  expect(seeded.headers().location).toMatch(/\/m\/cafe-el-medina$/);
  expect((await request.get("/r/does-not-exist", { maxRedirects: 0 })).status()).toBe(404);

  const anonQr = await request.get(`/api/qr/00000000-0000-0000-0000-000000000000?format=png`);
  expect(anonQr.status()).toBe(401);

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("/connexion");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL(/\/admin/);

  const code = `e2e-${Date.now().toString(36)}`;
  await page.goto("/admin/liens");
  await page.getByRole("button", { name: "Nouveau lien" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#restaurantId").selectOption({ label: "Dar Yasmine" });
  await dialog.locator("#kind").selectOption("menu");
  await dialog.locator("#code").fill(code);
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await page.waitForURL(/\/admin\/liens\/[0-9a-f-]{36}$/);
  const linkId = page.url().split("/").pop()!;

  let res = await request.get(`/r/${code}`, { maxRedirects: 0 });
  expect(res.headers().location).toMatch(/\/m\/dar-yasmine$/);

  // Change the destination: the same printed code now goes elsewhere.
  await page.locator("#targetUrl").fill("https://example.com/e2e-promo");
  await page.getByRole("button", { name: "Enregistrer" }).first().click();
  await expect(page.getByText("Enregistré").first()).toBeVisible();
  res = await request.get(`/r/${code}`, { maxRedirects: 0 });
  expect(res.headers().location).toBe("https://example.com/e2e-promo");

  // QR downloads (authenticated as staff) decode to the short URL.
  const png = await page.request.get(`/api/qr/${linkId}?format=png&px=800&fg=065f46`);
  expect(png.headers()["content-type"]).toBe("image/png");
  const { data, info } = await sharp(await png.body()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data).toBe(`${baseURL}/r/${code}`);
  const pdf = await page.request.get(`/api/qr/${linkId}?format=pdf&size=40&bleed=3`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  expect((await page.request.get(`/api/qr/${linkId}?format=png&fg=ffffff&bg=000000`)).status()).toBe(400); // inverted colors refused

  // Scans are counted on the detail page.
  await page.reload();
  await expect(page.getByText("Scans au total")).toBeVisible();
});
