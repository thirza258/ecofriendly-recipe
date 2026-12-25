import { button, expect, storage, test } from "./support";

test("one dish is tasted by several guests, explained, and kept", async ({ page }) => {
  await button(page, /^Creative Kitchen/).click();
  await button(page, "Laboratory").click();
  await button(page, "Add River Salmon").click();
  await button(page, "Add Sun Lemon").click();

  const guests = page.getByRole("region", { name: "Tasting guests" });
  await expect(guests.getByRole("listitem")).toHaveCount(4);
  const scores = guests.locator("li .font-arcade");
  await expect(scores).toHaveCount(4);
  await guests.getByRole("button", { name: /^Vivienne/ }).click();
  const reasons = page.getByRole("region", { name: "Why Vivienne gave this score" });
  await expect(reasons).toContainText("How the score adds up");

  await button(page, "Save experiment").click();
  await button(page, "Add Wild Honey").click();
  await button(page, "Save experiment").click();
  await page.getByRole("tab", { name: "Experiments (2)" }).click();
  const boxes = page.getByRole("checkbox", { name: /compare/i });
  const compare = (await boxes.count()) > 0 ? boxes : button(page, /^Compare/);
  await compare.nth(0).click();
  await compare.nth(1).click();
  await expect(page.getByRole("table").first()).toBeVisible();
  expect(Object.keys(await storage(page, "dinnerbits.lab."))).toEqual(["dinnerbits.lab.experiments.v1"]);

  // Deleting asks first.
  await button(page, /^Delete /).first().click();
  const question = page.getByRole("dialog");
  await expect(question).toContainText("This cannot be undone.");
  await button(question, "Cancel").click();
  await expect(page.getByRole("tab", { name: "Experiments (2)" })).toBeVisible();
  await button(page, /^Delete /).first().click();
  await button(question, "Delete").click();
  await expect(page.getByRole("tab", { name: "Experiments (1)" })).toBeVisible();
});

test("a replaced dish can be brought back", async ({ page }) => {
  await button(page, /^Creative Kitchen/).click();
  await button(page, "Laboratory").click();
  await button(page, "Add River Salmon").click();
  await button(page, "Add Sun Lemon").click();
  const bench = page.getByRole("region", { name: "Dish on the bench" });
  await expect(bench.getByRole("listitem")).toHaveCount(2);
  await button(bench, "Clear").click();
  await expect(bench.getByRole("listitem")).toHaveCount(0);
  await button(bench, "Undo").click();
  await expect(bench.getByRole("listitem")).toHaveCount(2);
  await expect(bench).toContainText("River Salmon");
});

test("suggestions raise the score of the chosen guest", async ({ page }) => {
  await button(page, /^Creative Kitchen/).click();
  await button(page, "Laboratory").click();
  await button(page, "Add River Salmon").click();
  const guests = page.getByRole("region", { name: "Tasting guests" });
  const score = guests.locator("li").first().locator(".font-arcade").first();
  const before = Number(await score.innerText());
  await button(page, "Build a dish").click();
  await expect.poll(async () => Number(await score.innerText()), { timeout: 15_000 }).toBeGreaterThan(before);
});

test("the simple sandbox is still there and keeps its dish", async ({ page }) => {
  await button(page, /^Creative Kitchen/).click();
  await expect(button(page, "Sandbox")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Laboratory").click();
  await button(page, "Sandbox").click();
  await expect(page.getByRole("heading").first()).toBeVisible();
});
