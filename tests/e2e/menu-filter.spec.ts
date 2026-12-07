import { expect, test } from "@playwright/test";

test("public menu search filters dishes and sections", async ({ page }) => {
  await page.goto("/m/dar-yasmine");
  const items = page.locator("li[data-search]");
  const total = await items.count();
  expect(total).toBeGreaterThan(1);
  const first = (await items.first().getAttribute("data-search"))!.split(" ")[0];
  await page.getByRole("searchbox").fill(first);
  await expect.poll(() => items.locator("visible=true").count()).toBeLessThanOrEqual(total);
  await expect(items.first()).toBeVisible();
  await page.getByRole("searchbox").fill("zzzz-no-such-dish");
  await expect(items.locator("visible=true")).toHaveCount(0);
  await expect(page.getByText(/Aucun résultat|No results/)).toBeVisible();
});
