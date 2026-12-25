import { describe, expect, it } from "vitest";
import {
  computeDish,
  evaluateDish,
  gradeForScore,
  quantityWeight,
  scoreFlavorAgainstTarget,
} from "../src/game/domain/flavorEngine";
import {
  generateFlavorTarget,
  generateRiddle,
  targetFocusFlavors,
  targetMidpoint,
} from "../src/game/domain/orders";
import { CUSTOMER_BY_ID, CUSTOMERS } from "../src/game/domain/customers";
import { FLAVOR_ORDER } from "../src/game/domain/flavors";
import { mulberry32 } from "../src/game/domain/rng";
import type { FlavorTarget, RecipeItemInput } from "../src/game/domain/types";
import { calculateOrderReward, starsForDay } from "../src/game/domain/economy";
import { createNewGame, spawnCustomer } from "../src/game/domain/simulation";
import { emptyFlavorVector } from "../src/game/domain/flavors";

function item(id: string, quantity = 1, freshness = 100): RecipeItemInput {
  return { ingredientId: id, quantity, freshness };
}

describe("flavor engine", () => {
  it("returns zeroed, invalid output for an empty recipe", () => {
    const result = computeDish([]);
    expect(result.isValid).toBe(false);
    expect(result.ingredientCount).toBe(0);
    expect(result.flavors).toEqual(emptyFlavorVector());
    expect(result.quality).toBe(0);
  });

  it("computes the canonical fish + chili + honey profile", () => {
    const result = computeDish([item("fish"), item("chili"), item("honey")]);
    expect(result.isValid).toBe(true);
    expect(result.flavors.salty).toBe(1);
    expect(result.flavors.umami).toBe(2);
    expect(result.flavors.spicy).toBe(2); // synergy softens chili by one
    expect(result.flavors.sweet).toBe(4); // synergy raises honey by one
    expect(result.synergies.map((synergy) => synergy.id)).toContain("sweet_ember");
  });

  it("is deterministic for identical input", () => {
    const recipe = [item("fish", 2), item("lemon", 1), item("garlic", 1)];
    const a = computeDish(recipe);
    const b = computeDish(recipe);
    expect(a).toEqual(b);
  });

  it("uses diminishing returns for quantity", () => {
    expect(quantityWeight(1)).toBeLessThan(quantityWeight(2));
    expect(quantityWeight(2)).toBeLessThan(quantityWeight(3));
    expect(quantityWeight(3) - quantityWeight(2)).toBeLessThan(
      quantityWeight(2) - quantityWeight(1),
    );
  });

  it("clamps quantities and ingredient counts", () => {
    const result = computeDish([item("beef", 99)]);
    expect(result.totalQuantity).toBe(3);
    const tooMany = computeDish([
      item("fish"),
      item("shrimp"),
      item("chili"),
      item("honey"),
      item("lemon"),
      item("garlic"),
      item("salt"),
    ]);
    expect(tooMany.ingredientCount).toBe(6);
  });

  it("makes freshness matter to flavor and quality", () => {
    const fresh = computeDish([item("beef", 3, 100)]);
    const stale = computeDish([item("beef", 3, 10)]);
    expect(fresh.flavors.umami).toBeGreaterThan(stale.flavors.umami);
    expect(fresh.quality).toBeGreaterThan(stale.quality);
  });

  it("applies the salt-overload conflict", () => {
    const result = computeDish([item("salt", 3), item("honey", 2)]);
    expect(result.flavors.salty).toBe(5);
    expect(result.flavors.sweet).toBe(3);
    expect(result.conflicts.map((conflict) => conflict.id)).toContain("salt_overload");
  });

  it("applies pairing bonuses exactly once", () => {
    const once = computeDish([item("fish"), item("lemon")]);
    expect(once.synergies.filter((entry) => entry.id === "sea_breeze")).toHaveLength(1);
    const bigger = computeDish([item("fish", 3), item("lemon", 3)]);
    expect(bigger.synergies.filter((entry) => entry.id === "sea_breeze")).toHaveLength(1);
  });

  it("never returns flavors outside 0-5", () => {
    const result = computeDish([
      item("salt", 3),
      item("sugar", 3),
      item("chili", 3),
      item("lemon", 3),
      item("beef", 3),
      item("spinach", 3),
    ]);
    for (const flavor of FLAVOR_ORDER) {
      expect(result.flavors[flavor]).toBeGreaterThanOrEqual(0);
      expect(result.flavors[flavor]).toBeLessThanOrEqual(5);
    }
  });
});

