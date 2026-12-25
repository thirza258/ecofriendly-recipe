/**
 * Shows what settings mean in practice: "patience ×0.7" becomes "Grandma Mabel
 * waits 84 s instead of 120 s". Every number comes from the real engine, run on
 * a fresh game without weather or events, so previews cannot drift from play.
 */
import { t } from "../i18n";
import { runningCosts, sumCosts } from "./bookkeeping";
import { formatCoins, gameSpeedOptions, levelTitle, starsForReputation } from "./config";
import type { ContentListKey } from "./configuration/contentSchema";
import { clockText, formatUnit } from "./configuration/paramFormat";
import type { Ruleset } from "./configuration/configTypes";
import type { ParamGroupId } from "./configuration/paramRegistry";
import { calculateOrderReward, createEmptyDaily, ecoScoreForDay, reputationForGrade, reputationPenaltyForLostCustomer } from "./economy";
import { chooseCustomerArchetype, combinedTraits } from "./customers";
import { STORY_SCENES } from "./content/storyData";
import { runtimeEvent } from "./events";
import { computeDish, evaluateDish, freshnessMultiplier, quantityWeight } from "./flavorEngine";
import { FLAVOR_ORDER } from "./flavors";
import { boughtFreshness } from "./ingredients";
import { marketQuote } from "./market";
import { generateFlavorTarget, targetToText } from "./orders";
import { suggestDish } from "./recommend";
import { makeSeed, mulberry32 } from "./rng";
import { cookingSeconds, flowRate } from "./service";
import { createCustomGame, nextArrivalGap, patienceFor, planDay, relationshipAfterVisit } from "./simulation";
import { openOffer, storyMoments, storyReward } from "./stories";
import type { CustomerArchetype, FlavorTarget, GameProgress, Ingredient, RecipeItemInput } from "./types";
import {
  cookSpeedMultiplier,
  employeeHireCost,
  employeeSalary,
  employeeTrainingCost,
  freshnessDecayMultiplier,
  patienceDrainMultiplier,
  reputationMultiplier,
  seatCapacity,
  stationCount,
  stockCap,
  upgradeCost,
} from "./upgrades";
import {
  MODIFIER_LABELS,
  onBreak,
  seasonForDay,
  serviceModifiers,
  todaysEvents,
  weatherForDay,
  type ModifierKey,
} from "./world";

export type PreviewTopic =
  | "clock"
  | "arrivals"
  | "patience"
  | "cooking"
  | "contribution"
  | "scoring"
  | "cravings"
  | "income"
  | "market"
  | "costs"
  | "levels"
  | "reputation"
  | "loyalty"
  | "events"
  | "stars"
  | "calendar"
  | "eco"
  | "capacity"
  | "upgrades";

export const TOPIC_TITLES: Record<PreviewTopic, string> = {
  clock: "Length of a day",
  arrivals: "Guests",
  patience: "How long guests wait",
  cooking: "Cooking time",
  contribution: "Ingredient strength",
  scoring: "Dish scores",
  cravings: "Cravings",
  income: "Pay for a dish",
  market: "Market prices",
  costs: "Daily costs",
  levels: "Levels and stars",
  reputation: "Reputation changes",
  loyalty: "Loyalty",
  events: "Events",
  stars: "Star guests",
  calendar: "Seasons and weather",
  eco: "Eco score",
  capacity: "Room and storage",
  upgrades: "Upgrades and staff",
};

const GROUP_TOPICS: Partial<Record<ParamGroupId, PreviewTopic>> = {
  time: "clock",
  arrivals: "arrivals",
  limits: "arrivals",
  restaurant: "capacity",
  service: "patience",
  cooking: "cooking",
  freshness: "contribution",
  quality: "scoring",
  flavor: "contribution",
  synergy: "scoring",
  conflicts: "scoring",
  scoring: "scoring",
  targets: "cravings",
  guests: "loyalty",
  economy: "income",
  market: "market",
  upkeep: "costs",
  progression: "levels",
  reputation: "reputation",
  upgradeEffects: "capacity",
  sustainability: "eco",
  events: "events",
  stories: "stars",
  weather: "calendar",
  seasons: "calendar",
};

