import { beforeEach, describe, expect, it } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { rulesWith } from "./support/customGame";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import { createEntry } from "../src/game/domain/configuration/contentEntries";
import { evaluateDish, explainDish } from "../src/game/domain/flavorEngine";
import { FLAVOR_ORDER } from "../src/game/domain/flavors";
import {
  MAX_EXPERIMENTS,
  labContext,
  labTarget,
  readExperiments,
  recipeText,
  recordExperiment,
  scoreParts,
  testDish,
  type Experiment,
} from "../src/game/domain/laboratory";
import type { RecipeItemInput } from "../src/game/domain/types";
import { EXPERIMENTS_KEY, loadExperiments } from "../src/game/services/experimentService";
import { useExperimentStore } from "../src/game/stores/experimentStore";
import { setLanguage } from "../src/game/i18n";

const GUESTS = ["grandma_mabel", "critic_vivienne", "spice_enzo", "traveler_ravi"];
const DISH: RecipeItemInput[] = [
  { ingredientId: "salmon", quantity: 2, freshness: 90 },
  { ingredientId: "lemon", quantity: 1, freshness: 60 },
  { ingredientId: "chili", quantity: 1, freshness: 100 },
];
const store = () => useExperimentStore.getState();

const experiment = (id: string, recipe = DISH): Experiment => {
  const tests = testDish(recipe, GUESTS, 1, OFFICIAL_RULES);
  const entry = recordExperiment(
    { id, name: `Test ${id}`, createdAt: "2026-12-25T10:00:00.000Z", profileId: "official_classic", profileName: "DinnerBits Classic", checksum: "abc", seed: 1 },
    recipe,
    tests,
    OFFICIAL_RULES,
  );
  if (!entry) throw new Error("no experiment");
  return entry;
};

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  useExperimentStore.setState({ recipe: [], guestIds: GUESTS, focusId: GUESTS[0], seed: 1, experiments: [], compared: [], previous: null });
});

describe("tasting with several guests", () => {
  it("gives each guest their own craving and the score of the normal engine", () => {
    const tests = testDish(DISH, GUESTS, 7, OFFICIAL_RULES);
    expect(tests.map((test) => test.guest.id)).toEqual(GUESTS);
    for (const { guest, target, evaluation } of tests) {
      expect(target).toEqual(labTarget(guest, 7, OFFICIAL_RULES));
      expect(evaluation).toEqual(evaluateDish(DISH, labContext(guest, target, OFFICIAL_RULES), OFFICIAL_RULES));
    }
    expect(testDish(DISH, GUESTS, 7, OFFICIAL_RULES)).toEqual(tests);
    expect(testDish(DISH, GUESTS, 8, OFFICIAL_RULES).map((test) => test.target)).not.toEqual(tests.map((test) => test.target));
  });

  it("includes guests, ingredients, and scoring of a profile", () => {
    const rules = compileRuleset(
      rulesWith({ scoring: { qualityWeight: 60 }, difficulty: { flavorMatching: 5 } }, (content) => {
        content.customers.push({ ...createEntry("customers", "Tenzin", content), id: "monk", ranges: { umami: { min: 1, max: 5 } } });
      }),
    );
    const [monk, mabel] = testDish(DISH, ["monk", "grandma_mabel"], 1, rules);
    const [official] = testDish(DISH, ["grandma_mabel"], 1, OFFICIAL_RULES);
    expect(monk.guest.name).toBe("Tenzin");
    expect(mabel.evaluation?.breakdown.toleranceBonus).toBe((official.evaluation?.breakdown.toleranceBonus ?? 0) + 5);
    expect(mabel.evaluation?.breakdown.qualityBonus).not.toBe(official.evaluation?.breakdown.qualityBonus);
  });

  it("skips what the rules do not know", () => {
    expect(testDish(DISH, ["nobody", "grandma_mabel"], 1, OFFICIAL_RULES)).toHaveLength(1);
    const [test] = testDish([{ ingredientId: "stardust", quantity: 1, freshness: 100 }], ["grandma_mabel"], 1, OFFICIAL_RULES);
    expect(test.evaluation).toBeNull();
    const [mixed] = testDish([...DISH, { ingredientId: "stardust", quantity: 1, freshness: 100 }], ["grandma_mabel"], 1, OFFICIAL_RULES);
    expect(mixed.evaluation).toEqual(testDish(DISH, ["grandma_mabel"], 1, OFFICIAL_RULES)[0].evaluation);
  });

  it("breaks a score into parts that add up", () => {
    for (const { evaluation } of testDish(DISH, GUESTS, 3, OFFICIAL_RULES)) {
      if (!evaluation) throw new Error("no result");
      const sum = scoreParts(evaluation).reduce((total, part) => total + part.value, 0);
      expect(Math.max(0, Math.min(100, Math.round(sum)))).toBe(evaluation.score);
    }
  });

  it("explains every point of flavor", () => {
    const { calculation, trace } = explainDish(DISH, OFFICIAL_RULES);
    for (const flavor of FLAVOR_ORDER) {
      const sum = trace.steps.reduce((total, step) => total + (step.change[flavor] ?? 0), 0);
      expect(sum).toBeCloseTo(calculation.flavors[flavor], 6);
    }
  });
});

