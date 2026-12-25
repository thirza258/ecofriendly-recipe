/**
 * Everything a set of rules can influence, boiled down to one string.
 *
 * Two parts: a few days played by the headless player, and direct questions
 * to the engine for situations that ordinary play rarely reaches.
 */
import { playAutopilotDay } from "../../src/game/domain/autopilot";
import { compileRuleset } from "../../src/game/domain/configuration/configResolver";
import type { RulesetSnapshot } from "../../src/game/domain/configuration/configTypes";
import { computeDish, evaluateDish } from "../../src/game/domain/flavorEngine";
import {
  calculateOrderReward,
  createEmptyDaily,
  ecoScoreForDay,
  reputationForGrade,
  reputationPenaltyForLostCustomer,
} from "../../src/game/domain/economy";
import { gameSpeedOptions, levelForReputation, starsForReputation } from "../../src/game/domain/config";
import { boughtFreshness } from "../../src/game/domain/ingredients";
import { marketQuote, marketStatus, roomFor, sellQuote, storageOf } from "../../src/game/domain/market";
import { generateFlavorTarget, generateRiddle } from "../../src/game/domain/orders";
import { makeSeed, mulberry32 } from "../../src/game/domain/rng";
import * as service from "../../src/game/domain/service";
import {
  applyLevelUnlocks,
  createCustomGame,
  decayInventory,
  nextArrivalGap,
  patienceFor,
  relationshipAfterVisit,
  spawnCustomer,
} from "../../src/game/domain/simulation";
import type { EvaluationContext, FlavorTarget, GameProgress, RecipeItemInput } from "../../src/game/domain/types";
import {
  employeeTrainingCost,
  seatCapacity,
  staffScoreBonus,
  stationCount,
  trainingDaysLeft,
  upgradeCost,
} from "../../src/game/domain/upgrades";
import { dishWorld, seasonForDay, serviceModifiers, todaysEvents, weatherForDay } from "../../src/game/domain/world";
import { eventsForDay, runtimeEvent } from "../../src/game/domain/events";
import { chooseCustomerArchetype } from "../../src/game/domain/customers";
import { openOffer, sceneById, storyMoments, storyReward } from "../../src/game/domain/stories";
import type { StoryScene } from "../../src/game/domain/content/storyData";

const item = (ingredientId: string, quantity: number, freshness = 100): RecipeItemInput => ({ ingredientId, quantity, freshness });

/** Dishes picked to reach every branch of the flavor math. */
const DISHES: RecipeItemInput[][] = [
  [item("probe", 1, 4)],
  [item("probe", 2, 60), item("lemon", 1)],
  [item("probe", 6), item("salt", 5), item("sugar", 4)],
  [item("salt", 3), item("soy_sauce", 3)],
  [item("chili", 3), item("wasabi", 3), item("honey", 2)],
  [item("lemon", 3), item("lime", 3), item("aged_vinegar", 2)],
  [item("dark_chocolate", 3), item("spinach", 3), item("saffron", 1)],
  [item("spinach", 5), item("kombu", 1), item("ginger", 2)],
  [item("chili", 6), item("mushroom", 2)],
  [item("chili", 6), item("sugar", 1)],
  [item("fish", 1), item("lemon", 1), item("mango", 1), item("lime", 1)],
  [item("fish", 2), item("lemon", 2), item("salt", 1), item("chili", 2), item("mushroom", 2), item("honey", 2), item("butter", 1)],
  [item("fish", 1), item("lemon", 1), item("coconut_milk", 1), item("chili", 1)],
  [item("fish", 1), item("fish", 2, 40), item("lemon", 2)],
  [item("mushroom", 3), item("miso", 3), item("soy_sauce", 3)],
  [item("rice", 1, 70)],
  [item("probe", 2, 30), item("lemon", 2)],
  [item("sugar", 1), item("shrimp", 2)],
  [item("probe", 1), item("fish", 1), item("lemon", 1)],
];

const range = (min: number, max: number, weight: number) => ({ min, max, weight });
const TARGETS: FlavorTarget[] = [
  { salty: range(2, 3, 1.5), sweet: range(0, 1, 0.1), sour: range(2, 4, 1.3), spicy: range(0, 0, 0.42), bitter: range(0, 1, 0.1), umami: range(0, 2, 0.18) },
  { salty: range(0, 1, 0.1), sweet: range(3, 3, 1.3), sour: range(0, 1, 0.1), spicy: range(4, 5, 1.6), bitter: range(0, 0, 0.42), umami: range(3, 4, 1.6) },
  { salty: range(4, 5, 0.7), sweet: range(0, 0, 0.42), sour: range(0, 1, 0.1), spicy: range(0, 1, 0.1), bitter: range(0, 2, 0.18), umami: range(5, 5, 1.5) },
];

const scene = sceneById("gordo_eggs") as StoryScene;