/** Single settings whose effect shows best somewhere else than their group's. */
const PATH_TOPICS: Record<string, PreviewTopic> = {
  "difficulty.patience": "patience",
  "difficulty.flavorMatching": "scoring",
  "difficulty.ingredientCost": "market",
  "difficulty.guestFrequency": "arrivals",
  "difficulty.cookingTime": "cooking",
  "difficulty.freshnessLoss": "contribution",
  "difficulty.expectations": "cravings",
  "difficulty.reputationPenalty": "reputation",
  "difficulty.dailyExpenses": "costs",
  "difficulty.eventFrequency": "events",
  "difficulty.progressionSpeed": "reputation",
  "service.breakStart": "arrivals",
  "service.breakEnd": "arrivals",
  "service.workload": "cooking",
  "service.efficiency": "patience",
  "economy.startingCoins": "costs",
  "economy.overdraft": "costs",
  "upkeep.upgrades": "upgrades",
  "upkeep.hiring": "upgrades",
  "upkeep.salaries": "upgrades",
  "upgradeEffects.stove": "cooking",
  "upgradeEffects.furniture": "patience",
  "limits.ingredientsPerDish": "cooking",
  "limits.unitsPerIngredient": "contribution",
  "limits.dailyEvents": "events",
};

export function topicOf(path: string): PreviewTopic | null {
  return PATH_TOPICS[path] ?? GROUP_TOPICS[path.split(".")[0] as ParamGroupId] ?? null;
}

export interface PreviewRow {
  label: string;
  before: string;
  after: string;
}

/** Values by row label. Both sides produce the same labels wherever they can. */
type Lines = Array<[label: string, value: string]>;

const SEED = 20_250;
const MISSING = "–";

/** Chosen once from the edited rules, so both sides answer the same question. */
interface Samples {
  guests: CustomerArchetype[];
  target: (rules: Ruleset, guest: CustomerArchetype) => FlavorTarget;
  dish: RecipeItemInput[];
  dishGuest: CustomerArchetype | undefined;
}

function calmGame(rules: Ruleset): GameProgress {
  const game = createCustomGame({ chefName: "", restaurantName: "", seed: SEED }, rules);
  return game.ext
    ? { ...game, event: null, ext: { ...game.ext, extraEvents: [], eventDays: {}, weatherId: null, seasonId: null } }
    : game;
}

/** An impatient, an average, and a patient guest. */
function sampleGuests(rules: Ruleset): CustomerArchetype[] {
  const sorted = [...rules.customers].sort((a, b) => a.patience - b.patience || a.id.localeCompare(b.id));
  if (sorted.length <= 3) return sorted;
  return [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]];
}

const contextFor = (rules: Ruleset, guest: CustomerArchetype, target: FlavorTarget) => ({
  archetype: guest,
  target,
  patienceRemaining: guest.patience,
  patienceMax: guest.patience,
  loyalty: 0,
  event: null,
  notebookLevel: 0,
  difficultyTolerance: rules.params.difficulty.flavorMatching,
  staffBonus: 0,
});

/** A dish that suits the first guest by the edited rules, reused on both sides. */
const cachedDish = new WeakMap<Ruleset, RecipeItemInput[]>();
function sampleDish(rules: Ruleset, guest: CustomerArchetype | undefined, target: FlavorTarget | null): RecipeItemInput[] {
  if (!guest || !target) return [];
  const known = cachedDish.get(rules);
  if (known) return known;
  const pantry = rules.ingredients
    .filter((ingredient) => ingredient.unlockLevel <= 3)
    .slice(0, 40)
    .map((ingredient) => ({ ingredientId: ingredient.id, available: Infinity, freshness: 100 }));
  const dish = suggestDish(contextFor(rules, guest, target), pantry, rules, { shortlist: 12, beam: 3, depth: 3 })?.recipe ?? [];
  cachedDish.set(rules, dish);
  return dish;
}

function targetFor(rules: Ruleset, guest: CustomerArchetype): FlavorTarget {
  return generateFlavorTarget(guest, mulberry32(makeSeed(SEED, guest.id)), 3, rules);
}

/** The same dish without the ingredients one side does not know. */
const knownDish = (rules: Ruleset, dish: readonly RecipeItemInput[]) =>
  dish.filter((item) => rules.ingredientById[item.ingredientId]);

