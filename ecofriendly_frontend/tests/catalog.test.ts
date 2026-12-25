import { describe, expect, it } from "vitest";
import { resetBrowserEnv } from "./support/browserEnv";
import { playDay } from "./support/bot";
import { curatedChallenges, makeDailyChallenge, type ChallengeDef } from "../src/game/domain/challenges";
import { OFFICIAL_SNAPSHOT } from "../src/game/domain/configuration/configDefaults";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import { rollDailyEvent } from "../src/game/domain/events";
import { generateFlavorTarget } from "../src/game/domain/orders";
import { suggestDish } from "../src/game/domain/recommend";
import { makeSeed, mulberry32 } from "../src/game/domain/rng";
import type { CustomerArchetype, FlavorTarget, GameProgress } from "../src/game/domain/types";
import { useGameStore as store } from "../src/game/stores/gameStore";

/** The best score a cook can reach with these ingredients and nothing else to help. */
function bestScore(archetype: CustomerArchetype, target: FlavorTarget, ingredientIds: readonly string[], freshness: number): number {
  const context = {
    archetype,
    target,
    patienceRemaining: 1,
    patienceMax: 2,
    loyalty: 0,
    event: null,
    notebookLevel: 0,
    difficultyTolerance: 0,
    staffBonus: 0,
  };
  const pantry = ingredientIds.map((ingredientId) => ({ ingredientId, available: 3, freshness }));
  return suggestDish(context, pantry, OFFICIAL_RULES)?.score ?? 0;
}

describe("the official guests", () => {
  it("can all be delighted with what is unlocked when they first come", () => {
    for (const guest of OFFICIAL_RULES.customers) {
      const pantry = OFFICIAL_RULES.ingredients.filter((entry) => entry.unlockLevel <= guest.unlockLevel).map((entry) => entry.id);
      for (let visit = 0; visit < 4; visit++) {
        const target = generateFlavorTarget(guest, mulberry32(makeSeed(guest.id, visit)), guest.unlockLevel, OFFICIAL_RULES);
        expect(bestScore(guest, target, pantry, 85), `${guest.id}, visit ${visit}`).toBeGreaterThanOrEqual(90);
      }
    }
  });
});

describe("the official calendar", () => {
  const roll = (rules: typeof OFFICIAL_RULES, seed: number, day: number) =>
    rollDailyEvent(mulberry32(makeSeed(seed, day, "event")), day, 1 + ((seed + day) % 8), rules)?.id;

  it("differs from the first version of the game on day 14 only", () => {
    // It opened a second time that day, because it asked for an event that does not exist.
    const { params, content } = OFFICIAL_SNAPSHOT;
    const days: Record<string, number[] | undefined> = { opening_day: [1, 14], anniversary: undefined };
    const events = content.events.map((event) => (event.id in days ? { ...event, days: days[event.id] } : event));
    const before = compileRuleset({ params, content: { ...content, events } });
    for (let seed = 1; seed <= 60; seed++) {
      for (let day = 1; day <= 40; day++) {
        if (day === 14) {
          expect([roll(before, seed, day), roll(OFFICIAL_RULES, seed, day)]).toEqual(["opening_day", "anniversary"]);
        } else {
          expect(roll(OFFICIAL_RULES, seed, day), `seed ${seed}, day ${day}`).toBe(roll(before, seed, day));
        }
      }
    }
  });

  it("brings the anniversary to a restaurant in Story Mode", () => {
    resetBrowserEnv();
    store.getState().startNewGame({ chefName: "Ada", restaurantName: "Two Weeks", difficulty: "classic", seed: 7 });
    store.setState({ progress: { ...(store.getState().progress as GameProgress), day: 13 } });
    playDay(store, { ingredients: OFFICIAL_RULES.ingredients, upgradeIds: [], employeeIds: [] });
    store.getState().nextDay();
    expect(store.getState().progress).toMatchObject({ day: 14, event: { id: "anniversary", title: "Neighborhood Anniversary" } });
  });
});

describe("challenges", () => {
  const best = (puzzle: ChallengeDef) =>
    bestScore(OFFICIAL_RULES.customerById[puzzle.archetypeId], puzzle.target, puzzle.pantryIds, 100);
  const dates = Array.from({ length: 90 }, (_, day) => new Date(Date.UTC(2026, 0, 1 + day * 9)).toISOString().slice(0, 10));

  it("can be answered with an excellent dish from their small pantry", () => {
    for (const puzzle of [...curatedChallenges(), ...dates.map(makeDailyChallenge)]) {
      expect(best(puzzle), puzzle.id).toBeGreaterThanOrEqual(80);
    }
  });

  it("offer eight different ingredients of the game", () => {
    for (const { id, pantryIds } of [...curatedChallenges(), ...dates.map(makeDailyChallenge)]) {
      expect(new Set(pantryIds).size, id).toBe(8);
      expect(pantryIds.filter((entry) => !OFFICIAL_RULES.ingredientById[entry]), id).toEqual([]);
    }
  });

  it("bring the same puzzle to everybody on one day, and another one the next", () => {
    const { tagline, ...puzzle } = makeDailyChallenge("2026-12-25");
    expect(makeDailyChallenge("2026-12-25")).toMatchObject(puzzle);
    expect(tagline).not.toBe("");
    const different = new Set(dates.map((date) => JSON.stringify(makeDailyChallenge(date).target)));
    expect(different.size).toBeGreaterThan(80);
  });
});
