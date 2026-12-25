import {
  button,
  chooseFile,
  dialog,
  downloadFrom,
  enterKitchen,
  expect,
  leaveKitchen,
  openSection,
  openStudio,
  setNumber,
  startGame,
  startStory,
  storage,
  test,
} from "./support";

const STORY = "dinnerbits.save.";

test("custom games never touch the Story save", async ({ page }) => {
  await startStory(page);
  await leaveKitchen(page);
  const story = await storage(page, STORY);
  expect(Object.keys(story)).toContain("dinnerbits.save.auto.v1");

  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "4000");
  await button(page, "Start game").click();
  await startGame(page);
  await expect(page.getByLabel("4000 coins")).toBeVisible();
  await leaveKitchen(page);
  expect(await storage(page, STORY)).toEqual(story);

  await expect(button(page, /^Continue Day 1/)).toContainText("Story Kitchen");
  await button(page, /^Creative Kitchen/).click();
  await button(page, "Add River Salmon").or(button(page, /River Salmon/)).first().click();
  expect(await storage(page, STORY)).toEqual(story);
});

test("a custom game survives a reload and keeps its rules", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "4000");
  await openSection(page, /^Game Presets/);
  await page.getByRole("textbox", { name: "Profile name" }).fill("Rich Start");
  await button(page, "Start game").click();
  await startGame(page);
  await leaveKitchen(page);

  // Changing the profile afterwards does not change the game.
  await openStudio(page, /^Gameplay/);
  await page.getByRole("combobox", { name: "How time passes" }).selectOption("manual");
  await button(page, "Save profile").click();
  await page.reload();
  await button(page, /^Custom Games/).click();
  await button(page, "Continue Rich Start").click();
  await enterKitchen(page);
  await expect(button(page, /^Game speed/)).toBeVisible();

  // The player can adopt the new rules when they want to.
  await button(page, "Pause game").click();
  await button(page, "Rules of this game").click();
  const rules = dialog(page, "Rules of this game");
  await expect(rules.getByRole("row").filter({ hasText: "How time passes" })).toBeVisible();
  await button(rules, "Apply these changes").click();
  await expect(rules).toBeHidden();
  await button(page, "Resume Service").click();
  await expect(button(page, /^Let .* pass$/)).toBeVisible();
});

test("a deleted profile leaves its games playable", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "4000");
  await openSection(page, /^Game Presets/);
  await page.getByRole("textbox", { name: "Profile name" }).fill("Short Lived");
  await button(page, "Start game").click();
  await startGame(page);
  await leaveKitchen(page);
  await openStudio(page);
  await button(page, "Delete Short Lived").click();
  await button(dialog(page, "Delete this profile?"), "Delete").click();
  await button(page, "Main menu").click();
  await button(page, /^Custom Games/).click();
  await button(page, "Continue Short Lived").click();
  await enterKitchen(page);
  await expect(page.getByLabel("4000 coins")).toBeVisible();
  await button(page, "Pause game").click();
  await button(page, "Rules of this game").click();
  await expect(dialog(page, "Rules of this game")).toContainText("no longer stored on this device");
});

/** Fill what is left of the storage, down to the last kilobyte. */
const fillStorage = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (let size = 1 << 20; size >= 1 << 10; size /= 2) {
      try {
        for (let part = 0; ; part++) localStorage.setItem(`filler.${size}.${part}`, "x".repeat(size));
      } catch {
        // Full at this size, so continue with smaller pieces.
      }
    }
  });