function durationText(seconds: number): string {
  return seconds < 90
    ? t("{count} s", { count: Math.round(seconds) })
    : t("{count} min", { count: Number((seconds / 60).toFixed(1)) });
}

/** Seconds on the player's own clock at normal speed. Where time stands still, seconds of service. */
const realSeconds = (seconds: number, rules: Ruleset) => seconds / (flowRate(rules) || 1);

/** How long a guest really waits: their patience at the rate they lose it. */
function waitText(game: GameProgress, guest: CustomerArchetype, rules: Ruleset): string {
  const drain =
    patienceDrainMultiplier(game, rules) * serviceModifiers(game, rules).drain * (guest.drain ?? 1);
  return drain > 0
    ? durationText(realSeconds(patienceFor(game, guest, rules) / drain, rules))
    : t("as long as you like");
}

/** Guests who would arrive on an ordinary day, averaged over a few seeds. */
export function expectedGuests(rules: Ruleset): number {
  const { time, limits } = rules.params;
  const game = calmGame(rules);
  const runs = 12;
  let total = 0;
  for (let run = 0; run < runs; run++) {
    const rng = mulberry32(makeSeed(SEED, run, "arrivals"));
    let minute = time.openMinute + time.firstArrivalDelay;
    let guests = 0;
    while (minute <= time.lastSeatingMinute && guests < 1000) {
      if (!onBreak(minute, rules)) guests += 1;
      minute += nextArrivalGap({ ...game, timeMinute: minute }, rng, rules);
    }
    total += limits.dailyOrders > 0 ? Math.min(guests, limits.dailyOrders) : guests;
  }
  return total / runs;
}

/** The events of each day in a level 4 restaurant, planned the way a real game does it. */
function eventCalendar(rules: Ruleset, days: number, seed: number): Array<Array<{ id: string; starts: boolean }>> {
  const calm = calmGame(rules);
  const reputation = Math.max(calm.reputation, rules.levels[3].reputation);
  let game: GameProgress = {
    ...calm,
    level: 4,
    reputation,
    stars: starsForReputation(reputation, rules),
    ...(calm.ext ? { ext: { ...calm.ext, eventSeed: seed } } : {}),
  };
  return Array.from({ length: days }, (_, index) => {
    const before = game.ext?.eventDays ?? {};
    game = planDay(game, index + 1, rules);
    return todaysEvents(game).map(({ id }) => ({ id, starts: (before[id] ?? 1) <= 1 }));
  });
}

/** Days with an event, averaged over a few seeds. */
export function expectedEventDays(rules: Ruleset, days = 30): number {
  const runs = 8;
  let hits = 0;
  for (let run = 0; run < runs; run++) {
    hits += eventCalendar(rules, days, SEED + run).filter((events) => events.length > 0).length;
  }
  return hits / runs;
}

/** Visits of star guests on an average day, if there is always a free table. */
function expectedStars(rules: Ruleset): number {
  const days = 60;
  const game = calmGame(rules);
  let visits = 0;
  for (let day = 1; day <= days; day++) visits += storyMoments({ ...game, day }, rules).length;
  return Math.round((visits / days) * 10) / 10;
}

const spread = (values: number[]) => {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return low === high ? String(low) : `${low} – ${high}`;
};