describe("target scoring", () => {
  const makeTarget = (): FlavorTarget => {
    const target = {} as FlavorTarget;
    for (const flavor of FLAVOR_ORDER) {
      target[flavor] = { min: 0, max: 1, weight: 0.1 };
    }
    target.spicy = { min: 2, max: 4, weight: 1.5 };
    target.umami = { min: 2, max: 4, weight: 1.5 };
    return target;
  };

  it("scores an exact midpoint match at 100", () => {
    const flavors = emptyFlavorVector();
    flavors.spicy = 3;
    flavors.umami = 3;
    const result = scoreFlavorAgainstTarget(flavors, makeTarget());
    expect(result.score).toBe(100);
  });

  it("penalizes deviations from the requested band", () => {
    const good = emptyFlavorVector();
    good.spicy = 3;
    good.umami = 3;
    const bad = emptyFlavorVector();
    bad.spicy = 5;
    bad.umami = 0;
    const goodScore = scoreFlavorAgainstTarget(good, makeTarget()).score;
    const badScore = scoreFlavorAgainstTarget(bad, makeTarget()).score;
    expect(goodScore).toBeGreaterThan(badScore);
    expect(badScore).toBeLessThan(60);
  });

  it("maps score thresholds to grades", () => {
    expect(gradeForScore(100)).toBe("perfect");
    expect(gradeForScore(95)).toBe("perfect");
    expect(gradeForScore(80)).toBe("great");
    expect(gradeForScore(65)).toBe("good");
    expect(gradeForScore(45)).toBe("meh");
    expect(gradeForScore(25)).toBe("poor");
    expect(gradeForScore(24)).toBe("terrible");
  });
});

describe("riddle generation", () => {
  it("always describes the actual target profile", () => {
    for (const archetype of CUSTOMERS) {
      for (let seed = 1; seed <= 25; seed++) {
        const rng = mulberry32(seed * 7919 + archetype.id.length);
        const target = generateFlavorTarget(archetype, rng, 3);
        const riddle = generateRiddle(target, archetype, rng);
        expect(riddle.text.length).toBeGreaterThan(10);
        expect(riddle.hints.length).toBeGreaterThan(0);

        for (const hint of riddle.hints) {
          const range = target[hint.flavor];
          if (hint.strength === "avoid") {
            expect(range.max).toBeLessThanOrEqual(1);
          } else {
            expect(range.weight).toBeGreaterThanOrEqual(0.8);
          }
        }
      }
    }
  });

  it("generates 2-3 headline flavors and valid ranges", () => {
    for (const archetype of CUSTOMERS) {
      for (let seed = 1; seed <= 10; seed++) {
        const target = generateFlavorTarget(archetype, mulberry32(seed), 3);
        const focus = targetFocusFlavors(target, 0.8);
        expect(focus.length).toBeGreaterThanOrEqual(2);
        expect(focus.length).toBeLessThanOrEqual(3);
        for (const flavor of FLAVOR_ORDER) {
          expect(target[flavor].min).toBeGreaterThanOrEqual(0);
          expect(target[flavor].max).toBeLessThanOrEqual(5);
          expect(target[flavor].min).toBeLessThanOrEqual(target[flavor].max);
        }
      }
    }
  });

  it("is deterministic for a fixed seed", () => {
    const archetype = CUSTOMER_BY_ID.grandma_mabel;
    const targetA = generateFlavorTarget(archetype, mulberry32(42), 1);
    const targetB = generateFlavorTarget(archetype, mulberry32(42), 1);
    const riddleA = generateRiddle(targetA, archetype, mulberry32(99));
    const riddleB = generateRiddle(targetB, archetype, mulberry32(99));
    expect(riddleA).toEqual(riddleB);
  });
});

