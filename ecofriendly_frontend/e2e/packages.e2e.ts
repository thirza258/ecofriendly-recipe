import type { Page } from "@playwright/test";
import { button, chooseFile, dialog, enterKitchen, expect, leaveKitchen, openStudio, startGame, storage, test } from "./support";

const mint = {
  id: "mint_test",
  name: "Garden Mint",
  description: "Cool and green.",
  category: "herbs",
  rarity: "common",
  unlockLevel: 1,
  shape: "leaf",
  colors: ["#4caf50", "#81c784", "#2e7d32", "#a5d6a7"],
  flavors: { salty: 0, sweet: 1, sour: 0, spicy: 0, bitter: 2, umami: 0 },
  cost: 3,
};

const bundle = (files: Record<string, unknown>, fields: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: "dinnerbits-package",
    schemaVersion: 1,
    manifest: { id: "garden-pack", name: "Garden Pack", version: "1.0.0", author: "Rosa", ...fields },
    files,
  });

const openPackages = async (page: Page) => {
  await openStudio(page, /^Advanced/);
  await page.getByRole("tab", { name: "Content packages" }).click();
};

test("a package adds content to new games, which keep it without the package", async ({ page }) => {
  await openPackages(page);
  await chooseFile(page, "Import a file", bundle({ "ingredients/ingredients.json": [mint] }));
  await button(page, "Install").click();
  await expect(button(page, "Details of Garden Pack")).toBeVisible();

  await button(page, "Start game").click();
  await expect(dialog(page, "Start a custom game")).toContainText("Garden Pack 1.0.0");
  await startGame(page);
  await button(page, /Market/).first().click();
  await page.getByRole("textbox", { name: "Search market ingredients" }).fill("mint");
  await expect(page.getByRole("dialog")).toContainText("Garden Mint");
  await page.keyboard.press("Escape");
  await leaveKitchen(page);

  // Removing the package leaves the running game complete.
  await openPackages(page);
  await button(page, "Details of Garden Pack").click();
  await button(page, "Remove").click();
  await button(dialog(page, "Remove this package?"), "Remove").click();
  expect(Object.keys(await storage(page, "dinnerbits.package."))).toHaveLength(0);
  await button(page, "Main menu").click();
  await button(page, /^Custom Games/).click();
  await button(page, /^Continue /).click();
  await enterKitchen(page);
  await button(page, /Market/).first().click();
  await page.getByRole("textbox", { name: "Search market ingredients" }).fill("mint");
  await expect(page.getByRole("dialog")).toContainText("Garden Mint");
});

test("broken packages are refused, and faulty ones cannot break a start", async ({ page }) => {
  await openPackages(page);
  await chooseFile(page, "Import a file", bundle({}, { id: "__proto__" }));
  await expect(page.getByText("Import failed")).toBeVisible();

  await chooseFile(page, "Import a file", bundle({ "ingredients/ingredients.json": [{ ...mint, category: "stardust" }], "scripts/run.js": "alert(1)" }));
  const install = page.getByRole("dialog");
  await expect(install).toContainText("Ingredients › Garden Mint › Category");
  await expect(install).toContainText("scripts/run.js");
  await button(install, "Install").click();
  await expect(page.getByText("New games cannot start with these packages")).toBeVisible();

  await button(page, "Start game").click();
  const start = dialog(page, "Start a custom game");
  await expect(button(start, "Start game")).toBeDisabled();
  await start.getByRole("switch", { name: "Use content packages" }).click();
  await expect(button(start, "Start game")).toBeEnabled();
});
