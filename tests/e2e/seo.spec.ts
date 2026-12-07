import { expect, test } from "@playwright/test";

test("robots and sitemap", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/produits/");
  expect(sitemap).toContain("/m/cafe-el-medina");
  expect(sitemap).toContain('hreflang="ar"');
});

test("home has canonical, hreflang, share image and JSON-LD", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
  expect(ld["@graph"].map((n: { "@type": string }) => n["@type"])).toEqual(expect.arrayContaining(["LocalBusiness", "FAQPage"]));
});

test("product page has Product JSON-LD", async ({ page }) => {
  await page.goto("/produits/menu-imprime");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
  const product = ld["@graph"].find((n: { "@type": string }) => n["@type"] === "Product");
  expect(product.offers.priceCurrency).toBe("TND");
});

test("share image renders", async ({ request }) => {
  const r = await request.get("/opengraph-image");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("image/png");
});

test("landing pages render in every language with FAQ JSON-LD", async ({ page, request }) => {
  for (const [path, h1] of [
    ["/solutions/menu-digital-qr", /menu digital/i],
    ["/en/solutions/nfc-avis-google", /Google review/i],
    ["/ar/solutions/qr-code-dynamique", /QR/],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("h1")).toContainText(h1);
    await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveCount(1);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
    expect(ld["@graph"].map((n: { "@type": string }) => n["@type"])).toContain("FAQPage");
  }
  expect((await request.get("/solutions/unknown")).status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/solutions/menu-digital-qr");
});
