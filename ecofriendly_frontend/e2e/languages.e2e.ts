import type { Page } from "@playwright/test";
import { expect, test } from "./support";

const NATIVE = /[぀-ヿ一-鿿]/;

const chooseLanguage = (page: Page, code: string) => page.getByRole("combobox").first().selectOption(code);

/** The files with the texts of the editors, one for each language. */
const DICTIONARY = /\/assets\/(es|id|ja|zh|hi)-[^/]+\.js$/;

test("the editors speak the chosen language and follow a change", async ({ page }) => {
  await chooseLanguage(page, "es");
  await page.getByRole("button", { name: /^Estudio de configuración/ }).click();
  await expect(page.getByRole("heading", { name: "Estudio de configuración" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save profile" })).toHaveCount(0);

  // Accessibility holds the language of the interface. Changing it stays on the page.
  const sections = page.getByRole("navigation").first().getByRole("button");
  await sections.nth(13).click();
  const title = page.getByRole("main").getByRole("heading", { level: 2 }).first();
  await expect(title).not.toHaveText(NATIVE);
  await page.getByRole("main").getByRole("combobox", { name: "Idioma" }).selectOption("ja");
  await expect(page.getByRole("heading", { name: "設定スタジオ" })).toBeVisible();
  await expect(title).toHaveText(NATIVE);

  // No section, tab, or group title is left in another language.
  const count = await sections.count();
  for (let index = 0; index < count; index++) {
    await expect(sections.nth(index)).toHaveText(NATIVE);
    await sections.nth(index).click();
    for (const heading of await page.getByRole("main").getByRole("heading").all()) {
      await expect(heading).toHaveText(NATIVE);
    }
  }
});

test("only the parts that need the larger dictionary wait for it", async ({ page }) => {
  const requested: string[] = [];
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(DICTIONARY, async (route) => {
    requested.push(DICTIONARY.exec(route.request().url())?.[1] ?? "");
    await arrived;
    await route.continue();
  });

  await chooseLanguage(page, "zh");
  await page.getByRole("button", { name: /^创意厨房/ }).click();
  await expect(page.getByRole("button", { name: "沙盒", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "实验室", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "载入中…" })).toBeVisible();

  arrive();
  await expect(page.getByRole("region", { name: "食材", exact: true })).toBeVisible();
  // Nobody downloads the other languages.
  expect(requested).toEqual(["zh"]);
});
