/**
 * Characterization tests for the official game.
 *
 * The fixture was captured from the code as it stood before the configuration
 * system existed. Any difference means the rules of Story Mode, Creative Kitchen,
 * or Challenges changed for players who never opened the Configuration Studio.
 *
 * Ingredients, guests, pairings, and star guests that joined the game later are
 * left out here, so that the comparison is about the rules and not about the menu.
 *
 * Two bugs of that code are fixed since, and put back here to keep the rest of the
 * days comparable:
 * - It never counted the guests who came in, so all guests of a day drew from the
 *   same few cravings. `original` below resets the counter after every tick.
 * - It celebrated Opening Day a second time on day 14 instead of the anniversary.
 *   The mock of the event data has the old calendar.
 *
 * Only regenerate it for a deliberate balance change:
 *   UPDATE_GOLDEN=1 npx vitest run tests/golden.test.ts
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCalls, resetBrowserEnv, storage } from "./support/browserEnv";
import { playDay } from "./support/bot";
import * as flavorEngine from "../src/game/domain/flavorEngine";
import * as economy from "../src/game/domain/economy";
import * as upgrades from "../src/game/domain/upgrades";
import * as config from "../src/game/domain/config";
import * as events from "../src/game/domain/events";
import * as orders from "../src/game/domain/orders";
import { ACHIEVEMENTS } from "../src/game/domain/achievements";
import { CUSTOMERS } from "../src/game/domain/customers";
import { FLAVORS } from "../src/game/domain/flavors";
import { CATEGORIES, INGREDIENTS } from "../src/game/domain/ingredients";
import { CONFLICT_RULES, SYNERGIES } from "../src/game/domain/synergies";
import { chance, makeSeed, mulberry32, pick, randInt } from "../src/game/domain/rng";
import { setLanguage, type Language } from "../src/game/i18n";
import type {
  GameDifficulty,
  GameProgress,
  RecipeItemInput,
} from "../src/game/domain/types";
import { useGameStore } from "../src/game/stores/gameStore";
import { useSettingsStore } from "../src/game/stores/settingsStore";

vi.mock("../src/game/domain/content/moreIngredients", () => ({ MORE_INGREDIENTS: [], MORE_STOCK: {} }));
vi.mock("../src/game/domain/content/moreGuests", () => ({ MORE_GUESTS: [] }));
vi.mock("../src/game/domain/content/morePairings", () => ({ MORE_PAIRINGS: [] }));
vi.mock("../src/game/domain/content/storyData", () => ({ STAR_GUESTS: [], STORY_SCENES: [] }));
vi.mock("../src/game/domain/content/eventData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/game/domain/content/eventData")>()),
  EVENT_ROLLS: {
    opening_day: { weight: 0, days: [1, 14] },
    food_festival: { days: [7] },
    critic_rumor: { days: [5], minLevel: 2 },
  },
}));

const FIXTURE = fileURLToPath(new URL("./fixtures/official-golden.json", import.meta.url));
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const stored: Record<string, unknown> = existsSync(FIXTURE)
  ? JSON.parse(readFileSync(FIXTURE, "utf8"))
  : {};
const captured: Record<string, unknown> = {};

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 20);
}

/** Replace random IDs by order of appearance so only behaviour is compared. */
function normalize(value: unknown): unknown {
  const seen = new Map<string, string>();
  const text = JSON.stringify(value).replace(
    /"(guest|served|restaurant|toast)_[a-z0-9]+_[a-z0-9]+"/g,
    (match, prefix: string) => {
      if (!seen.has(match)) seen.set(match, `"${prefix}#${seen.size + 1}"`);
      return seen.get(match) as string;
    },
  );
  return JSON.parse(text);
}

function check(name: string, value: unknown) {
  const plain = JSON.parse(JSON.stringify(value));
  captured[name] = plain;
  if (UPDATE) return;
  expect(stored, `fixture is missing "${name}"`).toHaveProperty([name]);
  expect(plain).toEqual(stored[name]);
}

/** Hash results in small groups so a failure points at a narrow input range. */
function checkBatches(name: string, rows: unknown[], size = 250) {
  const hashes: string[] = [];
  for (let i = 0; i < rows.length; i += size) hashes.push(digest(rows.slice(i, i + size)));
  check(name, { count: rows.length, hashes, samples: rows.slice(0, 3) });
}