const TOPICS: Record<PreviewTopic, (rules: Ruleset, samples: Samples) => Lines> = {
  clock: (rules) => {
    const { time } = rules.params;
    const speed = time.minutesPerSecond * flowRate(rules);
    const minutes = time.closeMinute - time.openMinute;
    return [
      [t("Opening hours"), `${clockText(time.openMinute)} – ${clockText(time.closeMinute)}`],
      [t("Last guest seated"), clockText(time.lastSeatingMinute)],
      [t("A day takes"), speed > 0 ? durationText(minutes / speed) : t("as long as you like")],
      [t("At top speed"), speed > 0 ? durationText(minutes / speed / Math.max(...gameSpeedOptions(rules))) : MISSING],
    ];
  },
  arrivals: (rules) => {
    const guests = expectedGuests(rules);
    const hours = (rules.params.time.lastSeatingMinute - rules.params.time.openMinute) / 60;
    return [
      [t("Guests on a normal day"), t("about {count}", { count: Math.round(guests) })],
      [t("Guests per hour"), String(Number((guests / Math.max(1, hours)).toFixed(1)))],
      [t("At the same time"), String(Math.min(rules.params.limits.activeGuests, seatCapacity(calmGame(rules), rules)))],
    ];
  },
  patience: (rules, { guests }) => {
    const game = calmGame(rules);
    return guests.map((guest) => {
      const known = rules.customerById[guest.id];
      return [guest.name, known ? waitText(game, known, rules) : MISSING];
    });
  },
  cooking: (rules) => {
    const game = calmGame(rules);
    const most = rules.params.limits.ingredientsPerDish;
    const plain = rules.ingredients.filter((ingredient) => (ingredient.cookTime ?? 1) === 1);
    const dish = (count: number, quantity: number) =>
      Array.from({ length: count }, (_, index) => ({
        ingredientId: plain[index % Math.max(1, plain.length)]?.id ?? "",
        quantity,
      })) as unknown as Parameters<typeof cookingSeconds>[1];
    const time = (count: number, quantity: number) =>
      durationText(realSeconds(cookingSeconds(game, dish(count, quantity), rules), rules));
    return [
      [t("1 ingredient, 1 portion"), time(1, 1)],
      [t("3 ingredients, 2 portions each"), time(3, 2)],
      [t("Largest dish"), time(most, rules.params.limits.unitsPerIngredient)],
      [t("Speed with one stove upgrade"), `×${Number(cookSpeedMultiplier({ upgrades: { better_stove: 1 } }, rules).toFixed(2))}`],
    ];
  },
  contribution: (rules) => {
    const { limits, freshness, difficulty } = rules.params;
    const lines: Lines = Array.from({ length: limits.unitsPerIngredient }, (_, index) => [
      index === 0 ? t("1 portion") : t("{count} portions", { count: index + 1 }),
      `×${Number(quantityWeight(index + 1, rules).toFixed(2))}`,
    ]);
    for (const level of [100, 50, 0]) {
      lines.push([t("At freshness {count}", { count: level }), `×${Number(freshnessMultiplier(level, rules).toFixed(3))}`]);
    }
    const nightly = freshness.enabled ? 3 * difficulty.freshnessLoss : 0;
    lines.push([
      t("Nights until half fresh"),
      nightly > 0 ? t("about {count}", { count: Math.ceil(50 / nightly) }) : t("never"),
    ]);
    return lines;
  },
  scoring: (rules, { guests, dish, target }) =>
    guests.map((guest) => {
      const known = rules.customerById[guest.id];
      const recipe = knownDish(rules, dish);
      if (!known || recipe.length === 0) return [guest.name, MISSING];
      const result = evaluateDish(recipe, contextFor(rules, known, target(rules, known)), rules);
      return [guest.name, `${result.score}`];
    }),
  cravings: (rules, { guests }) =>
    guests.map((guest) => {
      const known = rules.customerById[guest.id];
      return [guest.name, known ? targetToText(targetFor(rules, known), rules) : MISSING];
    }),
  income: (rules, { dish, dishGuest, target }) => {
    const guest = dishGuest && rules.customerById[dishGuest.id];
    const recipe = knownDish(rules, dish);
    if (!guest || recipe.length === 0) return [];
    const evaluation = evaluateDish(recipe, contextFor(rules, guest, target(rules, guest)), rules);
    const pay = (score: number) => {
      const reward = calculateOrderReward(
        recipe,
        { ...evaluation, score, grade: score >= rules.params.scoring.perfect ? "perfect" : "good" },
        {
          archetype: guest,
          patienceRemaining: guest.patience,
          patienceMax: guest.patience,
          event: null,
          rewardMultiplier: 1,
          difficultyReward: 1,
        },
        rules,
      );
      return reward.coins + (rules.params.economy.tipsPaid ? reward.tip : 0);
    };
    const game = calmGame(rules);
    const cost = recipe.reduce((sum, item) => {
      const ingredient = rules.ingredientById[item.ingredientId];
      return sum + (ingredient ? marketQuote(game, ingredient, item.quantity, rules).total : 0);
    }, 0);
    return [
      [t("Perfect dish"), formatCoins(pay(100))],
      [t("Decent dish"), formatCoins(pay(70))],
      [t("Its ingredients cost"), formatCoins(cost)],
      [t("Left after a decent dish"), formatCoins(pay(70) - cost)],
    ];
  },
  market: (rules, { dish }) => {
    const calm = calmGame(rules);
    const known = knownDish(rules, dish).slice(0, 2);
    const lines: Lines = [];
    for (const item of known) {
      const ingredient = rules.ingredientById[item.ingredientId];
      if (!ingredient) continue;
      for (const [quantity, day] of [[1, 1], [10, 1], [1, 30]] as const) {
        lines.push([
          day === 1
            ? t("{name} ×{count}", { name: ingredient.name, count: quantity })
            : t("{name} on day {day}", { name: ingredient.name, day }),
          formatCoins(marketQuote({ ...calm, day }, ingredient, quantity, rules).total),
        ]);
      }
    }
    return lines;
  },
  costs: (rules) => {
    const game = calmGame(rules);
    const at = (level: number, dishes: number) =>
      formatCoins(sumCosts(runningCosts({ ...game, level, daily: { ...game.daily, dishesCooked: dishes } }, rules)));
    return [
      [t("Starting coins"), formatCoins(rules.params.economy.startingCoins)],
      [t("A day at level 1, 10 dishes"), at(1, 10)],
      [t("A day at level 5, 20 dishes"), at(5, 20)],
      [t("Tax on profit"), formatUnit(rules.params.upkeep.tax, "percent")],
      [t("Allowed debt"), formatCoins(rules.params.economy.overdraft)],
    ];
  },
  levels: (rules) => {
    const { progression } = rules.params;
    const points = (value: number) => t("{count} reputation", { count: value });
    return [
      [t("Level 2"), points(progression.level2)],
      [t("Level 4"), points(progression.level4)],
      [t("Level 8"), points(progression.level8)],
      [t("2 stars"), points(progression.star2)],
      [t("5 stars"), points(progression.star5)],
    ];
  },
  reputation: (rules, { guests }) => {
    const guest = guests.find((entry) => rules.customerById[entry.id] && !entry.special);
    const known = guest && rules.customerById[guest.id];
    const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");
    if (!known) return [];
    const multiplier = reputationMultiplier(calmGame(rules), rules);
    return [
      [t("Perfect dish"), signed(reputationForGrade("perfect", known, multiplier, rules))],
      [t("Good dish"), signed(reputationForGrade("good", known, multiplier, rules))],
      [t("Terrible dish"), signed(reputationForGrade("terrible", known, multiplier, rules))],
      [t("Guest leaves hungry"), signed(reputationPenaltyForLostCustomer(rules))],
    ];
  },
  loyalty: (rules, { guests }) => {
    const known = guests.map((guest) => rules.customerById[guest.id]).find(Boolean);
    const { maxLoyalty, requestChance } = rules.params.guests;
    if (!known) return [];
    const visitsWith = (score: number) => {
      let relationship: Parameters<typeof relationshipAfterVisit>[0];
      for (let visits = 1; visits <= 60; visits++) {
        relationship = relationshipAfterVisit(
          relationship,
          { score, feedback: "", dishName: "", day: visits, archetype: known },
          rules,
        );
        if (relationship.loyalty >= maxLoyalty) return t("{count} visits", { count: visits });
      }
      return t("never");
    };
    return [
      [t("Highest loyalty"), String(maxLoyalty)],
      [t("Reached with perfect dishes after"), visitsWith(100)],
      [t("Reached with great dishes after"), visitsWith(rules.params.scoring.great)],
      [t("Special requests"), formatUnit(requestChance, "percent")],
    ];
  },
  events: (rules) => [
    [t("Days with an event, of 30"), t("about {count}", { count: Math.round(expectedEventDays(rules)) })],
    [t("Most events in one day"), String(rules.params.limits.dailyEvents)],
    [t("Events in the pool"), String(rules.events.filter((event) => (event.weight ?? 1) > 0).length)],
  ],
  stars: (rules) => {
    if (!rules.params.stories.enabled) return [[t("Star guests"), t("Off")]];
    const calm = calmGame(rules);
    const lines: Lines = [[t("Visits on a normal day"), t("about {count}", { count: expectedStars(rules) })]];
    for (const level of [1, 8]) {
      const scenes = STORY_SCENES.filter((scene) => scene.level === level).sort((a, b) => a.need - b.need);
      // The easiest and the hardest scene are enough. Each one searches for the best dish.
      const needs = [scenes[0], scenes[scenes.length - 1]].map(
        (scene) => openOffer({ ...calm, level }, scene, rules).stories?.open?.need ?? 0,
      );
      lines.push(
        [t("Points asked for at level {level}", { level }), spread(needs)],
        [t("Coins for a success at level {level}", { level }), spread(scenes.map((scene) => storyReward(scene, "won", false, level, rules).coins))],
      );
    }
    return lines;
  },
  calendar: (rules) => {
    const lines: Lines = [];
    if (rules.params.seasons.enabled) {
      const year = rules.seasons.reduce((sum, season) => sum + season.days, 0);
      lines.push([t("Length of a year"), formatUnit(year, "days")]);
      for (const day of [1, 15, 29]) lines.push([t("Day {day}", { day }), seasonForDay(day, rules)?.season.name ?? MISSING]);
    } else lines.push([t("Seasons"), t("Off")]);
    if (rules.params.weather.enabled) {
      const days = 200;
      const count = new Map<string, number>();
      for (let day = 1; day <= days; day++) {
        const weather = weatherForDay(SEED, day, seasonForDay(day, rules)?.season ?? null, rules);
        if (weather) count.set(weather.name, (count.get(weather.name) ?? 0) + 1);
      }
      for (const [name, hits] of [...count].sort((a, b) => b[1] - a[1]).slice(0, 5)) {
        lines.push([name, formatUnit(Math.round((hits / days) * 100) / 100, "percent")]);
      }
    } else lines.push([t("Weather"), t("Off")]);
    return lines;
  },
  eco: (rules) => {
    const day = (waste: number, lost: number, impact: number, local: number) =>
      String(
        ecoScoreForDay({ ...createEmptyDaily(), served: 12, dishesCooked: 12, waste, failed: lost }, rules, {
          averageImpact: impact,
          localShare: local,
        }),
      );
    return [
      [t("A clean day"), day(0, 0, 0, 0)],
      [t("Three portions wasted"), day(3, 0, 0, 0)],
      [t("Two guests lost"), day(0, 2, 0, 0)],
      [t("Only local ingredients"), day(3, 0, 0, 1)],
    ];
  },
  capacity: (rules) => {
    const game = calmGame(rules);
    return [
      [t("Seats"), String(seatCapacity(game, rules))],
      [t("Seats with Extra Tables"), String(seatCapacity({ upgrades: { ...game.upgrades, extra_tables: 1 } }, rules))],
      [t("Cooking stations"), String(stationCount(game, rules))],
      [t("Portions per shelf"), String(stockCap(game, rules))],
    ];
  },
  upgrades: (rules) => {
    const upgrade = rules.upgrades[0];
    const employee = rules.employees[0];
    const lines: Lines = [];
    if (upgrade) lines.push([upgrade.name, formatCoins(upgradeCost(upgrade, 0, rules))]);
    if (employee) {
      lines.push([t("Hire {name}", { name: employee.name }), formatCoins(employeeHireCost(employee, rules))]);
      lines.push([t("Salary of {name}", { name: employee.name }), formatCoins(employeeSalary(employee, 1, rules))]);
    }
    return lines;
  },
};

