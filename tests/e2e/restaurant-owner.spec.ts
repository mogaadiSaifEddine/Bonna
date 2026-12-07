import { expect, test } from "@playwright/test";

/** A client who signs up by themselves can be made a restaurant's owner and then open it from their account. */
const ADMIN = { email: "admin@bonna.tn", password: process.env.SEED_PASSWORD ?? "Bonna2026!" };

test("self-signed-up client owns a restaurant created by an admin", async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const email = `owner-${stamp}@example.com`;
  const name = `Owner ${stamp}`;

  const clientCtx = await browser.newContext({ locale: "fr-FR" });
  const client = await clientCtx.newPage();
  await client.goto("/inscription");
  await client.fill("#name", name);
  await client.fill("#email", email);
  await client.fill("#password", "Motdepasse123");
  await client.getByRole("button", { name: "Créer mon compte" }).click();
  await client.waitForURL(/\/compte/);

  const adminCtx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const admin = await adminCtx.newPage();
  await admin.goto("/connexion");
  await admin.fill("#email", ADMIN.email);
  await admin.fill("#password", ADMIN.password);
  await admin.getByRole("button", { name: "Se connecter", exact: true }).click();
  await admin.waitForURL(/\/admin/);
  await admin.goto("/admin/restaurants");
  await admin.getByRole("button", { name: /Nouveau|Créer|Ajouter/ }).first().click();
  const dialog = admin.getByRole("dialog");
  await dialog.locator("#ownerUserId").selectOption({ label: new RegExp(email) as never }).catch(async () => {
    const value = await dialog.locator(`#ownerUserId option:has-text("${email}")`).getAttribute("value");
    await dialog.locator("#ownerUserId").selectOption(value!);
  });
  await dialog.locator("#name").fill(`Resto ${stamp}`);
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await admin.waitForURL(/\/admin\/restaurants\/[0-9a-f-]{36}/);
  const id = admin.url().split("/").pop()!.split("?")[0];

  await client.goto(`/compte/restaurants/${id}`);
  await expect(client.getByRole("heading", { name: `Resto ${stamp}` })).toBeVisible();
  await client.goto("/compte");
  await expect(client.getByText(`Resto ${stamp}`)).toBeVisible();

  await clientCtx.close();
  await adminCtx.close();
});