afterAll(() => {
  if (UPDATE) writeFileSync(FIXTURE, `${JSON.stringify(captured, null, 1)}\n`);
});

function randomRecipe(rng: () => number): RecipeItemInput[] {
  const size = randInt(rng, 0, 8);
  return Array.from({ length: size }, () => ({
    ingredientId: chance(rng, 0.03) ? "not_an_ingredient" : pick(rng, INGREDIENTS).id,
    quantity: chance(rng, 0.05) ? randInt(rng, -1, 6) : randInt(rng, 1, 3),
    freshness: chance(rng, 0.05) ? randInt(rng, -20, 130) : randInt(rng, 0, 100),
  }));
}

describe("official domain output", () => {
  beforeEach(() => setLanguage("en"));

  it("keeps the official catalogs and their order", () => {
    check("catalogs", {
      ingredients: digest(INGREDIENTS),
      ingredientIds: INGREDIENTS.map((entry) => entry.id),
      categories: digest(CATEGORIES),
      customers: digest(CUSTOMERS),
      customerIds: CUSTOMERS.map((entry) => entry.id),
      synergies: digest(SYNERGIES),
      synergyIds: SYNERGIES.map((entry) => entry.id),
      conflicts: digest(CONFLICT_RULES),
      flavors: digest(FLAVORS),
      upgrades: digest(upgrades.UPGRADES),
      employees: digest(upgrades.EMPLOYEES),
      events: digest(events.EVENTS),
      achievements: digest(ACHIEVEMENTS.map(({ id, name, description, icon }) => [id, name, description, icon])),
    });
  });

  it("computes every single and paired dish identically", () => {
    const rows: unknown[] = [];
    for (const a of INGREDIENTS) {
      for (const quantity of [1, 2, 3]) {
        rows.push(flavorEngine.computeDish([{ ingredientId: a.id, quantity, freshness: 100 }]));
      }
      for (const b of INGREDIENTS) {
        if (b.id <= a.id) continue;
        rows.push(
          flavorEngine.computeDish([
            { ingredientId: a.id, quantity: 2, freshness: 100 },
            { ingredientId: b.id, quantity: 3, freshness: 60 },
          ]),
        );
      }
    }
    checkBatches("computeDish.pairs", rows);
  });

  it("computes random dishes identically", () => {
    const rng = mulberry32(20260101);
    const rows = Array.from({ length: 5000 }, () => flavorEngine.computeDish(randomRecipe(rng)));
    const hits: Record<string, number> = {};
    for (const row of rows) {
      for (const conflict of row.conflicts) hits[conflict.id] = (hits[conflict.id] ?? 0) + 1;
    }
    // Guards the guard: the sample has to reach every official conflict.
    expect(Object.keys(hits).sort()).toEqual(CONFLICT_RULES.map((rule) => rule.id).sort());
    check("computeDish.conflictHits", hits);
    checkBatches("computeDish.random", rows);
  });

  it("evaluates, rewards, and explains dishes identically", () => {
    const rng = mulberry32(77);
    const evaluations: unknown[] = [];
    const rewards: unknown[] = [];
    const notes: unknown[] = [];
    for (let i = 0; i < 3000; i++) {
      const archetype = pick(rng, CUSTOMERS);
      const level = randInt(rng, 1, 8);
      const target = orders.generateFlavorTarget(archetype, rng, level);
      const recipe = randomRecipe(rng);
      const event = chance(rng, 0.4) ? pick(rng, events.EVENTS) : null;
      const patienceMax = randInt(rng, 40, 160);
      const patienceRemaining = randInt(rng, 0, patienceMax);
      const evaluation = flavorEngine.evaluateDish(recipe, {
        archetype,
        target,
        patienceRemaining,
        patienceMax,
        loyalty: randInt(rng, 0, 5),
        event,
        notebookLevel: 0,
        difficultyTolerance: pick(rng, [3, 0, -2]),
        staffBonus: pick(rng, [0, 1.5, 3, 7.5, 13.5]),
      });
      evaluations.push(evaluation);
      rewards.push(
        economy.calculateOrderReward(recipe, evaluation, {
          archetype,
          event,
          rewardMultiplier: pick(rng, [1, 1.04, 1.1]),
          difficultyReward: pick(rng, [1, 1.1]),
          patienceRemaining,
          patienceMax,
          seasonalIngredientIds: [pick(rng, INGREDIENTS).id, pick(rng, INGREDIENTS).id],
        }),
        economy.reputationForGrade(evaluation.grade, archetype, pick(rng, [1, 1.1, 1.2])),
      );
      notes.push(
        [0, 1, 2].map((notebook) =>
          flavorEngine.flavorDeltaLabel(evaluation.calculation, target, notebook),
        ),
      );
    }
    checkBatches("evaluateDish", evaluations);
    checkBatches("calculateOrderReward", rewards, 1000);
    checkBatches("flavorDeltaLabel", notes, 1000);
  });

  it("writes the same targets and riddles in every language", () => {
    for (const language of ["en", "es", "id", "ja", "zh", "hi"] as Language[]) {
      setLanguage(language);
      const rng = mulberry32(makeSeed("riddles", language));
      const rows = Array.from({ length: 600 }, (_, index) => {
        const archetype = CUSTOMERS[index % CUSTOMERS.length];
        const target = orders.generateFlavorTarget(archetype, rng, (index % 8) + 1);
        return [
          target,
          orders.generateRiddle(target, archetype, rng),
          orders.relationshipGreeting(archetype, index % 101, index % 2 ? "Fish Medley" : undefined, rng),
          orders.targetToText(target),
        ];
      });
      checkBatches(`riddles.${language}`, rows, 300);
    }
  });

  it("rolls the same events and seasonal ingredients", () => {
    const rolled: unknown[] = [];
    const seasonal: unknown[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      for (let day = 1; day <= 30; day++) {
        const level = 1 + ((seed + day) % 8);
        rolled.push(events.rollDailyEvent(mulberry32(makeSeed(seed, day, "event")), day, level));
        seasonal.push(
          events.pickSeasonalIngredients(
            mulberry32(makeSeed(seed, day, "seasonal")),
            INGREDIENTS.map((entry) => entry.id),
            3,
          ),
        );
      }
    }
    checkBatches("rollDailyEvent", rolled, 300);
    checkBatches("seasonal", seasonal, 600);
  });

  it("derives the same upgrade, staff, price, and progression numbers", () => {
    const rows: unknown[] = [];
    for (let level = 0; level <= 3; level++) {
      for (let staff = 0; staff <= 3; staff++) {
        const game = {
          upgrades: Object.fromEntries(
            upgrades.UPGRADES.map((entry) => [entry.id, Math.min(level, entry.maxLevel)]),
          ),
          employees:
            staff === 0
              ? {}
              : Object.fromEntries(upgrades.EMPLOYEES.map((entry) => [entry.id, { level: staff }])),
        };
        rows.push([
          upgrades.seatCapacity(game),
          upgrades.stationCount(game),
          upgrades.cookSpeedMultiplier(game),
          upgrades.stockCap(game),
          upgrades.freshnessDecayMultiplier(game),
          upgrades.patienceMaxMultiplier(game),
          upgrades.patienceDrainMultiplier(game),
          upgrades.rewardMultiplier(game),
          upgrades.reputationMultiplier(game),
          upgrades.notebookLevel(game),
          upgrades.totalDailySalaries(game),
          upgrades.wasteMultiplier(game),
          upgrades.staffScoreBonus(game),
        ]);
      }
    }
    check("derived.upgrades", rows);
    check(
      "derived.costs",
      upgrades.UPGRADES.map((entry) => [0, 1, 2, 3].map((level) => upgrades.upgradeCost(entry, level))).concat(
        upgrades.EMPLOYEES.map((entry) =>
          [1, 2, 3].flatMap((level) => [
            upgrades.employeeTrainingCost(entry, level),
            upgrades.employeeSalary(entry, level),
          ]),
        ),
      ),
    );
    check(
      "derived.progression",
      [0, 1, 54, 55, 99, 100, 149, 150, 280, 300, 519, 520, 750, 800, 1049, 1050, 1399, 1400, 9000].map(
        (reputation) => {
          const level = config.levelForReputation(reputation);
          return [
            level,
            config.levelTitle(level),
            config.starsForReputation(reputation),
            config.xpProgress(reputation, level),
            config.starProgress(reputation),
            config.reputationForNextLevel(level),
          ];
        },
      ),
    );
    check(
      "derived.cookingAndMarket",
      [1, 2, 3, 4, 5, 6].flatMap((count) =>
        [0, 1, 2, 3].map((stove) => [
          config.cookingDurationForSlots(count, count * 2, stove),
          config.cookingDurationForSlots(count, count * 3, stove, 0.1),
          economy.marketBulkPrice(count * 3, count * 2),
        ]),
      ),
    );
    check(
      "derived.dayStars",
      [0, 39, 40, 59, 60, 77, 78, 91, 92, 100].map((score) =>
        [0, 100, 280, 520, 800].map((reputation) => economy.starsForDay(score, reputation)),
      ),
    );
    check(
      "derived.difficulty",
      (["cozy", "classic", "chaotic"] as GameDifficulty[]).map(config.difficultyModifiers),
    );
  });
});

