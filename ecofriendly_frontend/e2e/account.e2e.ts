import { devices, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test";
import { FakeCloud } from "../tests/support/fakeCloud";
import { button, dialog, enterKitchen, expect, leaveKitchen, startStory, storage, test as base } from "./support";

const AUTOSAVE = "dinnerbits.save.auto.v1";
const SIGN_IN = "Sign In or Sign Up";
const CHOICE = "Which Restaurant Do You Want to Keep?";
const { defaultBrowserType: _browser, ...PHONE } = devices["Pixel 7"];
void _browser;

async function connect(context: BrowserContext, cloud: FakeCloud): Promise<void> {
  await context.route("**/cloud/**", async (route) => {
    if (!cloud.online) return route.abort();
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    const { status, body } = cloud.handle(
      request.method(),
      pathname.replace("/cloud", "") + search,
      request.headers()["x-player-token"],
      (request.postDataJSON() as Record<string, unknown> | null) ?? undefined,
    );
    return route.fulfill({ status, json: body });
  });
}

const test = base.extend<{ cloud: FakeCloud }>({
  cloud: [
    async ({ context }, run) => {
      const cloud = new FakeCloud();
      await connect(context, cloud);
      await run(cloud);
    },
    { auto: true },
  ],
});
// The browser reports every answer that is not a success, and lost connections.
test.use({ expected: /^Failed to load resource/ });

async function openDevice(browser: Browser, cloud: FakeCloud, options: BrowserContextOptions = PHONE): Promise<Page> {
  const context = await browser.newContext(options);
  await connect(context, cloud);
  const page = await context.newPage();
  await page.goto("/");
  return page;
}

async function enterName(page: Page, name: string, action: "Sign in" | "Sign up"): Promise<void> {
  if (!(await dialog(page, SIGN_IN).isVisible())) await button(page.locator("header"), "Sign in").click();
  await page.getByRole("textbox", { name: "Username" }).fill(name);
  await button(dialog(page, SIGN_IN), action).click();
}

const signedIn = (page: Page, name: string) => button(page, `Your Account: ${name}`);

/** A game that goes on in the first hour of a day, before any guest came in, starts with the news. */
async function enterAgain(page: Page): Promise<void> {
  await expect(button(page, "Pause game")).toBeVisible();
  const news = button(page, "Open the doors");
  if (await news.isVisible()) await news.click();
}

/** As if the restaurant on this device had been played until a later day. */
async function playUntil(page: Page, day: number): Promise<void> {
  await page.evaluate(
    ([key, until]) => {
      const save = JSON.parse(localStorage.getItem(key) as string);
      save.game.day = until;
      localStorage.setItem(key, JSON.stringify(save));
    },
    [AUTOSAVE, day] as const,
  );
  await button(page, /^Continue Day/).click();
  await enterAgain(page);
  await leaveKitchen(page);
}

test("a username takes the restaurant from one device to the next and back", async ({ page, browser, cloud }) => {
  await startStory(page);
  await leaveKitchen(page);
  await enterName(page, "Lena", "Sign up");
  await expect(signedIn(page, "lena")).toBeVisible();
  await expect(page.getByText("Welcome, lena")).toBeVisible();
  await expect(button(page, /^Continue Day 1/)).toContainText("Story Kitchen");

  const phone = await openDevice(browser, cloud);
  await expect(button(phone, /^Continue/)).toHaveCount(0);
  await button(phone.locator("header"), "Sign in").tap();
  // Nothing but the name and the Enter key.
  await expect(phone.getByRole("textbox", { name: "Username" })).toBeFocused();
  await phone.keyboard.type("LENA");
  await phone.keyboard.press("Enter");
  await expect(button(phone, /^Continue Day 1/)).toContainText("Story Kitchen");
  await playUntil(phone, 4);
  await expect(button(phone, /^Continue Day 4/)).toBeVisible();

  await page.reload();
  await expect(button(page, /^Continue Day 4/)).toContainText("Story Kitchen");
  await expect(dialog(page, CHOICE)).toBeHidden();
  await phone.context().close();
});

test("the dialog says what to do next", async ({ page, cloud }) => {
  cloud.handle("POST", "/game/account/sign-up/", "somebody", { username: "lena" });
  const form = dialog(page, SIGN_IN);
  await enterName(page, "le", "Sign up");
  await expect(form.getByRole("alert")).toContainText("Use 3 to 20 characters");
  await enterName(page, "lena", "Sign up");
  await expect(form.getByRole("alert")).toContainText("“lena” is already taken. If it is yours, sign in.");
  await enterName(page, "lenna", "Sign in");
  await expect(form.getByRole("alert")).toContainText("There is no “lenna” yet.");
  // Correcting the name takes the message away.
  await page.getByRole("textbox", { name: "Username" }).fill("lenn");
  await expect(form.getByRole("alert")).toBeEmpty();
  cloud.online = false;
  await enterName(page, "lena", "Sign in");
  await expect(form.getByRole("alert")).toContainText("You can keep playing in this browser.");
  await page.keyboard.press("Escape");
  await expect(button(page.locator("header"), "Sign in")).toBeFocused();
  await startStory(page);
});

test("two different restaurants are never mixed up without asking", async ({ page, browser, cloud }) => {
  await startStory(page);
  await leaveKitchen(page);
  await enterName(page, "lena", "Sign up");
  await expect(signedIn(page, "lena")).toBeVisible();
  const phone = await openDevice(browser, cloud);
  await enterName(phone, "lena", "Sign in");
  await expect(signedIn(phone, "lena")).toBeVisible();
  await playUntil(phone, 7);

  cloud.online = false;
  await playUntil(page, 3);
  cloud.online = true;
  await page.reload();
  const choice = dialog(page, CHOICE);
  await expect(choice).toContainText("Day 3");
  await expect(choice).toContainText("Day 7");
  await button(choice, "Keep this one").last().click();
  await expect(choice).toBeHidden();
  await expect(button(page, /^Continue Day 7/)).toBeVisible();

  // The other one is still there.
  await button(page, /^Load Game/).click();
  const load = dialog(page, "Load a Restaurant");
  await expect(load).toContainText("Your account also keeps this restaurant.");
  await button(load, "Load").last().click();
  await enterAgain(page);
  await leaveKitchen(page);
  await expect(button(page, /^Continue Day 3/)).toBeVisible();
  await phone.context().close();
});

test("a restaurant that is played on two devices at once leads to a question", async ({ page, browser, cloud }) => {
  await startStory(page);
  await leaveKitchen(page);
  await enterName(page, "lena", "Sign up");
  await expect(signedIn(page, "lena")).toBeVisible();
  await button(page, /^Continue Day 1/).click();
  await enterAgain(page);

  const phone = await openDevice(browser, cloud);
  await enterName(phone, "lena", "Sign in");
  await expect(signedIn(phone, "lena")).toBeVisible();
  await playUntil(phone, 5);

  await button(page, "Pause game").click();
  await button(dialog(page, "Kitchen Paused"), "Save game").click();
  const choice = dialog(page, CHOICE);
  await expect(choice).toContainText("Day 5");
  await button(choice, "Decide later").click();
  await expect(choice).toBeHidden();
  await button(dialog(page, "Kitchen Paused"), "Main menu").click();
  await button(page, "Save & Leave").click();
  // Nothing was served or bought here meanwhile, so there is nothing to decide any more.
  await expect(button(page, /^Continue Day 5/)).toBeVisible();
  await phone.context().close();
});

test("signing out gives a guest the restaurant back", async ({ page, browser, cloud }) => {
  const laptop = await openDevice(browser, cloud, {});
  await startStory(laptop);
  await leaveKitchen(laptop);
  await enterName(laptop, "lena", "Sign up");
  await expect(signedIn(laptop, "lena")).toBeVisible();
  await laptop.context().close();

  await startStory(page);
  await leaveKitchen(page);
  await playUntil(page, 9);
  const guest = await storage(page, "dinnerbits.save.");
  await enterName(page, "lena", "Sign in");
  await expect(button(page, /^Continue Day 1/)).toBeVisible();

  await signedIn(page, "lena").click();
  await button(dialog(page, "Your Account"), "Sign out").click();
  await expect(button(page, /^Continue Day 9/)).toBeVisible();
  await expect(button(page.locator("header"), "Sign in")).toBeVisible();
  expect(await storage(page, "dinnerbits.save.")).toEqual(guest);
  expect(await storage(page, "dinnerbits.account")).toEqual({});
});

test("a second tab notices who plays now", async ({ page, context, cloud }) => {
  cloud.handle("POST", "/game/account/sign-up/", "somebody", { username: "lena" });
  await startStory(page);
  const tab = await context.newPage();
  await tab.goto("/");
  await enterName(tab, "lena", "Sign in");
  await expect(signedIn(tab, "lena")).toBeVisible();
  await expect(page.getByText("Another player uses this browser now")).toBeVisible();
  await expect(signedIn(page, "lena")).toBeVisible();
  await expect(button(page, /^Continue Day 1/)).toBeVisible();
});

test("a sync code still works, and offers the easier way", async ({ page, browser, cloud }) => {
  await startStory(page);
  await leaveKitchen(page);
  await button(page, /^Load Game/).click();
  const code = await page.getByRole("textbox", { name: "Cloud sync code" }).inputValue();

  const phone = await openDevice(browser, cloud);
  await button(phone, /^Load Game/).tap();
  await phone.getByRole("textbox", { name: "Cloud sync code" }).fill("nonsense");
  await button(phone, "Load cloud save").tap();
  await expect(dialog(phone, "Load a Restaurant").getByRole("alert")).toContainText("does not look like a valid sync code");
  await phone.getByRole("textbox", { name: "Cloud sync code" }).fill(code);
  await button(phone, "Load cloud save").tap();
  await enterKitchen(phone);
  await leaveKitchen(phone);
  await button(phone, /^Load Game/).tap();
  await button(phone, "Easier: sign in with a username").tap();
  await expect(dialog(phone, SIGN_IN)).toBeVisible();
  await phone.context().close();
});

test("the button fits next to the others on small phones", async ({ page }) => {
  for (const language of ["en", "es", "id", "ja", "zh", "hi"]) {
    await page.goto(`/?lang=${language}`);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 740 });
      const fits = await page.evaluate(() => {
        const inside = [...document.querySelectorAll("header button, header select")].every((entry) => {
          const { left, right } = entry.getBoundingClientRect();
          return left >= 0 && right <= window.innerWidth;
        });
        return inside && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
      });
      expect(fits, `${language} at ${width}`).toBe(true);
    }
  }
});
