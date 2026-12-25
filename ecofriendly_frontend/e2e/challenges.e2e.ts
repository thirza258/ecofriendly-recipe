import { button, expect, storage, test } from "./support";

const BESTS = "dinnerbits.challenge-bests.";

test("a challenge is answered from its small pantry and remembers the best score", async ({ page }) => {
  await button(page, /^Challenges/).click();
  await button(page, /The Heatwave/).click();
  const garlic = button(page, /^(×\d)?Garlic/);
  for (let quantity = 1; quantity <= 3; quantity++) await garlic.click();
  await button(page, /^(×\d)?Red Chili/).click();
  await button(page, "Judge this plate").click();
  await expect(page.getByText("personal best")).toBeVisible();
  const [best] = Object.values(await storage(page, BESTS));
  expect(JSON.parse(best).heatwave).toBeGreaterThanOrEqual(95);

  // A weaker plate does not replace it, and nothing of this reaches the restaurant.
  await button(page, "Reset").click();
  await button(page, /^(×\d)?Wild Honey/).click();
  await button(page, "Judge this plate").click();
  await expect(page.getByText("personal best")).toBeVisible();
  expect(await storage(page, BESTS)).toEqual({ "dinnerbits.challenge-bests.v1": best });
  expect(await storage(page, "dinnerbits.save.")).toEqual({});
});

test("the daily puzzle offers eight ingredients", async ({ page }) => {
  await button(page, /^Challenges/).click();
  await button(page, /Daily Craving/).click();
  await expect(page.getByText("8 ingredients")).toBeVisible();
  await expect(button(page, "Judge this plate")).toBeDisabled();
});
