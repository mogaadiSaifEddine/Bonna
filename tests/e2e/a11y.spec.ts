import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Serious/critical axe violations on the main public pages (WCAG A/AA). */
const PAGES = ["/", "/produits", "/connexion", "/inscription", "/panier", "/m/dar-yasmine", "/m/cafe-el-medina", "/ar", "/en"];

for (const path of PAGES) {
  test(`a11y: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}