const multiplierText = (value: number) => `×${Number(value.toFixed(2))}`;

function flavorText(recipe: RecipeItemInput[], rules: Ruleset): string {
  const { flavors } = computeDish(recipe, rules);
  const parts = FLAVOR_ORDER.filter((flavor) => flavors[flavor] > 0).map(
    (flavor) => `${rules.flavors[flavor].label} ${flavors[flavor]}`,
  );
  return parts.length > 0 ? parts.join(", ") : t("A blank plate.");
}

/** The flavors an ingredient brings, strongest first. Equal strength keeps the usual order. */
function strongestFlavors(ingredient: Ingredient, rules: Ruleset): string[] {
  return FLAVOR_ORDER.filter((flavor) => rules.flavors[flavor].enabled && ingredient.flavors[flavor] > 0)
    .sort((a, b) => ingredient.flavors[b] - ingredient.flavors[a])
    .map((flavor) => rules.flavors[flavor].label);
}

/** What an event, a kind of weather, or a season does to service, from the real modifier pipeline. */
function worldLines(rules: Ruleset, change: (game: GameProgress) => GameProgress): Lines {
  const calm = calmGame(rules);
  const base = serviceModifiers({ ...calm, timeMinute: 720 }, rules);
  const now = serviceModifiers(change({ ...calm, timeMinute: 720 }), rules);
  return (Object.keys(MODIFIER_LABELS) as ModifierKey[])
    .filter((key) => Math.abs(now[key] / base[key] - 1) > 0.001)
    .map((key) => [t(MODIFIER_LABELS[key]), multiplierText(now[key] / base[key])]);
}

