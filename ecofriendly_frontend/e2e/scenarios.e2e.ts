import type { Page } from "@playwright/test";
import {
  button,
  chooseFile,
  dialog,
  downloadFrom,
  enterKitchen,
  expect,
  openSection,
  setNumber,
  startGame,
  storage,
  test,
} from "./support";

const SCENARIOS = "dinnerbits.scenario.";
const openScenarios = (page: Page) => button(page, /^Scenarios/).click();

/** A scenario that is won with the first dish, on a clock the test controls. */
async function buildQuickScenario(page: Page): Promise<void> {
  await openScenarios(page);
  await button(page, "New scenario").click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("First Plate");
  await openSection(page, /^Goals/);
  const goals = page.getByRole("region", { name: "Goals", exact: true });
  await button(goals, "Add goal").click();
  await goals.getByRole("combobox", { name: "Kind of goal" }).selectOption("serve");
  await setNumber(page, "Amount", "1");
  await openSection(page, /^Gameplay/);
  await page.getByRole("combobox", { name: "How time passes" }).selectOption("manual");
  await button(page, "Save").click();
}

/** Serve one dish to the first guest, moving the clock by hand. */
async function serveOneDish(page: Page): Promise<void> {
  const pass = button(page, /^Let .* pass$/);
  const seats = page.locator("[data-seat][aria-pressed]");
  for (let turn = 0; turn < 40 && (await seats.count()) === 0; turn++) await pass.click();
  await seats.first().click();
  await button(page, "Cook order").click();
  await button(page, /^Add .* to the active pot$/).first().click();
  await button(page, "Cook").click();
  const serve = button(page, /^Serve to /);
  for (let turn = 0; turn < 20 && (await serve.count()) === 0; turn++) await pass.click();
  await serve.first().click();
}

test("a scenario is built, played, and won", async ({ page }) => {
  await buildQuickScenario(page);
  await button(page, "Play").click();
  const start = dialog(page, "Start a custom game");
  await expect(start).toContainText("Serve 1 guest");
  await startGame(page);
  await expect(page.getByText("First Plate").first()).toBeVisible();
  await serveOneDish(page);

  const result = dialog(page, "Scenario won");
  await expect(result).toBeVisible();
  await button(result, "Play again").click();
  await enterKitchen(page);
  await expect(result).toBeHidden();
  expect(Object.keys(await storage(page, "dinnerbits.custom.save."))).toHaveLength(1);

  await serveOneDish(page);
  await button(result, "Keep playing without goals").click();
  await expect(result).toBeHidden();
  await expect(button(page, "Pause game")).toBeVisible();
});

test("a template stays as it is when it is edited", async ({ page }) => {
  await openScenarios(page);
  await button(page, "Edit Small Family Restaurant").click();
  await openSection(page, /^First morning/);
  await setNumber(page, "Starting coins", "50");
  await expect(page.getByRole("status").filter({ hasText: "Small Family Restaurant stays as it is" })).toBeVisible();
  await button(page, "Save").click();
  await button(page, "All scenarios").click();
  const own = page.getByRole("region", { name: "Your scenarios" });
  await expect(own.getByRole("heading", { name: "Small Family Restaurant copy" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Templates" }).getByRole("listitem")).toHaveCount(11);
  expect(Object.keys(await storage(page, SCENARIOS))).toHaveLength(1);
});

test("impossible goals are reported next to the goal", async ({ page }) => {
  await openScenarios(page);
  await button(page, "New scenario").click();
  await openSection(page, /^Goals/);
  await button(page, "Add goal").click();
  await page.getByRole("combobox", { name: "Kind of goal" }).selectOption("guest");
  await expect(page.getByRole("alert")).toContainText("Choose a guest for this goal.");
  await expect(page.getByText("Errors: 1")).toBeVisible();
  await button(page, "Play").click();
  await expect(page.getByRole("heading", { name: "Validation" })).toBeVisible();
  await button(page, "Go to setting").click();
  await page.getByRole("combobox", { name: "Guest" }).selectOption({ label: "Mabel" });
  await expect(page.getByText("Ready to play")).toBeVisible();
});

test("a scenario that cannot be won does not start", async ({ page }) => {
  await openScenarios(page);
  await button(page, "New scenario").click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("No Way");
  await openSection(page, /^Goals/);
  await button(page, "Add goal").click();
  await page.getByRole("combobox", { name: "Kind of goal" }).selectOption("guest");
  await button(page, "Save").click();
  await button(page, "All scenarios").click();
  await button(page, "Play No Way").click();
  const start = dialog(page, "Start a custom game");
  await expect(start.getByRole("alert")).toContainText("Goals: Choose a guest for this goal.");
  await expect(button(start, "Start game")).toBeDisabled();
});

test("scenarios are shared as files", async ({ page }) => {
  await openScenarios(page);
  const file = await downloadFrom(page, button(page, "Export The Impossible Restaurant"));
  const content = JSON.parse(file.text);
  expect(content).toMatchObject({ format: "dinnerbits-scenario", schemaVersion: 1 });

  await chooseFile(page, "Import", JSON.stringify({ ...content, schemaVersion: 99 }));
  await expect(page.getByText("Import failed")).toBeVisible();
  expect(Object.keys(await storage(page, SCENARIOS))).toHaveLength(0);

  await chooseFile(page, "Import", JSON.stringify({ ...content, name: "<img src=x onerror=alert(1)>" }));
  await expect(page.getByText("Scenario imported")).toBeVisible();
  await expect(page.getByRole("heading", { name: "<img src=x onerror=alert(1)>" })).toBeVisible();
  expect(Object.keys(await storage(page, SCENARIOS))).toHaveLength(1);
});

test("the automatic cook tests a scenario", async ({ page }) => {
  await openScenarios(page);
  await button(page, "Edit Dessert Shop").click();
  await button(page, "Test").click();
  await page.getByRole("combobox", { name: "Length" }).selectOption("7");
  await button(page, "Run simulation").click();
  await expect(page.getByText(/days played with seed 1\./)).toBeVisible({ timeout: 20_000 });
});
