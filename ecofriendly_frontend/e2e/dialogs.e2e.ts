import type { Page } from "@playwright/test";
import { button, dialog, enterKitchen, expect, leaveKitchen, openStudio, test } from "./support";

const focusIsIn = (page: Page, name: string) =>
  page.evaluate((title) => document.activeElement?.closest('[role="dialog"]')?.getAttribute("aria-label") === title, name);

test("Escape pauses the kitchen and closes one dialog at a time", async ({ page }) => {
  await button(page, /^New Game/).click();
  await button(page, "Start Day One").click();
  await enterKitchen(page);
  const paused = dialog(page, "Kitchen Paused");

  await page.keyboard.press("Escape");
  await expect(paused).toBeVisible();
  const clock = page.getByRole("banner").or(page.locator("header")).first();
  const before = await clock.innerText();
  await page.waitForTimeout(1500);
  expect(await clock.innerText()).toBe(before);

  await button(paused, "How to play").click();
  await expect(page.getByRole("dialog")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(paused).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Pause game")).toBeVisible();
});

test("a dialog takes the focus, keeps it, and gives it back", async ({ page }) => {
  await openStudio(page);
  await button(page, "Duplicate Cozy Experience").click();
  const remove = button(page, "Delete Cozy Experience copy");
  await remove.focus();
  await page.keyboard.press("Enter");

  const title = "Delete this profile?";
  await expect(dialog(page, title)).toBeVisible();
  expect(await focusIsIn(page, title)).toBe(true);
  for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    expect(await focusIsIn(page, title), key).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog(page, title)).toBeHidden();
  await expect(remove).toBeFocused();
});

test("loading a backup asks first and can be taken back", async ({ page }) => {
  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await dialog(page, "Start a custom game").getByRole("textbox", { name: "Name of this game" }).fill("Two Days");
  await button(dialog(page, "Start a custom game"), "Start game").click();
  await enterKitchen(page);
  await button(page, "Close Day").click();
  // The game only asks when a guest is already waiting.
  const sure = button(page, "Close the Day");
  const next = button(page, "Open Day 2");
  await expect(sure.or(next)).toBeVisible();
  if (await sure.isVisible()) await sure.click();
  await next.click();
  await expect(next).toBeHidden();
  // Not every morning brings news.
  const news = button(page, "Open the doors");
  if (await news.isVisible()) await news.click();
  await leaveKitchen(page);

  await button(page, /^Custom Games/).click();
  const games = page.getByRole("listitem").filter({ hasText: "Two Days" });
  await expect(games).toContainText("Day 2");
  await button(page, "Load the backup of Two Days").click();
  const question = dialog(page, "Load the backup of Two Days");
  await expect(question).toContainText("The current save becomes the backup.");
  await button(question, "Cancel").click();
  await expect(games).toContainText("Day 2");

  await button(page, "Load the backup of Two Days").click();
  await button(question, "Load backup").click();
  await expect(page).toHaveTitle(/Day 1/);
});