describe("dish evaluation and rewards", () => {
  it("evaluates a valid dish with deterministic feedback", () => {
    const archetype = CUSTOMER_BY_ID.grandma_mabel;
    const target = generateFlavorTarget(archetype, mulberry32(7), 1);
    const recipe = [item("honey"), item("fish"), item("lemon")];
    const context = {
      archetype,
      target,
      patienceRemaining: 100,
      patienceMax: 120,
      loyalty: 0,
      event: null,
      notebookLevel: 0,
      difficultyTolerance: 0,
      staffBonus: 0,
    };
    const a = evaluateDish(recipe, context);
    const b = evaluateDish(recipe, context);
    expect(a).toEqual(b);
    expect(a.feedback.length).toBeGreaterThan(10);
    expect(a.calculation.isValid).toBe(true);
    expect(a.score).toBeGreaterThanOrEqual(0);
    expect(a.score).toBeLessThanOrEqual(100);
  });

  it("gives invalid dishes a score of zero", () => {
    const archetype = CUSTOMER_BY_ID.grandma_mabel;
    const target = generateFlavorTarget(archetype, mulberry32(7), 1);
    const evaluation = evaluateDish([], {
      archetype,
      target,
      patienceRemaining: 100,
      patienceMax: 120,
      loyalty: 0,
      event: null,
      notebookLevel: 0,
      difficultyTolerance: 0,
      staffBonus: 0,
    });
    expect(evaluation.score).toBe(0);
    expect(evaluation.grade).toBe("terrible");
  });

  it("pays a perfect dish more than a poor one and rejects a terrible one", () => {
    const archetype = CUSTOMER_BY_ID.spice_enzo;
    const target = generateFlavorTarget(archetype, mulberry32(15), 2);
    const recipe = [item("chili", 2), item("garlic"), item("soy_sauce")];
    const evaluation = evaluateDish(recipe, {
      archetype,
      target,
      patienceRemaining: 80,
      patienceMax: 85,
      loyalty: 2,
      event: null,
      notebookLevel: 0,
      difficultyTolerance: 0,
      staffBonus: 0,
    });
    const goodReward = calculateOrderReward(recipe, evaluation, {
      archetype,
      event: null,
      rewardMultiplier: 1,
      difficultyReward: 1,
      patienceRemaining: 80,
      patienceMax: 85,
    });
    expect(goodReward.coins).toBeGreaterThan(0);

    const terrible = {
      ...evaluation,
      score: 10,
      grade: "terrible" as const,
      calculation: { ...evaluation.calculation, quality: 0.6 },
    };
    const badReward = calculateOrderReward(recipe, terrible, {
      archetype,
      event: null,
      rewardMultiplier: 1,
      difficultyReward: 1,
      patienceRemaining: 80,
      patienceMax: 85,
    });
    expect(badReward.coins).toBe(0);
    expect(badReward.rejected).toBe(true);
    expect(goodReward.coins).toBeGreaterThan(badReward.coins);
  });
});

describe("new game simulation", () => {
  it("creates a complete starting restaurant", () => {
    const game = createNewGame({
      chefName: "Test Chef",
      restaurantName: "Test Kitchen",
      difficulty: "classic",
      seed: 1234,
    });
    expect(game.day).toBe(1);
    expect(game.coins).toBe(500);
    expect(game.slots).toHaveLength(2);
    expect(Object.keys(game.inventory).length).toBe(20);
    expect(game.level).toBe(1);
    expect(game.stars).toBe(1);
    expect(game.event?.id).toBe("opening_day");
  });

  it("seats a customer with a consistent riddle and target", () => {
    let game = createNewGame({
      chefName: "Test Chef",
      restaurantName: "Test Kitchen",
      difficulty: "classic",
      seed: 55,
    });
    const result = spawnCustomer(game);
    expect(result.visit).not.toBeNull();
    game = result.game;
    expect(game.customers).toHaveLength(1);
    const visit = game.customers[0];
    expect(visit.seatIndex).toBe(0);
    expect(visit.patience).toBeGreaterThan(0);
    expect(visit.riddle.hints.length).toBeGreaterThan(0);
    for (const hint of visit.riddle.hints) {
      if (hint.strength === "avoid") {
        expect(visit.target[hint.flavor].max).toBeLessThanOrEqual(1);
      }
    }
  });

  it("does not seat two guests on the same chair", () => {
    let game = createNewGame({
      chefName: "Test Chef",
      restaurantName: "Test Kitchen",
      difficulty: "classic",
      seed: 76,
    });
    // Only four archetypes are unlocked at level 1, and the same named guest
    // cannot be in two seats at once. Spawn until the room (or roster) is full.
    for (let i = 0; i < 8; i++) {
      const result = spawnCustomer(game);
      game = result.game;
    }
    const seats = game.customers.map((customer) => customer.seatIndex);
    expect(new Set(seats).size).toBe(seats.length);
    expect(game.customers.length).toBeLessThanOrEqual(8);
    const archetypes = game.customers.map((customer) => customer.archetypeId);
    expect(new Set(archetypes).size).toBe(archetypes.length);
    const next = spawnCustomer(game);
    expect(next.visit).toBeNull();
  });
});

describe("target midpoint helper", () => {
  it("returns the band midpoint", () => {
    expect(targetMidpoint({ min: 2, max: 4, weight: 1 })).toBe(3);
    expect(targetMidpoint({ min: 0, max: 1, weight: 0.1 })).toBe(0.5);
  });
});
describe("daily rating stars", () => {
  it("does not inflate a bad day", () => {
    expect(starsForDay(20, 0)).toBe(1);
    expect(starsForDay(23, 80)).toBe(1);
  });

  it("rewards a strong service day without exceeding one extra star", () => {
    expect(starsForDay(85, 0)).toBe(2);
    expect(starsForDay(96, 150)).toBe(3);
  });
});