function questions(game: GameProgress, rules: ReturnType<typeof compileRuleset>) {
  const session = { rules };
  const world = dishWorld(game, rules);
  const guests = ["probe_guest", "grandma_mabel", "critic_vivienne", "spice_enzo"].map((id) => rules.customerById[id]);
  const dishes = DISHES.flatMap((recipe, index) =>
    guests.map((archetype, guest) => {
      const context: EvaluationContext = {
        archetype,
        target: TARGETS[(index + guest) % TARGETS.length],
        patienceRemaining: 40,
        patienceMax: 90,
        loyalty: 3 + guest,
        event: game.event,
        notebookLevel: 1,
        difficultyTolerance: rules.params.difficulty.flavorMatching,
        staffBonus: 0,
        world,
        request: "probe",
      };
      const evaluation = evaluateDish(recipe, context, rules);
      const reward = calculateOrderReward(
        recipe,
        evaluation,
        { archetype, patienceRemaining: 40, patienceMax: 90, event: game.event, rewardMultiplier: 1, difficultyReward: 1, loyalty: 4, request: "probe", seasonalIngredientIds: ["rice"] },
        rules,
      );
      return [evaluation.calculation, evaluation.breakdown, evaluation.grade, evaluation.customerReaction, reward];
    }),
  );
  // A flawless match for a guest who is hard to please.
  const flawless = [item("lemon", 1)];
  const { flavors } = computeDish(flawless, rules, world);
  const exact = Object.fromEntries(
    Object.entries(flavors).map(([flavor, value]) => [flavor, range(value, value, 1)]),
  ) as unknown as FlavorTarget;
  const perfect = [-20, 20].map((difficultyTolerance) => {
    const evaluation = evaluateDish(
      flawless,
      {
        archetype: guests[0],
        target: exact,
        patienceRemaining: 40,
        patienceMax: 90,
        loyalty: 0,
        event: null,
        notebookLevel: 0,
        difficultyTolerance,
        staffBonus: 0,
        world,
      },
      rules,
    );
    const pay = calculateOrderReward(
      flawless,
      evaluation,
      { archetype: guests[0], patienceRemaining: 40, patienceMax: 90, event: null, rewardMultiplier: 1, difficultyReward: 1 },
      rules,
    );
    return [evaluation.score, pay.coins];
  });
  const crowdedKitchen = {
    ...game,
    slots: game.slots.map((slot) => ({ ...slot, phase: "cooking" as const, visitId: "guest_busy" })),
  };
  const marketDay = { ...game, seasonal: ["fish"] };
  const market = ["probe", "fish", "lemon", "saffron"].map((id) => {
    const ingredient = rules.ingredientById[id];
    return [
      marketStatus(game, ingredient, rules),
      [1, 5, 6, 10, 12].map((quantity) => marketQuote(marketDay, ingredient, quantity, rules).total),
      sellQuote(game, ingredient, 5, rules),
      roomFor(game, ingredient, rules),
      storageOf(ingredient, rules),
      boughtFreshness(ingredient),
    ];
  });
  const cravings = guests.flatMap((archetype) =>
    [1, 2, 3, 4, 5, 6].map((seed) => {
      const target = generateFlavorTarget(archetype, mulberry32(makeSeed(seed, archetype.id)), seed + 1, rules, ["sour"]);
      return [target, generateRiddle(target, archetype, mulberry32(seed), rules).text];
    }),
  );
  const arrivals = Array.from({ length: 40 }, (_, seed) =>
    chooseCustomerArchetype(
      mulberry32(seed),
      { level: 8, day: 4, activeArchetypes: [], servedSpecialsToday: [], returning: true, relationships: game.relationships },
      rules,
    )?.id,
  );
  const regulars = Object.fromEntries(
    rules.customers.map((guest) => [
      guest.id,
      { visits: 9, totalScore: 720, lastScore: 80, lastFeedback: "", lastDish: "", lastDay: 1, loyalty: 8 },
    ]),
  );
  return {
    dishes,
    market,
    requests: Array.from({ length: 12 }, (_, visitCounter) => {
      const evening = { ...game, visitCounter, customers: [], daily: createEmptyDaily(), relationships: regulars };
      return spawnCustomer(evening, rules).visit?.request;
    }),
    specialists: ["probe", "fish"].map((id) =>
      staffScoreBonus({ ...game, timeMinute: 720 }, rules, new Set([rules.ingredientById[id].category])),
    ),
    cravings,
    arrivals,
    patience: guests.map((archetype) => patienceFor(game, archetype, rules)),
    grades: guests.map((guest) => (["perfect", "great", "good", "meh", "poor", "terrible"] as const).map((grade) => reputationForGrade(grade, guest, 1, rules))),
    pantry: decayInventory({ ...game, seasonal: ["rice"], inventory: { ...game.inventory, probe: { quantity: 5, freshness: 24 }, rice: { quantity: 4, freshness: 90 } } }, 0, rules),
    perfect,
    secrets: guests.map((archetype) => service.hidesCraving(archetype, rules)),
    cooking: DISHES.map((recipe) =>
      [game, crowdedKitchen].map((kitchen) =>
        service.cookingSeconds(
          kitchen,
          recipe.map(({ ingredientId, quantity }) => ({ ingredientId, quantity })),
          rules,
        ),
      ),
    ),
    upgrades: rules.upgrades.map((entry) => [entry.id, entry.maxLevel, entry.prerequisiteLevel, upgradeCost(entry, 1, rules)]),
    staff: rules.employees.map((entry) => [entry.maxLevel, entry.prerequisiteLevel, employeeTrainingCost(entry, 2, rules), trainingDaysLeft(entry, { level: 2, days: 1 })]),
    events: Array.from({ length: 16 }, (_, day) => eventsForDay(5, day + 1, 8, rules, {}).map((event) => event.id)),
    eco: ecoScoreForDay({ ...createEmptyDaily(), waste: 3, served: 6, failed: 1 } as never, rules, { averageImpact: 2, localShare: 0.5 }),
    calendar: Array.from({ length: 40 }, (_, day) => {
      const season = seasonForDay(day * 2 + 1, rules)?.season ?? null;
      const weather = weatherForDay(9, day * 2 + 1, season, rules);
      const factor = (weather?.eventChance ?? 1) * (season?.eventChance ?? 1);
      return [season?.id, weather?.id, eventsForDay(9, day * 2 + 2, 8, rules, { chance: factor }).length];
    }),
    capacity: [
      seatCapacity({ upgrades: { extra_tables: 1 } }, rules),
      stationCount({ upgrades: { extra_station: 3 } }, rules),
      gameSpeedOptions(rules),
      rules.params.restaurant.name,
    ],
    milestones: [40, 100, 160, 280, 400, 520, 600, 760, 800, 1000, 1200, 1500].map((reputation) => [
      levelForReputation(reputation, rules),
      starsForReputation(reputation, rules),
      applyLevelUnlocks({ ...game, reputation, inventory: {} }, 1, rules).game.inventory,
    ]),
    loyalty: [20, 50, 70, 85, 100].flatMap((score) =>
      guests.map(
        (archetype) =>
          relationshipAfterVisit(
            { visits: 2, totalScore: 150, lastScore: 80, lastFeedback: "", lastDish: "", lastDay: 1, loyalty: 3 },
            { score, feedback: "", dishName: "", day: 2, archetype },
            rules,
          ).loyalty,
      ),
    ),
    lost: reputationPenaltyForLostCustomer(rules),
    gaps: ["quiet_evening", "food_festival"].flatMap((id) =>
      [1, 4, 8].map((level) =>
        nextArrivalGap({ ...game, level, event: runtimeEvent(rules.eventById[id]) }, mulberry32(level), rules),
      ),
    ),
    influences: ["quiet_evening", "food_festival"].map((id) =>
      serviceModifiers({ ...game, timeMinute: 700, event: runtimeEvent(rules.eventById[id]) }, rules),
    ),
    actions: [
      service.sellIngredient({ ...game, inventory: { ...game.inventory, probe: { quantity: 9, freshness: 80 } } }, session, "probe", 4).game.coins,
      service.hireEmployee({ ...game, coins: 90_000, level: 8 }, session, "head_chef").game,
      service.purchaseUpgrade({ ...game, coins: 90_000, level: 8 }, session, "larger_pantry").game.coins,
      service.discardSlot(
        {
          ...game,
          slots: game.slots.map((slot) => ({
            ...slot,
            phase: "ready" as const,
            visitId: "guest_gone",
            ingredients: [{ ingredientId: "probe", quantity: 6 }],
          })),
        },
        session,
        game.slots[0].id,
      ).game.stats.waste,
      service.buyIngredient({ ...game, coins: 5 }, session, "fish", 3).game.coins,
      rules.trees.flatMap((tree) => tree.nodes.map((node) => service.skillStatus(game, node.id, rules))),
      rules.achievements.map((goal) => goal.check({ ...game, stats: { ...game.stats, served: 7 } })),
      todaysEvents(game),
    ],
    spawned: spawnCustomer({ ...game, customers: [], daily: createEmptyDaily() }, rules).visit,
    stars: [
      Array.from({ length: 6 }, (_, day) => storyMoments({ ...game, day: day + 1 }, rules)),
      openOffer(game, scene, rules).stories,
      storyReward(scene, "won", true, 3, rules),
    ],
  };
}

const CLOCK_FIELDS = new Set(["createdAt", "updatedAt", "savedAt", "completedAt", "lastSavedAt", "snapshot"]);

export function fingerprint(snapshot: RulesetSnapshot, days = 2): string {
  const rules = compileRuleset(snapshot);
  const session = { rules };
  let game = service.openFirstDay(
    createCustomGame({ chefName: "Ada", restaurantName: "Knobs", seed: 31, eventSeed: 77 }, rules),
    session,
  ).game;
  const opening = questions(game, rules);
  const played: unknown[] = [];
  for (let day = 0; day < days; day++) {
    game = playAutopilotDay(game, session, "beginner");
    played.push(game);
  }
  return JSON.stringify([opening, played, questions(game, rules)], (key, value) => (CLOCK_FIELDS.has(key) ? undefined : value));
}
