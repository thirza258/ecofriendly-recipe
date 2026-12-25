import { expect, test, type Page } from "@playwright/test";
import { button, enterKitchen, startGame } from "./support";

// These tests do not use the shared fixture: it fails on every request that the browser
// reports as failed, and here requests fail on purpose.

const loaded = (page: Page, part: string) =>
  page.evaluate(
    (name) => performance.getEntriesByType("resource").some((entry) => entry.name.includes(`/assets/${name}-`)),
    part,
  );

test("everything stays available when the connection is lost after the start", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("requestfailed", (request) => {
    // Music and extra letters of the web fonts are fetched when they are needed. The game does without them.
    if (!/\.(mp3|woff2)$/.test(request.url())) problems.push(request.url());
  });
  await page.goto("/");

  // The parts nobody has opened yet arrive in the background.
  const parts = ["ConfigurationStudio", "ScenarioCreator", "CustomGames", "LaboratoryPanel", "RunResultModal", "RunPanel", "GuestsPanel", "FinancePanel", "RulesDialog"];
  for (const part of parts) await expect.poll(() => loaded(page, part), { message: part }).toBe(true);
  await context.setOffline(true);

  await button(page, /^Configuration Studio/).click();
  await expect(page.getByRole("heading", { name: "Configuration Studio" })).toBeVisible();
  await button(page, "Main menu").click();
  await button(page, /^Scenarios/).click();
  await expect(page.getByText("The Impossible Restaurant").first()).toBeVisible();
  await button(page, "Main menu").click();
  await button(page, /^Creative Kitchen/).click();
  await button(page, "Laboratory").click();
  await expect(page.getByRole("region", { name: "Ingredients" })).toBeVisible();
  await button(page, "Main menu").click();

  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await startGame(page);
  await page.getByRole("tab", { name: "This game" }).click();
  await expect(page.getByRole("heading", { name: "Today's conditions" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("a part that cannot be loaded says so and can be tried again", async ({ page }) => {
  await page.route("**/assets/ConfigurationStudio-*.js", (route) => route.abort());
  await page.goto("/");
  await button(page, /^Configuration Studio/).click();
  const problem = page.getByRole("alert");
  await expect(problem).toContainText("could not be loaded");
  await button(problem, "Main menu").click();

  // The rest of the game does not care.
  await button(page, /^New Game/).click();
  await button(page, "Start Day One").click();
  await enterKitchen(page);
  await page.goto("/");

  await button(page, /^Configuration Studio/).click();
  await expect(problem).toBeVisible();
  await page.unroute("**/assets/ConfigurationStudio-*.js");
  await button(problem, "Try again").click();
  await expect(page.getByRole("heading", { name: "Configuration Studio" })).toBeVisible();
});

test("a dialog that cannot be loaded can be closed", async ({ page }) => {
  await page.route("**/assets/RulesDialog-*.js", (route) => route.abort());
  await page.goto("/");
  await button(page, /^Custom Games/).click();
  await button(page, "Set up game").click();
  await startGame(page);
  await button(page, "Pause game").click();
  await button(page, "Rules of this game").click();
  const problem = page.getByRole("alert").filter({ hasText: "could not be loaded" });
  await button(problem, "Close").click();
  await expect(problem).toBeHidden();
  await expect(button(page, "Rules of this game")).toBeVisible();
});