test("earlier versions of profiles make room for a game", async ({ page }) => {
  await openStudio(page, /^Economy/);
  await setNumber(page, "Starting coins", "4000");
  await button(page, "Save profile").click();
  // As if the player had changed profile after profile until nothing more fits.
  const PROFILE = "dinnerbits.config.profile.";
  const HISTORY = "dinnerbits.config.history.";
  await expect.poll(async () => Object.keys(await storage(page, PROFILE)).length).toBe(1);
  await page.evaluate(
    ([profile, history]) => {
      const record = localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith(profile)) as string) as string;
      const { name, updatedAt, ruleset } = JSON.parse(record);
      const versions = JSON.stringify(Array(3).fill({ name, savedAt: updatedAt, ruleset }));
      try {
        for (let copy = 0; ; copy++) {
          localStorage.setItem(`${profile}copy_${copy}`, record);
          localStorage.setItem(`${history}copy_${copy}`, versions);
        }
      } catch {
        // No room for another one.
      }
    },
    [PROFILE, HISTORY],
  );
  await fillStorage(page);
  const versions = async () =>
    Object.values(await storage(page, HISTORY)).reduce((sum, text) => sum + JSON.parse(text).length, 0);
  const profiles = Object.keys(await storage(page, PROFILE));
  const before = await versions();
  expect(before).toBeGreaterThan(20);

  await button(page, "Start game").click();
  await startGame(page);
  await leaveKitchen(page);
  expect(Object.keys(await storage(page, "dinnerbits.custom.save."))).toHaveLength(1);
  expect(Object.keys(await storage(page, PROFILE))).toEqual(profiles);
  const after = await versions();
  expect(after).toBeLessThan(before);
  expect(after).toBeGreaterThan(before / 2);

  // Story Mode still finds its place.
  await startStory(page);
  await leaveKitchen(page);
  expect(Object.keys(await storage(page, STORY))).toContain("dinnerbits.save.auto.v1");
});

test("a game that cannot be saved is not lost silently", async ({ page }) => {
  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await startGame(page);
  await fillStorage(page);
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("dinnerbits.custom.")) localStorage.removeItem(key);
    localStorage.setItem("filler.rest", "x".repeat(60_000));
  });
  await button(page, "Pause game").click();
  await button(dialog(page, "Kitchen Paused"), "Main menu").click();
  await button(page, "Save & Leave").click();

  const unsaved = dialog(page, "This game could not be saved");
  await expect(unsaved).toContainText("Browser storage is full");
  const file = await downloadFrom(page, button(unsaved, "Export"));
  expect(JSON.parse(file.text)).toMatchObject({ format: "dinnerbits-custom-save", game: { day: 1 } });
  await button(unsaved, "Stay").click();
  await expect(button(page, "Resume Service")).toBeVisible();
  await button(dialog(page, "Kitchen Paused"), "Main menu").click();
  await button(page, "Save & Leave").click();
  await button(unsaved, "Leave without saving").click();
  await expect(button(page, /^Custom Games/)).toBeVisible();
});

test("an older tab does not overwrite a newer save", async ({ page, context }) => {
  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await startGame(page);
  const second = await context.newPage();
  await second.goto("/");
  await button(second, /^Custom Games/).click();
  await button(second, /^Continue /).click();
  await enterKitchen(second);
  await leaveKitchen(second);
  const newer = await storage(page, "dinnerbits.custom.save.");

  await page.bringToFront();
  await button(page, "Pause game").click();
  await button(dialog(page, "Kitchen Paused"), "Main menu").click();
  await button(page, "Save & Leave").click();
  await expect(dialog(page, "This game could not be saved")).toContainText("newer save from another tab");
  expect(await storage(page, "dinnerbits.custom.save.")).toEqual(newer);
});

test("custom games are exported and imported on their own", async ({ page }) => {
  await startStory(page);
  await leaveKitchen(page);
  const story = await storage(page, STORY);
  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await startGame(page);
  await leaveKitchen(page);
  await button(page, /^Custom Games/).click();
  const file = await downloadFrom(page, button(page, "Export"));

  await chooseFile(page, "Import a game", story["dinnerbits.save.auto.v1"]);
  await expect(page.getByText("This is not a custom game.", { exact: false })).toBeVisible();
  await chooseFile(page, "Import a game", file.text);
  await enterKitchen(page);
  await leaveKitchen(page);
  expect(Object.keys(await storage(page, "dinnerbits.custom.save."))).toHaveLength(2);
  expect(await storage(page, STORY)).toEqual(story);
});