const ENTRY_LINES: Partial<Record<ContentListKey, (id: string, rules: Ruleset) => Lines>> = {
  ingredients: (id, rules) => {
    const ingredient = rules.ingredientById[id];
    if (!ingredient) return [];
    const game = calmGame(rules);
    const { freshness, difficulty } = rules.params;
    const nightly = freshness.enabled
      ? (ingredient.decayRate ?? rules.categoryByKey[ingredient.category]?.decay ?? 3) *
        difficulty.freshnessLoss *
        freshnessDecayMultiplier(game, rules, ingredient.refrigerated !== false)
      : 0;
    const after = (nights: number) => String(Math.max(0, Math.round(boughtFreshness(ingredient) - nightly * nights)));
    const [primary, secondary] = strongestFlavors(ingredient, rules);
    return [
      [t("Primary flavor"), primary ?? t("None")],
      [t("Secondary flavor"), secondary ?? t("None")],
      [t("Price"), formatCoins(marketQuote(game, ingredient, 1, rules).total)],
      [t("Price for 10"), formatCoins(marketQuote(game, ingredient, 10, rules).total)],
      [t("Two portions taste like"), flavorText([{ ingredientId: id, quantity: Math.min(2, rules.params.limits.unitsPerIngredient), freshness: 100 }], rules)],
      [t("Freshness after 3 nights"), after(3)],
      [t("Freshness after 7 nights"), after(7)],
      [t("Unlocked at"), t("Level {level}", { level: ingredient.unlockLevel }) + ` · ${levelTitle(ingredient.unlockLevel, rules)}`],
      [t("Pairings"), String(rules.synergies.filter((rule) => rule.ingredients.includes(id)).length)],
    ];
  },
  customers: (id, rules) => {
    const guest = rules.customerById[id];
    if (!guest) return [];
    const game = calmGame(rules);
    const traits = combinedTraits(guest, rules);
    const level = Math.max(guest.unlockLevel, 1);
    const draws = 300;
    let hits = 0;
    if (guest.enabled !== false) {
      for (let draw = 0; draw < draws; draw++) {
        const picked = chooseCustomerArchetype(
          mulberry32(makeSeed(SEED, draw, "guest")),
          { level, day: 3, activeArchetypes: [], servedSpecialsToday: [], returning: false },
          rules,
        );
        if (picked?.id === id) hits += 1;
      }
    }
    const craving = (salt: string) => targetToText(generateFlavorTarget(guest, mulberry32(makeSeed(SEED, id, salt)), level, rules), rules);
    return [
      [t("Waits"), waitText(game, guest, rules)],
      [t("Share of guests at level {level}", { level }), formatUnit(Math.round((hits / draws) * 100) / 100, "percent")],
      [t("Pays"), multiplierText(guest.tipMultiplier * traits.spending)],
      [t("Tips"), multiplierText(traits.tip)],
      [t("Score bonus"), String(Number(((guest.tolerance + traits.tolerance) * rules.params.scoring.personality).toFixed(1)))],
      [t("Might ask for"), craving("first")],
      [t("Or for"), craving("second")],
    ];
  },
  synergies: (id, rules) => {
    const rule = rules.snapshot.content.synergies.find((entry) => entry.id === id);
    if (!rule) return [];
    const recipe = rule.ingredients
      .filter((ingredientId) => rules.ingredientById[ingredientId])
      .map((ingredientId) => ({ ingredientId, quantity: Math.min(2, rules.params.limits.unitsPerIngredient), freshness: 100 }));
    const dish = computeDish(recipe, rules);
    return [
      [t("Two portions of each"), flavorText(recipe, rules)],
      [t("Pairings in that dish"), dish.synergies.map((hit) => hit.label).join(", ") || t("None")],
      [t("Dish quality"), formatUnit(Math.round(dish.quality * 100) / 100, "percent")],
    ];
  },
  events: (id, rules) => {
    const event = rules.eventById[id];
    if (!event) return [];
    const starts = eventCalendar(rules, 120, SEED).filter((events) => events.some((entry) => entry.id === id && entry.starts));
    return [
      [t("Starts, in 120 days"), t("about {count} times", { count: starts.length })],
      ...worldLines(rules, (game) => ({ ...game, event: { ...runtimeEvent(event), startMinute: 0, endMinute: 1440 } })),
    ];
  },
  weather: (id, rules) => {
    const total = rules.weather.reduce((sum, entry) => sum + entry.weight, 0);
    const weather = rules.weatherById[id];
    if (!weather) return [];
    const weight = weather.enabled === false ? 0 : weather.weight;
    return [
      [t("Chance without seasons"), formatUnit(total > 0 ? Math.round((weight / total) * 100) / 100 : 0, "percent")],
      ...worldLines(rules, (game) => (game.ext ? { ...game, ext: { ...game.ext, weatherId: id } } : game)),
    ];
  },
  seasons: (id, rules) => {
    const season = rules.seasonById[id];
    if (!season) return [];
    const effects = worldLines(rules, (game) =>
      game.ext ? { ...game, ext: { ...game.ext, seasonId: id, seasonDay: 1 } } : game,
    );
    if (season.enabled === false) return effects;
    let start = 1;
    for (const entry of rules.seasons) {
      if (entry.id === id) break;
      start += entry.days;
    }
    return [[t("First year"), t("Day {from} to {to}", { from: start, to: start + season.days - 1 })], ...effects];
  },
  employees: (id, rules) => {
    const employee = rules.employeeById[id];
    if (!employee) return [];
    return [
      [t("Hire"), formatCoins(employeeHireCost(employee, rules))],
      [t("Salary at level 1"), formatCoins(employeeSalary(employee, 1, rules))],
      [t("Salary at the highest level"), formatCoins(employeeSalary(employee, employee.maxLevel, rules))],
      ...(employee.maxLevel > 1
        ? ([[t("First training"), formatCoins(employeeTrainingCost(employee, 1, rules))]] as Lines)
        : []),
    ];
  },
  upgrades: (id, rules) => {
    const upgrade = rules.upgradeById[id];
    if (!upgrade) return [];
    return Array.from({ length: Math.min(10, upgrade.maxLevel) }, (_, level) => [
      t("Level {level}", { level: level + 1 }),
      formatCoins(upgradeCost(upgrade, level, rules)),
    ]);
  },
};

function mergeRows(old: Lines, now: Lines): PreviewRow[] {
  const before = new Map(old);
  const rows = now.map(([label, value]) => ({ label, before: before.get(label) ?? MISSING, after: value }));
  const listed = new Set(now.map(([label]) => label));
  for (const [label, value] of old) if (!listed.has(label)) rows.push({ label, before: value, after: MISSING });
  return rows;
}

/** The same question answered by the original and the edited rules. */
export function comparePreview(topic: PreviewTopic, before: Ruleset, after: Ruleset): PreviewRow[] {
  const guests = sampleGuests(after);
  const dishGuest = guests[Math.floor(guests.length / 2)];
  const samples: Samples = {
    guests,
    target: targetFor,
    dishGuest,
    dish: sampleDish(before, dishGuest, dishGuest ? targetFor(before, dishGuest) : null),
  };
  return mergeRows(TOPICS[topic](before, samples), TOPICS[topic](after, samples));
}

/** What one authored entry does, before and after the edits. */
export function compareEntry(list: ContentListKey, id: string, before: Ruleset, after: Ruleset): PreviewRow[] {
  const lines = ENTRY_LINES[list];
  return lines ? mergeRows(lines(id, before), lines(id, after)) : [];
}
