import { button, chooseFile, dialog, downloadFrom, enterKitchen, expect, openSection, openStudio, setNumber, startGame, storage, test } from "./support";
import type { Page } from "@playwright/test";

const newEntry = async (page: Page, name: string) => {
  await page.getByRole("textbox", { name: /^Name of the new entry/ }).fill(name);
  await button(page, "Create").click();
  await expect(page.getByRole("textbox", { name: /^(Name|Title)$/ })).toHaveValue(name);
};

const searchMarket = async (page: Page, text: string) => {
  await button(page, /Market/).first().click();
  const market = page.getByRole("dialog");
  await market.getByRole("textbox", { name: "Search market ingredients" }).fill(text);
  return market;
};

test("a new ingredient can be designed and bought in a game", async ({ page }) => {
  await openStudio(page, /^Ingredients/);
  await newEntry(page, "Garden Mint");
  await setNumber(page, "Purchase price", "4");
  await setNumber(page, "Flavors: Bitter", "3");
  await page.getByRole("textbox", { name: "Description" }).fill("Cool leaves from the back yard.");
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText("Garden Mint");
  await button(page, "Start game").click();
  await startGame(page);

  const market = await searchMarket(page, "mint");
  await expect(market).toContainText("Garden Mint");
  const [save] = Object.values(await storage(page, "dinnerbits.custom.save."));
  expect(save).toContain('"garden_mint"');
});

test("Story Mode never shows custom content", async ({ page }) => {
  await openStudio(page, /^Ingredients/);
  await newEntry(page, "Garden Mint");
  await button(page, "Save profile").click();
  await button(page, "Main menu").click();
  await button(page, /^New Game/).click();
  await button(page, "Start Day One").click();
  await enterKitchen(page);
  const market = await searchMarket(page, "mint");
  await expect(market).not.toContainText("Garden Mint");
});

test("a new guest can be made from a template and taste a dish", async ({ page }) => {
  await openStudio(page, /^Customers/);
  await page.getByRole("listitem").getByRole("button", { name: /Mabel/ }).first().click();
  await button(page, "Duplicate").click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Tenzin");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Quiet Monk");
  await button(page, "Save profile").click();
  await expect(page.getByText("Ready to play")).toBeVisible();

  await openSection(page, /^Flavor Engine/);
  await page.getByRole("tab", { name: "Dish test" }).click();
  await button(page, "Add River Salmon").click();
  const guests = page.getByRole("region", { name: "Tasting guests" });
  await guests.getByRole("combobox", { name: "Invite a guest" }).selectOption({ label: "Tenzin" });
  await guests.getByRole("button", { name: /^Tenzin/ }).click();
  await expect(page.getByRole("region", { name: "Why Tenzin gave this score" })).toBeVisible();
});

test("pairings and flavor conflicts can be written and tried out", async ({ page }) => {
  await openStudio(page, /^Flavor Engine/);
  await page.getByRole("tab", { name: "Synergies" }).click();
  await newEntry(page, "Tropical Harmony");
  // Incomplete on purpose: it needs two ingredients.
  await expect(page.getByText(/^Errors: [1-9]/)).toBeVisible();
  const partners = page.getByRole("combobox", { name: "Add to Ingredients" });
  await partners.selectOption({ label: "Ripe Mango" });
  await partners.selectOption({ label: "Coconut Milk" });
  await setNumber(page, "Flavor changes: Sweet", "1");
  await setNumber(page, "Flavor changes: Umami", "1");
  await expect(page.getByText("Ready to play")).toBeVisible();

  await page.getByRole("tab", { name: "Conflicts" }).click();
  await newEntry(page, "Excessive Sweetness");
  await expect(page.getByRole("main")).toContainText("Excessive Sweetness");

  await page.getByRole("tab", { name: "Dish test" }).click();
  await button(page, "Add Ripe Mango").click();
  await button(page, "Add Coconut Milk").click();
  await expect(page.getByRole("main")).toContainText("Tropical Harmony");
});

test("ingredient collections can be added, exported, and imported", async ({ page }) => {
  await openStudio(page, /^Ingredients/);
  await page.getByRole("tab", { name: "Collections" }).click();
  await button(page.getByRole("region", { name: "Starter collections" }), "Tropical Ingredients").click();
  await expect(page.getByText("Tropical Ingredients added")).toBeVisible();
  const file = await downloadFrom(page, button(page, "Export Tropical Ingredients"));
  expect(JSON.parse(file.text)).toMatchObject({ format: "dinnerbits-collection" });

  await openSection(page, /^Game Presets/);
  await button(page, "Save profile").click();
  await button(page, "Edit DinnerBits Classic").click();
  await openSection(page, /^Ingredients/);
  await page.getByRole("tab", { name: "Collections" }).click();
  await chooseFile(page, "Import a collection", file.text);
  await expect(page.getByText("Tropical Ingredients added").first()).toBeVisible();
  await expect(page.getByText("Ready to play")).toBeVisible();
});

test("deleting something in use warns first and can be undone", async ({ page }) => {
  await openStudio(page, /^Ingredients/);
  await page.getByRole("searchbox", { name: "Search Ingredients" }).fill("lemon");
  await page.getByRole("listitem").getByRole("button", { name: /Sun Lemon/ }).click();
  await button(page, "Delete").click();
  const question = dialog(page, /^Delete Sun Lemon/);
  await expect(question).toContainText("still used by");
  await button(question, "Delete").click();
  await expect(button(page, "Bring back 1 deleted")).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Bring back 1 deleted")).toBeHidden();
});
