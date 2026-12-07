import { expect, test } from "@playwright/test";

/**
 * Visual regression on stable public pages (mobile viewport).
 * Baselines live in tests/e2e/visual.spec.ts-snapshots; refresh intentionally with:
 *   pnpm e2e --update-snapshots tests/e2e/visual.spec.ts
 */
const SHOTS = [
  ["home", "/"],
  ["menu-fr", "/m/cafe-el-medina"],
  ["menu-ar", "/m/cafe-el-medina/ar"],
  ["signin", "/connexion"],
] as const;

for (const [name, path] of SHOTS) {
  test(`visual: ${name}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, maxDiffPixelRatio: 0.02, animations: "disabled" });
  });
}

test("client errors are accepted by the reporting endpoint", async ({ request }) => {
  const ok = await request.post("/api/client-error", { data: { message: "e2e probe", path: "/x" } });
  expect(ok.status()).toBe(204);
  const big = await request.post("/api/client-error", { data: { message: "x".repeat(5000) } });
  expect(big.status()).toBe(413);
});
