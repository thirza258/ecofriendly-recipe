import type { Page } from "@playwright/test";
import {
  button,
  enterKitchen,
  expect,
  fullSpeed,
  leaveKitchen,
  openSection,
  openStudio,
  setNumber,
  skipLines,
  starScene,
  startGame,
  storage,
  test,
} from "./support";

test.use({ stars: true });

const SAVE = "dinnerbits.save.auto.v1";

const startStory = async (page: Page) => {
  await button(page, /^New Game/).click();
  await button(page, "Start Day One").click();
  await enterKitchen(page);
};

/** A Story game in which the loud chef has just come through the door. */
async function meetStar(page: Page): Promise<void> {
  await startStory(page);
  await leaveKitchen(page);
  // The game saves once more when the page closes, so the star joins when it opens again.
  await page.addInitScript((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    if (save.game.stories) return;
    const open = { scene: "gordo_eggs", stage: "offer", need: 70, stake: 78 };
    save.game.stories = { seen: ["gordo_eggs"], met: {}, day: 1, used: 0, open };
    localStorage.setItem(key, JSON.stringify(save));
  }, SAVE);
  await continueStory(page);
}

async function continueStory(page: Page): Promise<void> {
  await page.reload();
  await button(page, /^Continue/).click();
  await enterKitchen(page);
  await expect(starScene(page)).toBeVisible();
}

const dining = (page: Page) => page.getByRole("region", { name: "Dining room" });
const station = (page: Page) => page.getByRole("region", { name: "Cooking station" });

test("a star guest steps in front of the kitchen, orders, and pays for a very good dish", async ({ page }) => {
  await meetStar(page);
  const scene = starScene(page);
  expect(await scene.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  await expect(scene).toContainText("Right! Everybody stay calm.");
  await expect(scene.getByRole("img", { name: "Gordo Blaze" })).toBeVisible();

  await skipLines(scene);
  await expect(scene).toContainText("At least 70 points");
  await expect(scene).toContainText("Has to contain Farm Egg");
  await button(scene, "Ask for a tip").click();
  await expect(scene).toContainText("Between us: Farm Egg");
  await expect(button(scene, "Ask for a tip")).toBeHidden();
  await button(scene, "I will cook for you").click();
  await skipLines(scene);
  await button(scene, "Next").click();
  await expect(scene).toBeHidden();

  // From here on, the star is a guest at a table like everybody else.
  await dining(page).getByRole("button", { name: /^Gordo Blaze/ }).click();
  await expect(dining(page)).toContainText("70+");
  await button(dining(page), "Cook order").click();
  await expect(station(page)).toContainText("Farm Egg");
  for (const name of ["Farm Egg", "Farm Egg", "Soy Sauce"]) await button(page, `Add ${name} to the active pot`).click();
  await fullSpeed(page);
  await button(station(page), "Cook").click();
  await button(station(page), "Serve to Gordo Blaze").click();

  await expect(scene).toContainText("points. 70 were asked for.");
  await expect(scene).toContainText(/\+\d+ coins/);
  await button(scene, "Back to the kitchen").click();
  await expect(scene).toBeHidden();

  await page.getByText("Reputation", { exact: true }).first().click();
  const wall = page.getByRole("group").filter({ hasText: "1 of 36 met" });
  await wall.getByText("Star guests").click();
  await expect(wall.getByRole("listitem")).toContainText(["Gordo Blaze"]);
  await expect(wall).toContainText("Impressed");
});

test("a scene waits through a reload and can be turned down", async ({ page }) => {
  await meetStar(page);
  await skipLines(starScene(page));
  await continueStory(page);
  await skipLines(starScene(page));
  await button(starScene(page), "Not today").click();
  await skipLines(starScene(page));
  await button(starScene(page), "Next").click();
  await expect(starScene(page)).toBeHidden();
  await expect(dining(page)).not.toContainText("Gordo Blaze");
  await expect(button(page, "Pause game")).toBeVisible();
});

test("ordinary guests talk at their table and never cover the kitchen", async ({ page }) => {
  await startStory(page);
  const guest = dining(page).locator("[data-seat]").first();
  await guest.click();
  await expect(dining(page).locator("p").filter({ hasText: /^“.+”$/ })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button(dining(page), "Cook order").click();
  await button(page, "Add Farm Egg to the active pot").click();
  await fullSpeed(page);
  await button(station(page), "Cook").click();
  await button(station(page), /^Serve to/).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(starScene(page)).toHaveCount(0);
  const { stories } = JSON.parse(Object.values(await storage(page, SAVE))[0]).game;
  expect(stories?.open).toBeUndefined();
});

test("a scene can be played with the keyboard alone", async ({ page }) => {
  await meetStar(page);
  const scene = starScene(page);
  // The first key completes the line, the second one turns the page.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(scene).toContainText("You see this egg?");
  await page.keyboard.press("Escape");
  await expect(button(scene, "I will cook for you")).toBeVisible();

  const answers = ["I will cook for you", "Raise the stakes", "Ask for a tip", "Not today", "I will cook for you"];
  for (const answer of answers) {
    await page.keyboard.press("Tab");
    await expect(button(scene, new RegExp(`^${answer}`))).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(scene).toBeHidden();
  await expect(dining(page)).toContainText("Gordo Blaze");
});

test("on a phone, upright or sideways, the star and all answers fit on the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await meetStar(page);
  const scene = starScene(page);
  await skipLines(scene);
  for (const [width, height] of [[844, 390], [375, 667]]) {
    await page.setViewportSize({ width, height });
    for (const answer of [/^I will cook/, /^Raise the stakes/, /^Ask for a tip/, /^Not today/]) {
      await expect(button(scene, answer)).toBeInViewport({ ratio: 1 });
    }
    const star = await scene.getByRole("img", { name: "Gordo Blaze" }).boundingBox();
    expect(star?.height).toBeGreaterThan(height / 3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await button(scene, /^Raise the stakes/).click();
  await skipLines(scene);
  await expect(button(scene, "Next")).toBeInViewport({ ratio: 1 });
});

test("the rules of a custom game decide how often stars come", async ({ page }) => {
  await openStudio(page, /^Gameplay/);
  await button(page.getByRole("group", { name: "Detail" }), "Advanced").click();
  await setNumber(page, "Game minutes per second", "12");
  await openSection(page, /^Events/);
  await page.getByRole("tab", { name: "Settings" }).click();
  await setNumber(page, "Chances per day", "8");
  await setNumber(page, "Chance of a visit", "100");
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText("Visits on a normal day");
  await button(page, "Start game").click();
  await startGame(page);
  await expect(starScene(page)).toBeVisible();
  await skipLines(starScene(page));
  await expect(button(starScene(page), "I will cook for you")).toBeVisible();
});
