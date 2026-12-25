import {
  button,
  chooseFile,
  dialog,
  downloadFrom,
  expect,
  openSection,
  openStudio,
  search,
  setNumber,
  storage,
  test,
} from "./support";

const PROFILES = "dinnerbits.config.profile.";

test("every section opens and explains itself", async ({ page }) => {
  await openStudio(page);
  const sections = page.getByRole("navigation", { name: "Sections" }).getByRole("button");
  const names = await sections.allInnerTexts();
  expect(names.map((name) => name.trim())).toEqual([
    "Game Presets",
    "Gameplay",
    "Restaurant",
    "Cooking Mechanics",
    "Flavor Engine",
    "Ingredients",
    "Customers",
    "Economy",
    "Progression",
    "Events",
    "Environment",
    "Visuals",
    "Audio",
    "Accessibility",
    "Advanced",
    "Favorites",
    "Compare",
    "Validation",
    "Simulation",
  ]);
  for (const name of names) {
    await sections.filter({ hasText: name.trim() }).first().click();
    await expect(page.getByRole("main").getByRole("heading", { level: 2 }).first()).toContainText(name.trim());
  }
});

test("editing a preset continues in a copy that can be saved, undone, and reset", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "1240");
  await expect(page.getByRole("status").filter({ hasText: "official preset and stays as it is" })).toBeVisible();
  await expect(page.getByText("(not saved)")).toBeVisible();

  await button(page, "Undo").click();
  await expect(page.getByRole("textbox", { name: "Starting coins" })).toHaveValue("500");
  await button(page, "Redo").click();
  await expect(page.getByRole("textbox", { name: "Starting coins" })).toHaveValue("1240");

  await button(page, "Save profile").click();
  await expect(page.getByText("(not saved)")).toBeHidden();
  expect(Object.keys(await storage(page, PROFILES))).toHaveLength(1);

  await openSection(page, /^Compare/);
  const row = page.getByRole("row").filter({ hasText: "Starting coins" });
  await expect(row).toContainText("1240 coins");
  await expect(row).toContainText("+740");
  await button(row, "Reset").click();
  await expect(page.getByText("Changes: 0")).toBeVisible();
});

test("saving with the keyboard includes the number that is being typed", async ({ page }) => {
  await openStudio(page, /^Economy/);
  const coins = page.getByRole("textbox", { name: "Starting coins" });
  await coins.fill("1500");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("(not saved)")).toBeHidden();
  await expect(coins).toBeFocused();
  const [saved] = Object.values(await storage(page, PROFILES));
  expect(JSON.parse(saved).ruleset.params.economy.startingCoins).toBe(1500);
});

test("profiles can be renamed, duplicated, made the default, and deleted", async ({ page }) => {
  await openStudio(page);
  await button(page, "Duplicate Hardcore Restaurant").click();
  await page.getByRole("textbox", { name: "Profile name" }).fill("Late Shift");
  await button(page, "Save profile").click();
  const own = page.getByRole("region", { name: "Your profiles" });
  await expect(own.getByRole("heading", { name: "Late Shift" })).toBeVisible();

  await button(own, "Use Late Shift for new custom games").click();
  await button(own, "Duplicate Late Shift").click();
  await expect(own.getByRole("listitem")).toHaveCount(2);
  await button(own, "Delete Late Shift").click();
  await button(dialog(page, "Delete this profile?"), "Delete").click();
  await expect(own.getByRole("listitem")).toHaveCount(1);
  await expect(own.getByRole("heading", { name: "Late Shift copy" })).toBeVisible();
  expect(Object.keys(await storage(page, PROFILES))).toHaveLength(1);
});

test("an earlier version can be restored", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "700");
  await button(page, "Save profile").click();
  await setNumber(page, "Starting coins", "900");
  await button(page, "Save profile").click();
  await openSection(page, /^Game Presets/);
  await button(page, "Restore").first().click();
  await openSection(page, /^Economy/);
  await expect(page.getByRole("textbox", { name: "Starting coins" })).toHaveValue("700");
});

