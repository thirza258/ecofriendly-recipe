import { readFile } from "node:fs/promises";
import { expect, test as base, type Download, type Locator, type Page } from "@playwright/test";

/**
 * Every test starts on the main menu of a new player and fails on any script error.
 *
 * Star guests look in when they like and take the whole screen. They are sent
 * away unless a test says `test.use({ stars: true })`. `expected` matches the
 * console errors that a test causes on purpose.
 */
export const test = base.extend<{ page: Page; stars: boolean; expected: RegExp | null }>({
  stars: [false, { option: true }],
  expected: [null, { option: true }],
  page: async ({ page, stars, expected }, run) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !expected?.test(message.text())) problems.push(message.text());
    });
    if (!stars) await page.addLocatorHandler(starScene(page), sendAway);
    await page.goto("/");
    await run(page);
    expect(problems).toEqual([]);
  },
});
export { expect };

export const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole("button", { name, exact: typeof name === "string" });

export const dialog = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });

export const starScene = (page: Page) => dialog(page, /^Star guest: /);

/** Hear out a star guest up to the next question or to the end of the scene. */
export async function skipLines(scene: Locator): Promise<void> {
  const skip = button(scene, "Skip");
  if (await skip.isVisible()) await skip.click();
}

async function sendAway(scene: Locator): Promise<void> {
  await skipLines(scene);
  await button(scene, "Not today").click();
  await skipLines(scene);
  await button(scene, "Next").click();
}

/** Open a Studio section or page from the navigation on the left. */
export async function openSection(page: Page, name: RegExp): Promise<void> {
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name }).click();
}

export async function openStudio(page: Page, section?: RegExp): Promise<void> {
  await button(page, /^Configuration Studio/).click();
  await expect(page.getByRole("heading", { name: "Configuration Studio" })).toBeVisible();
  if (section) await openSection(page, section);
}

/** Type a value into the exact number field of a setting. */
export async function setNumber(page: Page, name: string, value: string): Promise<void> {
  const field = page
    .getByRole("textbox", { name: `${name}, exact value`, exact: true })
    .or(page.getByRole("textbox", { name, exact: true }));
  await field.fill(value);
  await field.press("Enter");
}

export async function search(page: Page, text: string): Promise<void> {
  await page.getByRole("searchbox", { name: "Search all settings" }).fill(text);
}

export const storage = (page: Page, prefix: string): Promise<Record<string, string>> =>
  page.evaluate(
    (start) => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith(start))),
    prefix,
  ) as Promise<Record<string, string>>;

/** Choose a file for a button that opens a file dialog. */
export async function chooseFile(page: Page, name: string, text: string): Promise<void> {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, name).click()]);
  await chooser.setFiles({ name: "file.json", mimeType: "application/json", buffer: Buffer.from(text) });
}

export async function downloadFrom(page: Page, trigger: Locator): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([page.waitForEvent("download") as Promise<Download>, trigger.click()]);
  return { name: download.suggestedFilename(), text: await readFile(await download.path(), "utf8") };
}

/** Open a new restaurant in Story Mode. */
export async function startStory(page: Page): Promise<void> {
  await button(page, /^New Game/).click();
  await page.getByRole("textbox", { name: "Restaurant name" }).fill("Story Kitchen");
  await button(page, "Start Day One").click();
  await enterKitchen(page);
}

/** Confirm the start dialog and enter the kitchen. */
export async function startGame(page: Page): Promise<void> {
  await button(dialog(page, "Start a custom game"), "Start game").click();
  await enterKitchen(page);
}

/** Read the morning news, which also greets a game that is continued in the first hour. */
export async function enterKitchen(page: Page): Promise<void> {
  await button(page, "Open the doors").click();
  await expect(button(page, "Pause game")).toBeVisible();
}

/** Let the clock run three times as fast, so that dishes are done sooner. */
export async function fullSpeed(page: Page): Promise<void> {
  const speed = button(page, /^Game speed/);
  while (!(await speed.getAttribute("aria-label"))?.startsWith("Game speed 3")) await speed.click();
}

export async function leaveKitchen(page: Page): Promise<void> {
  await button(page, "Pause game").click();
  await button(dialog(page, "Kitchen Paused"), "Main menu").click();
  await button(page, "Save & Leave").click();
  await expect(button(page, /^Configuration Studio/)).toBeVisible();
}
