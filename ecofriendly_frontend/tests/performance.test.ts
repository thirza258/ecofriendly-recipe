/**
 * Speed checks for the largest content a profile may hold. The limits are
 * several times what a slow laptop needs, so they catch designs that do not
 * scale rather than a busy machine.
 */
import { describe, expect, it } from "vitest";
import "./support/browserEnv";
import { options, rulesWith } from "./support/customGame";
import { createAutopilot } from "../src/game/domain/autopilot";
import { diffSnapshots } from "../src/game/domain/configuration/configDiff";
import { compileRuleset, OFFICIAL_RULES } from "../src/game/domain/configuration/configResolver";
import type { RulesetSnapshot } from "../src/game/domain/configuration/configTypes";
import { readSnapshot } from "../src/game/domain/configuration/configReader";
import { validateSnapshot } from "../src/game/domain/configuration/configValidation";
import { computeDish, evaluateDish } from "../src/game/domain/flavorEngine";
import { generateFlavorTarget } from "../src/game/domain/orders";
import { suggestAdditions, suggestDish } from "../src/game/domain/recommend";
import { mulberry32, pick, randInt } from "../src/game/domain/rng";
import type { EvaluationContext, RecipeItemInput } from "../src/game/domain/types";

/** Every list filled to its technical ceiling. */
function largest(): RulesetSnapshot {
  return rulesWith({ limits: { ingredientsPerDish: 12, unitsPerIngredient: 6 } }, (content) => {
    const rng = mulberry32(5);
    const flavor = () => randInt(rng, 0, 5);
    while (content.ingredients.length < 400) {
      content.ingredients.push({
        ...structuredClone(pick(rng, content.ingredients)),
        id: `extra_${content.ingredients.length}`,
        name: `Extra ${content.ingredients.length}`,
        flavors: { salty: flavor(), sweet: flavor(), sour: flavor(), spicy: flavor(), bitter: flavor(), umami: flavor() },
        tags: ["extra"],
        texture: "soft",
      });
    }
    const id = () => pick(rng, content.ingredients).id;
    while (content.synergies.length < 400) {
      const [a, b] = [id(), id()];
      if (a === b) continue;
      content.synergies.push({
        id: `pair_${content.synergies.length}`,
        label: "Pair",
        description: "",
        ingredients: [a, b],
        bonus: { sweet: 1 },
        conditions: [{ subject: "dish.units", op: ">=", value: 3 }],
      });
    }
    while (content.customers.length < 120) {
      content.customers.push({ ...structuredClone(content.customers[0]), id: `guest_${content.customers.length}`, name: "Extra" });
    }
    for (let index = 0; index < 100; index++) {
      const conditions = Array.from({ length: 8 }, () => ({ subject: "dish.units", op: ">=" as const, value: randInt(rng, 1, 20) }));
      content.conflicts.push({
        id: `clash_${index}`,
        name: "Clash",
        description: "",
        trigger: "dish",
        match: "any",
        conditions,
        effects: Array.from({ length: 8 }, () => ({ target: "dish.quality", op: "add" as const, value: -0.001 })),
      });
      content.rules.push({
        id: `rule_${index}`,
        name: "Rule",
        description: "",
        trigger: (["order", "market", "guest", "dayStart", "dayEnd"] as const)[index % 5],
        match: "all",
        conditions: Array.from({ length: 8 }, () => ({ subject: "time.day", op: ">=" as const, value: 1 })),
        effects: [],
      });
    }
  });
}

function milliseconds(work: () => void): number {
  const start = performance.now();
  work();
  return performance.now() - start;
}

const snapshot = largest();
const rules = compileRuleset(snapshot);

function dishes(count: number, size: number, from: typeof rules): RecipeItemInput[][] {
  const rng = mulberry32(9);
  return Array.from({ length: count }, () =>
    Array.from({ length: size }, () => ({ ingredientId: pick(rng, from.ingredients).id, quantity: randInt(rng, 1, 3), freshness: randInt(rng, 20, 100) })),
  );
}

const contextFor = (from: typeof rules): EvaluationContext => ({
  archetype: from.customers[0],
  target: generateFlavorTarget(from.customers[0], mulberry32(3), 5, from),
  patienceRemaining: 50,
  patienceMax: 90,
  loyalty: 2,
  event: null,
  notebookLevel: 1,
  difficultyTolerance: 0,
  staffBonus: 0,
});

describe("speed with the largest catalogs", () => {
  it("evaluates dishes quickly", () => {
    const recipes = dishes(300, 8, rules);
    const time = milliseconds(() => recipes.forEach((recipe) => evaluateDish(recipe, contextFor(rules), rules)));
    expect(time / recipes.length).toBeLessThan(8);
  });

  it("keeps the official flavor engine fast", () => {
    const recipes = dishes(5000, 4, OFFICIAL_RULES);
    computeDish(recipes[0], OFFICIAL_RULES);
    const time = milliseconds(() => recipes.forEach((recipe) => computeDish(recipe, OFFICIAL_RULES)));
    expect(time / recipes.length).toBeLessThan(0.3);
  });

  it("compiles, reads, validates, and compares within a moment", () => {
    const copy = structuredClone(snapshot);
    expect(milliseconds(() => compileRuleset(copy))).toBeLessThan(500);
    expect(milliseconds(() => readSnapshot(JSON.parse(JSON.stringify(snapshot)), []))).toBeLessThan(1500);
    expect(milliseconds(() => validateSnapshot(snapshot))).toBeLessThan(1500);
    expect(milliseconds(() => diffSnapshots(OFFICIAL_RULES.snapshot, snapshot))).toBeLessThan(1500);
  });

  it("finds recommendations without freezing the page", () => {
    const pantry = rules.ingredients.map((entry) => ({ ingredientId: entry.id, available: Infinity, freshness: 100 }));
    const context = contextFor(rules);
    expect(milliseconds(() => suggestAdditions(dishes(1, 3, rules)[0], context, pantry, rules))).toBeLessThan(2500);
    expect(milliseconds(() => suggestDish(context, pantry, rules))).toBeLessThan(6000);
  });

  it("plays a day in the preview", () => {
    const bot = createAutopilot(options(snapshot));
    expect(milliseconds(() => bot.playDay())).toBeLessThan(6000);
    expect(bot.game.reports).toHaveLength(1);
  });
});