test("leaving with unsaved changes asks first", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "700");
  await button(page, "Main menu").click();
  const question = dialog(page, "Save your changes?");
  await button(question, "Cancel").click();
  await expect(page.getByText("(not saved)")).toBeVisible();
  await button(page, "Main menu").click();
  await button(question, "Discard").click();
  await expect(button(page, /^New Game/)).toBeVisible();
});

test("detail levels, search, and favorites lead to a setting", async ({ page }) => {
  await openStudio(page, /^Cooking/);
  const settings = page.getByRole("main").locator("[data-path]");
  const detail = page.getByRole("group", { name: "Detail" });
  await button(detail, "Basic").click();
  const basic = await settings.count();
  await button(detail, "Advanced").click();
  const advanced = await settings.count();
  await button(detail, "Expert").click();
  const expert = await settings.count();
  expect(basic).toBeGreaterThan(0);
  expect(advanced).toBeGreaterThan(basic);
  expect(expert).toBeGreaterThan(advanced);

  // The slash key jumps to the search field.
  await page.getByRole("heading", { name: "Configuration Studio" }).click();
  await page.keyboard.press("/");
  await page.keyboard.type("guest patience");
  await button(page, "Add Guest patience to favorites").click();
  await search(page, "");
  await openSection(page, /^Favorites/);
  await expect(page.getByRole("slider", { name: "Guest patience", exact: true })).toBeVisible();
  await page.reload();
  await openStudio(page, /^Favorites/);
  await expect(page.getByRole("slider", { name: "Guest patience", exact: true })).toBeVisible();
});

test("the preview shows what a change means in play", async ({ page }) => {
  await openStudio(page, /^Gameplay/);
  await search(page, "guest patience");
  const slider = page.getByRole("slider", { name: "Guest patience", exact: true });
  await slider.focus();
  await page.keyboard.press("Home");
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByRole("heading", { name: "Guest patience" })).toBeVisible();
  await expect(preview).toContainText("×0.25");
  const row = preview.getByRole("row").filter({ hasText: "Brother Anselm" });
  await expect(row).toContainText("2.5 min");
  await expect(row).toContainText("38 s");
});

test("problems block the start and lead to the setting", async ({ page }) => {
  await openStudio(page, /^Gameplay/);
  await search(page, "opening time");
  await page.getByRole("slider", { name: "Opening time" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByText(/^Errors: [1-9]/)).toBeVisible();
  await button(page, "Start game").click();
  await expect(page.getByRole("heading", { name: "Validation" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page, "Go to setting").first().click();
  await expect(page.locator("main :focus")).toBeVisible();
});

test("a profile survives export and import", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "770");
  await openSection(page, /^Game Presets/);
  await page.getByRole("textbox", { name: "Profile name" }).fill("Shared Rules");
  await button(page, "Save profile").click();
  const file = await downloadFrom(page, button(page, "Export Shared Rules"));
  expect(file.name).toBe("dinnerbits-profile-Shared-Rules.json");

  const before = await storage(page, PROFILES);
  await chooseFile(page, "Import a profile", '{"format":"something else"}');
  await expect(page.getByText("Import failed")).toBeVisible();
  expect(await storage(page, PROFILES)).toEqual(before);

  await chooseFile(page, "Import a profile", file.text);
  await expect(page.getByText("Profile imported")).toBeVisible();
  const after = await storage(page, PROFILES);
  expect(Object.keys(after)).toHaveLength(2);
  for (const [key, value] of Object.entries(before)) expect(after[key]).toBe(value);
  await openSection(page, /^Economy/);
  await expect(page.getByRole("textbox", { name: "Starting coins" })).toHaveValue("770");
});

test("the simulation compares the rules with the original", async ({ page }) => {
  await openStudio(page, /^Simulation/);
  await page.getByRole("combobox", { name: "Length" }).selectOption("7");
  await button(page, "Run simulation").click();
  await expect(page.getByText("7 days played with seed 1.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("table", { name: "On average" }).or(page.getByRole("heading", { name: "On average" })).first()).toBeVisible();
});
