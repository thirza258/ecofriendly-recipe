import { devices, type Page } from "@playwright/test";
import { button, expect, openSection, openStudio, startGame, test } from "./support";

const { defaultBrowserType: _browser, ...phone } = devices["Pixel 7"];
void _browser;
test.use(phone);

/** Nothing may be wider than the screen, except areas that scroll on their own. */
async function expectToFit(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("the Studio switches between editor and preview on a phone", async ({ page }) => {
  await openStudio(page);
  await expectToFit(page);
  for (const section of [/^Gameplay/, /^Ingredients/, /^Customers/, /^Events/, /^Advanced/, /^Compare/, /^Simulation/]) {
    await openSection(page, section);
    await expectToFit(page);
  }
  await openSection(page, /^Gameplay/);
  await button(page, "Preview").tap();
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText("Estimated challenge");
  await expect(page.getByRole("main")).toBeHidden();
  await expectToFit(page);
  await button(page, "Back to settings").tap();
  await expect(page.getByRole("main")).toBeVisible();
});

test("scenarios, custom games, and the laboratory fit on a phone", async ({ page }) => {
  await button(page, /^Scenarios/).tap();
  await expect(page.getByRole("region", { name: "Templates" })).toBeVisible();
  await expectToFit(page);
  await button(page, "Edit Dessert Shop").tap();
  await openSection(page, /^Goals/);
  await expectToFit(page);
  await button(page, "All scenarios").tap();
  await button(page, "Main menu").tap();

  await button(page, /^Creative Kitchen/).tap();
  await button(page, "Laboratory").tap();
  await button(page, "Add Sun Lemon").tap();
  await expect(page.getByRole("region", { name: "Tasting guests" })).toBeVisible();
  await expectToFit(page);
});

test("a custom game can be started and read on a phone", async ({ page }) => {
  await button(page, /^Custom Games/).tap();
  await expectToFit(page);
  await button(page, "Set up game").tap();
  await startGame(page);
  const panes = page.getByRole("navigation", { name: "Game panes" });
  for (const pane of await panes.getByRole("button").all()) {
    await pane.tap();
    await expectToFit(page);
  }
  await expect(page.getByRole("tab", { name: "This game" })).toBeVisible();
});