describe("experiment history", () => {
  it("records the dish, its freshness, the guests, the rules, and the time", () => {
    const entry = experiment("experiment_1");
    expect(entry.recipe).toEqual(DISH);
    expect(entry.results.map((result) => result.guestId)).toEqual(GUESTS);
    expect(entry.results[0].score).toBe(testDish(DISH, GUESTS, 1, OFFICIAL_RULES)[0].evaluation?.score);
    expect(entry).toMatchObject({ profileName: "DinnerBits Classic", createdAt: "2026-12-25T10:00:00.000Z" });
    expect(recipeText(entry)).toBe("2× River Salmon, Sun Lemon, Red Chili");
    expect(readExperiments(JSON.parse(JSON.stringify([entry])))).toEqual([entry]);
  });

  it("survives a reload, compares, repeats, and forgets", () => {
    expect(store().record(experiment("experiment_1")).ok).toBe(true);
    expect(store().record(experiment("experiment_2", DISH.slice(0, 1))).ok).toBe(true);
    expect(loadExperiments()).toEqual(store().experiments);
    expect(store().experiments.map((entry) => entry.id)).toEqual(["experiment_2", "experiment_1"]);
    store().toggleCompared("experiment_1");
    store().toggleCompared("experiment_2");
    expect(store().compared).toEqual(["experiment_1", "experiment_2"]);
    useExperimentStore.setState({ recipe: [], guestIds: [], seed: 50 });
    store().repeat(store().experiments[1]);
    expect(store()).toMatchObject({ recipe: DISH, guestIds: GUESTS, seed: 1 });
    store().remove("experiment_1");
    expect(store().compared).toEqual(["experiment_2"]);
    expect(loadExperiments()).toHaveLength(1);
    expect(Object.keys(storage.dump())).toEqual([EXPERIMENTS_KEY]);
  });

  it("keeps the newest ones and ignores damaged records", () => {
    for (let index = 0; index < MAX_EXPERIMENTS; index++) {
      expect(store().record(experiment(`experiment_${index}`))).toEqual({ ok: true, dropped: null });
    }
    store().toggleCompared("experiment_0");
    // The one that has to go is named, and leaves the comparison as well.
    expect(store().record(experiment(`experiment_${MAX_EXPERIMENTS}`))).toMatchObject({ ok: true, dropped: { id: "experiment_0" } });
    expect(store().compared).toEqual([]);
    expect(store().experiments).toHaveLength(MAX_EXPERIMENTS);
    expect(store().experiments[0].id).toBe(`experiment_${MAX_EXPERIMENTS}`);
    const [good] = store().experiments;
    expect(readExperiments([{ id: "__proto__" }, null, { ...good, flavors: "x" }, good])).toEqual([good]);
    expect(readExperiments("x")).toEqual([]);
    storage.setItem(EXPERIMENTS_KEY, "{broken");
    expect(loadExperiments()).toEqual([]);
  });

  it("keeps the old list when storage is full", () => {
    store().record(experiment("experiment_1"));
    const before = storage.dump();
    storage.quota = 100;
    expect(store().record(experiment("experiment_2")).ok).toBe(false);
    expect(store().experiments).toHaveLength(1);
    expect(storage.dump()).toEqual(before);
  });
});

describe("the bench", () => {
  it("brings a replaced dish back until the next change", () => {
    store().setRecipe(DISH);
    store().replaceDish([]);
    expect(store().recipe).toEqual([]);
    store().undo();
    expect(store().recipe).toEqual(DISH);
    expect(store().previous).toBeNull();

    store().toggleGuest(GUESTS[3]);
    store().repeat({ ...experiment("old", DISH.slice(0, 1)), seed: 9 });
    expect(store()).toMatchObject({ seed: 9, recipe: DISH.slice(0, 1) });
    store().undo();
    expect(store()).toMatchObject({ seed: 1, recipe: DISH, guestIds: GUESTS.slice(0, 3) });

    store().replaceDish([]);
    store().addIngredient("salt", { ingredients: 5, units: 3 });
    expect(store().previous).toBeNull();
  });

  it("gives the places of guests that these rules do not have to new ones", () => {
    const many = [...GUESTS, "gone_a", "gone_b", "gone_c", "gone_d"];
    useExperimentStore.setState({ guestIds: many });
    store().toggleGuest("student_leo", ["gone_a", "gone_b", "gone_c", "gone_d"]);
    expect(store().guestIds).toEqual([...GUESTS, "gone_b", "gone_c", "gone_d", "student_leo"]);
    store().toggleGuest("another");
    expect(store().guestIds).toHaveLength(8);
    expect(store().guestIds).not.toContain(GUESTS[0]);
  });

  it("respects the dish limits of the rules", () => {
    const limits = { ingredients: 2, units: 2 };
    expect(["salt", "salt", "lemon"].map((id) => store().addIngredient(id, limits))).toEqual([true, true, true]);
    expect(store().addIngredient("salt", limits)).toBe(false);
    expect(store().addIngredient("honey", limits)).toBe(false);
    expect(store().recipe.map((item) => item.quantity)).toEqual([2, 1]);
  });

  it("moves the focus when its guest leaves", () => {
    store().toggleGuest("grandma_mabel");
    expect(store().focusId).toBe("critic_vivienne");
    store().toggleGuest("grandma_mabel");
    expect(store().guestIds).toContain("grandma_mabel");
  });
});