const VOLATILE_CALLS = /"(createdAt|updatedAt|savedAt|completedAt|lastSavedAt)"/;

describe("official store playthrough", () => {
  beforeEach(() => {
    resetBrowserEnv();
    setLanguage("en");
    vi.useFakeTimers({ now: new Date("2026-01-05T09:00:00.000Z"), toFake: ["Date"] });
    const random = mulberry32(4242);
    vi.spyOn(Math, "random").mockImplementation(random);
    useSettingsStore.getState().resetSettings();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    useGameStore.setState({ progress: null, screen: "menu", eventIntroOpen: false, lastServe: null, toasts: [] });
  });

  const bot = {
    ingredients: INGREDIENTS,
    upgradeIds: upgrades.UPGRADES.map((entry) => entry.id),
    employeeIds: upgrades.EMPLOYEES.map((entry) => entry.id),
  };

  /** The store with the guest counter of the original code. */
  const original = {
    getState: () => {
      const state = useGameStore.getState();
      return {
        ...state,
        tick: (delta: number) => {
          const visitCounter = state.progress?.visitCounter ?? 0;
          state.tick(delta);
          const { progress } = useGameStore.getState();
          if (progress && progress.visitCounter !== visitCounter) useGameStore.setState({ progress: { ...progress, visitCounter } });
        },
      };
    },
  };

  for (const [difficulty, seed] of [
    ["cozy", 101],
    ["classic", 20250],
    ["chaotic", 999_331],
  ] as Array<[GameDifficulty, number]>) {
    it(`replays sixteen ${difficulty} days exactly`, () => {
      const store = useGameStore;
      store.getState().startNewGame({
        chefName: "Golden",
        restaurantName: "Fixture House",
        difficulty,
        seed,
      });
      const days: unknown[] = [];
      for (let day = 1; day <= 16; day++) {
        playDay(original, bot);
        const progress = store.getState().progress as GameProgress;
        days.push({
          day: progress.day,
          event: progress.event?.id ?? null,
          coins: progress.coins,
          reputation: progress.reputation,
          level: progress.level,
          served: progress.stats.served,
          perfect: progress.stats.perfect,
          failed: progress.stats.failed,
          waste: progress.stats.waste,
          visits: progress.visitCounter,
          state: digest(normalize(progress)),
          toasts: digest(normalize(store.getState().toasts)),
        });
        store.getState().nextDay();
      }
      const progress = store.getState().progress as GameProgress;
      const cloud: Record<string, number> = {};
      for (const call of fetchCalls) {
        const key = `${call.method} ${call.url}`;
        cloud[key] = (cloud[key] ?? 0) + 1;
      }
      check(`playthrough.${difficulty}`, {
        days,
        achievements: progress.achievements,
        upgrades: progress.upgrades,
        employees: progress.employees,
        relationships: digest(progress.relationships),
        cloud,
        storageKeys: Object.keys(storage.dump()).sort(),
      });

      // A reload must reproduce the same restaurant.
      const saved = storage.getItem("dinnerbits.save.auto.v1") as string;
      expect(VOLATILE_CALLS.test(saved)).toBe(true);
      store.setState({ progress: null, screen: "menu" });
      expect(store.getState().continueGame()).toBe(true);
      check(`reload.${difficulty}`, digest(normalize(store.getState().progress)));
    });
  }
});
