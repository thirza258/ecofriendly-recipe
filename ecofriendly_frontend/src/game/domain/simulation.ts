import type {
  CookingSlot,
  CookingSlot as Slot,
  CustomerArchetype,
  CustomerVisit,
  CustomGameOptions,
  CustomProgress,
  DailyEventDefinition,
  DailyStats,
  GameProgress,
  NewGameOptions,
  Relationship,
} from "./types";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { applyTally, runRules } from "./configuration/ruleEngine";
import { emptyLedgerDay, emptyTotals } from "./bookkeeping";
import { GAME_CONFIG, difficultyFor, levelForReputation, starsForReputation } from "./config";
import { boughtFreshness, createInitialInventory, ingredientUnlocked } from "./ingredients";
import { chooseCustomerArchetype, combinedTraits } from "./customers";
import { generateFlavorTarget, generateRiddle, relationshipGreeting } from "./orders";
import { createEmptyDaily, createEmptyLifetime } from "./economy";
import { eventsForDay, pickSeasonalIngredients } from "./events";
import { guestFacts } from "./flavorEngine";
import { marketStatus, roomFor, shelfLimit } from "./market";
import {
  freshnessDecayMultiplier,
  morningRestockers,
  patienceMaxMultiplier,
  returnMultiplier,
  seatCapacity,
  stationCount,
} from "./upgrades";
import {
  currentSeason,
  gameFacts,
  seasonForDay,
  serviceModifiers,
  todaysEvents,
  weatherForDay,
} from "./world";
import { chance, makeSeed, mulberry32, pick, randInt, uid } from "./rng";

export interface SpawnResult {
  game: GameProgress;
  visit: CustomerVisit | null;
  archetypeId?: string;
  returning?: boolean;
}

export interface LevelUnlockResult {
  game: GameProgress;
  unlockedIngredientIds: string[];
}

/**
 * Next generated ID. Configured games count their IDs instead of drawing them
 * from the clock, so replaying the same actions produces the same save.
 */
export function issueId(
  game: GameProgress,
  prefix: string,
): { id: string; ext: CustomProgress | undefined } {
  if (!game.ext) return { id: uid(prefix), ext: undefined };
  const issued = game.ext.issued + 1;
  return { id: `${prefix}_${String(issued).padStart(6, "0")}`, ext: { ...game.ext, issued } };
}

export function createEmptySlot(index: number): CookingSlot {
  return {
    id: `station_${index + 1}`,
    index,
    visitId: null,
    ingredients: [],
    phase: "assembling",
    cookElapsed: 0,
    cookDuration: 0,
    readyAtMinute: null,
    quality: null,
    lastAction: null,
  };
}

export function syncSlotCount(game: GameProgress, count: number): GameProgress {
  if (game.slots.length === count) return game;
  const slots = [...game.slots];
  if (slots.length < count) {
    for (let i = slots.length; i < count; i++) slots.push(createEmptySlot(i));
  } else {
    slots.splice(count);
  }
  return { ...game, slots };
}

export function createNewGame(options: NewGameOptions, rules: Ruleset): GameProgress {
  rules ??= OFFICIAL_RULES;
  const { time, economy, progression, events } = rules.params;
  const now = new Date().toISOString();
  const seed =
    options.seed ??
    Math.floor(Math.random() * 2_000_000_000) + 1_000;
  const inventory = createInitialInventory(rules);
  const initialIds = Object.keys(inventory);
  const seasonal = pickSeasonalIngredients(
    mulberry32(makeSeed(seed, 1, "seasonal")),
    initialIds,
    events.specials,
  );
  // A later starting level comes with the reputation that level needs.
  const reputation = Math.max(
    progression.startingReputation,
    rules.levels[progression.startingLevel - 1].reputation,
  );
  const level = Math.max(progression.startingLevel, levelForReputation(reputation, rules));

  const game: GameProgress = {
    id: uid("restaurant"),
    createdAt: now,
    updatedAt: now,
    chefName: options.chefName.trim() || "Chef",
    restaurantName: options.restaurantName.trim() || rules.params.restaurant.name,
    difficulty: options.difficulty,
    seed,
    day: 1,
    timeMinute: time.openMinute,
    coins: economy.startingCoins,
    reputation,
    level,
    stars: starsForReputation(reputation, rules),
    inventory,
    discovered: [],
    customers: [],
    slots: Array.from({ length: stationCount({ upgrades: {} }, rules) }, (_, index) =>
      createEmptySlot(index),
    ),
    servedLog: [],
    relationships: {},
    upgrades: {},
    employees: {},
    achievements: [],
    stats: createEmptyLifetime(),
    daily: createEmptyDaily(),
    reports: [],
    nextArrivalMinute: time.openMinute + time.firstArrivalDelay,
    visitCounter: 0,
    selectedCustomerId: null,
    selectedSlotId: null,
    event: eventsForDay(seed, 1, level, rules)[0] ?? null,
    seasonal,
    pendingReport: null,
    dailySpecialsServed: [],
    version: GAME_CONFIG.saveVersion,
  };
  return game;
}

/** Start a configured game. Its extra state lives in `ext`, which Story never has. */
export function createCustomGame(options: CustomGameOptions, rules: Ruleset): GameProgress {
  const base = createNewGame({ ...options, difficulty: "classic" }, rules);
  const { start } = rules.snapshot.content;
  const { progression } = rules.params;
  const game: GameProgress = {
    ...base,
    id: `custom_${options.seed}`,
    upgrades: { ...start.upgrades },
    employees: Object.fromEntries(
      Object.entries(start.staff).map(([id, level]) => [id, { level, days: 0 }]),
    ),
    event: null,
    ext: {
      carry: 0,
      issued: 0,
      guestsToday: 0,
      queue: [],
      turnedAway: 0,
      weatherId: null,
      seasonId: null,
      seasonDay: 0,
      eventSeed: options.eventSeed ?? options.seed,
      extraEvents: [],
      eventDays: {},
      pace: 0,
      impactToday: 0,
      localToday: 0,
      itemsToday: 0,
      today: emptyLedgerDay(1),
      ledger: [],
      totals: emptyTotals(),
      inventoryFactor: 1,
      guests: {},
      synergiesFound: [],
      unlockedByRule: [],
      skillPoints: progression.trees ? (base.level - 1) * progression.pointsPerLevel : 0,
      skills: [],
      lossStreak: 0,
      insolvent: false,
      peakReputation: base.reputation,
      daysClosedEarly: 0,
      ingredientsUsed: {},
      goals: [],
      outcome: "playing",
      outcomeReason: "",
    },
  };
  const opened = planDay(syncSlotCount(game, stationCount(game, rules)), 1, rules);
  const bonus = eventFreshness(opened);
  return bonus !== 0 && rules.params.freshness.enabled
    ? { ...opened, inventory: freshen(opened.inventory, bonus, rules) }
    : opened;
}

/** Freshness that events add on the morning they start. Later days of a long event add nothing. */
function eventFreshness(today: GameProgress, yesterday?: GameProgress): number {
  return todaysEvents(today)
    .filter((event) => (yesterday?.ext?.eventDays[event.id] ?? 1) <= 1)
    .reduce((sum, event) => sum + event.freshnessBonus, 0);
}

function freshen(
  inventory: GameProgress["inventory"],
  bonus: number,
  rules: Ruleset,
): GameProgress["inventory"] {
  return Object.fromEntries(
    Object.entries(inventory).map(([id, stock]) => {
      const highest = rules.ingredientById[id]?.maxFreshness ?? 100;
      return [id, { ...stock, freshness: Math.max(0, Math.min(highest, stock.freshness + bonus)) }];
    }),
  );
}

/**
 * Choose the day's events, weather, season, and specials.
 * Each has its own seed stream, so changing one never reshuffles another.
 */
export function planDay(game: GameProgress, day: number, rules: Ruleset): GameProgress {
  const { ext } = game;
  if (!ext) {
    const event = eventsForDay(game.seed, day, game.level, rules)[0] ?? null;
    return { ...game, day, event, seasonal: pickSpecials(game, day, rules) };
  }

  const calendar = seasonForDay(day, rules);
  const weather = weatherForDay(ext.eventSeed, day, calendar?.season ?? null, rules);
  let next: GameProgress = {
    ...game,
    day,
    event: null,
    ext: {
      ...ext,
      weatherId: weather?.id ?? null,
      seasonId: calendar?.season.id ?? null,
      seasonDay: calendar?.dayOfSeason ?? 0,
      extraEvents: [],
    },
  };
  const eventDays: Record<string, number> = {};
  const running: DailyEventDefinition[] = [];
  for (const event of todaysEvents(game)) {
    const left = (ext.eventDays[event.id] ?? 1) - 1;
    if (left <= 0) continue;
    running.push(event);
    eventDays[event.id] = left;
  }
  const events = eventsForDay(ext.eventSeed, day, game.level, rules, {
    // Nothing has happened yet on the new day, but long events are still going on.
    facts: {
      ...gameFacts({ ...next, daily: createEmptyDaily() }, rules),
      "event.id": running.map((event) => event.id),
    },
    chance: (weather?.eventChance ?? 1) * (calendar?.season.eventChance ?? 1),
    running,
  });
  for (const event of events) {
    eventDays[event.id] ??= rules.eventById[event.id]?.durationDays ?? 1;
  }
  next = {
    ...next,
    event: events[0] ?? null,
    ext: {
      ...(next.ext as CustomProgress),
      extraEvents: events.slice(1),
      eventDays: Object.fromEntries(events.map((event) => [event.id, eventDays[event.id]])),
    },
  };
  return { ...next, seasonal: pickSpecials(next, day, rules) };
}

function pickSpecials(game: GameProgress, day: number, rules: Ruleset): string[] {
  const available = rules.ingredients
    .filter((ingredient) => marketStatus(game, ingredient, rules) === "available")
    .map((ingredient) => ingredient.id);
  return pickSeasonalIngredients(
    mulberry32(makeSeed(game.seed, day, "seasonal")),
    available,
    rules.params.events.specials,
  );
}

export function freeSeatIndices(game: GameProgress, rules: Ruleset): number[] {
  rules ??= OFFICIAL_RULES;
  if (game.customers.length >= rules.params.limits.activeGuests) return [];
  const capacity = seatCapacity(game, rules);
  const occupied = new Set(game.customers.map((customer) => customer.seatIndex));
  const seats: number[] = [];
  for (let i = 0; i < capacity; i++) {
    if (!occupied.has(i)) seats.push(i);
  }
  return seats;
}

/** Whether a rush-hour window covers this minute. */
export function inRushHour(minute: number, rules: Ruleset): boolean {
  const { lunchStart, lunchEnd, dinnerStart, dinnerEnd } = rules.params.arrivals;
  return (
    (minute >= lunchStart && minute < lunchEnd) || (minute >= dinnerStart && minute < dinnerEnd)
  );
}

/** Minutes until the next guest, before difficulty, events, and level. */
function baseArrivalGap(minute: number, rng: () => number, rules: Ruleset): number {
  const { arrivals } = rules.params;
  if (arrivals.mode === "fixed") return arrivals.fixedGap;
  if (arrivals.mode === "chance") {
    // Repeated checks with the same odds, resolved with a single draw.
    if (arrivals.chance >= 1) return arrivals.chanceEvery;
    const checks = 1 + Math.floor(Math.log(1 - rng()) / Math.log(1 - arrivals.chance));
    return Math.min(1440, checks * arrivals.chanceEvery);
  }
  const gap = randInt(rng, arrivals.gapMin, arrivals.gapMax);
  if (arrivals.mode !== "rush") return gap;
  return gap / (inRushHour(minute, rules) ? arrivals.rushRate : arrivals.quietRate);
}

export function nextArrivalGap(
  game: GameProgress,
  rng: () => number,
  rules: Ruleset,
  /** The guest who just arrived, for rules about who follows whom. */
  arrived?: CustomerArchetype,
): number {
  rules ??= OFFICIAL_RULES;
  const { arrivals } = rules.params;
  const modifiers = difficultyFor(game, rules);
  const demand = serviceModifiers(game, rules).arrivals;
  const levelSpeedup =
    1 - Math.min(arrivals.levelSpeedupCap, (game.level - 1) * arrivals.levelSpeedup);
  let gap =
    (baseArrivalGap(game.timeMinute, rng, rules) * modifiers.spawn * levelSpeedup) /
    // Story Mode never lets a quiet day more than double the wait.
    Math.max(game.ext ? 0.05 : 0.5, demand);
  if (rules.rules.some((rule) => rule.trigger === "guest")) {
    const tally = runRules(rules.rules, "guest", {
      ...gameFacts(game, rules),
      ...(arrived ? guestFacts(arrived, game.relationships[arrived.id]?.loyalty ?? 0, rules) : {}),
    });
    gap = applyTally(tally, "guest.gap", gap);
  }
  // Nobody arrives later than the day lasts, however rare guests are.
  return Math.max(arrivals.minimumGap, Math.min(1440, Math.round(gap)));
}

/**
 * Create the next customer at the first available seat.
 * Returns the same game object if there is no room or nobody available.
 */
export function spawnCustomer(game: GameProgress, rules: Ruleset): SpawnResult {
  rules ??= OFFICIAL_RULES;
  const freeSeats = freeSeatIndices(game, rules);
  if (freeSeats.length === 0) return { game, visit: null };

  const seatIndex = freeSeats[0];
  const spawnSeed = makeSeed(game.seed, game.day, game.visitCounter, "spawn");
  const archetypeRng = mulberry32(spawnSeed);
  const activeArchetypes = game.customers.map((customer) => customer.archetypeId);
  const forced = todaysEvents(game)
    .map((event) => event.forceArchetype)
    .filter((id): id is string => Boolean(id));
  const archetype = chooseCustomerArchetype(
    archetypeRng,
    {
      level: game.level,
      day: game.day,
      activeArchetypes,
      servedSpecialsToday: game.dailySpecialsServed,
      // An event guarantees one visit, not every free seat of the day.
      forcedArchetypes: game.ext ? forced.filter((id) => !game.dailySpecialsServed.includes(id)) : forced,
      returning: true,
      relationships: game.relationships,
      unlockedByRule: game.ext?.unlockedByRule,
      ...(game.ext ? { returnRate: returnMultiplier(game, rules) } : {}),
    },
    rules,
  );

  if (!archetype) return { game, visit: null };

  const detailRng = mulberry32(makeSeed(spawnSeed, "detail"));
  const target = generateFlavorTarget(
    archetype,
    detailRng,
    game.level,
    rules,
    currentSeason(game, rules)?.cravings,
  );
  const riddle = generateRiddle(target, archetype, detailRng, rules);
  const relationship = game.relationships[archetype.id];
  const returning = Boolean(relationship && relationship.visits > 0);
  const maxPatience = patienceFor(game, archetype, rules);

  const note = returning
    ? relationshipGreeting(
        archetype,
        relationship?.lastScore ?? 0,
        relationship?.lastDish,
        detailRng,
      )
    : undefined;
  const { id, ext } = issueId(game, "guest");
  const request = chooseRequest(game, archetype, makeSeed(spawnSeed, "request"), rules);

  const visit: CustomerVisit = {
    id,
    archetypeId: archetype.id,
    seatIndex,
    state: "waiting",
    patience: maxPatience,
    maxPatience,
    seatedAtMinute: game.timeMinute,
    target,
    riddle,
    returning,
    relationshipNote: note,
    mood: "neutral",
    ...(request ? { request } : {}),
  };

  const daily = {
    ...game.daily,
    maxSeated: Math.max(game.daily.maxSeated, game.customers.length + 1),
  };
  const stats = {
    ...game.stats,
    maxSeated: Math.max(game.stats.maxSeated, game.customers.length + 1),
  };

  return {
    game: {
      ...game,
      customers: [...game.customers, visit],
      visitCounter: game.visitCounter + 1,
      daily,
      stats,
      selectedCustomerId: game.selectedCustomerId ?? visit.id,
      updatedAt: new Date().toISOString(),
      ...(ext
        ? {
            ext,
            // Story Mode notes special guests when they are served, so one who leaves can return.
            dailySpecialsServed:
              (archetype.special || forced.includes(archetype.id)) &&
              !game.dailySpecialsServed.includes(archetype.id)
                ? [...game.dailySpecialsServed, archetype.id]
                : game.dailySpecialsServed,
          }
        : {}),
    },
    visit,
    archetypeId: archetype.id,
    returning,
  };
}

/** Patience a guest starts with, after every modifier in effect. */
export function patienceFor(
  game: GameProgress,
  archetype: CustomerArchetype,
  rules: Ruleset,
): number {
  let patience =
    archetype.patience *
    difficultyFor(game, rules).patience *
    patienceMaxMultiplier(game, rules) *
    serviceModifiers(game, rules).patience *
    combinedTraits(archetype, rules).patience;
  if (rules.rules.some((rule) => rule.trigger === "guest")) {
    const tally = runRules(rules.rules, "guest", {
      ...gameFacts(game, rules),
      ...guestFacts(archetype, game.relationships[archetype.id]?.loyalty ?? 0, rules),
    });
    patience = applyTally(tally, "guest.patience", patience);
  }
  return Math.max(1, Math.round(patience));
}

/** An ingredient a loyal guest hopes for, if this profile has requests. */
function chooseRequest(
  game: GameProgress,
  archetype: CustomerArchetype,
  seed: number,
  rules: Ruleset,
): string | undefined {
  const { requestChance, requestLoyalty } = rules.params.guests;
  if (requestChance <= 0) return undefined;
  if ((game.relationships[archetype.id]?.loyalty ?? 0) < requestLoyalty) return undefined;
  const rng = mulberry32(seed);
  if (!chance(rng, requestChance)) return undefined;
  // Only ask for something the kitchen can have, and that the guest would enjoy.
  const wanted = rules.ingredients.filter(
    (ingredient) =>
      marketStatus(game, ingredient, rules) === "available" &&
      !archetype.disliked.some((flavor) => ingredient.flavors[flavor] >= 2),
  );
  return wanted.length > 0 ? pick(rng, wanted).id : undefined;
}

export function applyLevelUnlocks(
  game: GameProgress,
  previousLevel: number,
  rules: Ruleset,
): LevelUnlockResult {
  rules ??= OFFICIAL_RULES;
  const { progression } = rules.params;
  const newLevel = levelForReputation(game.reputation, rules);
  if (newLevel <= previousLevel) {
    return {
      game: {
        ...game,
        level: Math.max(previousLevel, newLevel),
        stars: starsForReputation(game.reputation, rules),
      },
      unlockedIngredientIds: [],
    };
  }

  const unlocked = newlyUnlocked(game, { ...game, level: newLevel }, rules);
  return {
    game: {
      ...game,
      inventory: stockNewIngredients(game, unlocked, rules),
      level: newLevel,
      stars: starsForReputation(game.reputation, rules),
      updatedAt: new Date().toISOString(),
      ...(game.ext && progression.trees
        ? {
            ext: {
              ...game.ext,
              skillPoints:
                game.ext.skillPoints + (newLevel - previousLevel) * progression.pointsPerLevel,
            },
          }
        : {}),
    },
    unlockedIngredientIds: unlocked,
  };
}

/** Ingredients a change puts within reach, such as a new level or a learned skill. */
export function newlyUnlocked(before: GameProgress, after: GameProgress, rules: Ruleset): string[] {
  return rules.ingredients
    .filter((entry) => !ingredientUnlocked(entry, before, rules) && ingredientUnlocked(entry, after, rules))
    .map((entry) => entry.id);
}

/** Sample stock for ingredients that were just unlocked. */
export function stockNewIngredients(
  game: GameProgress,
  ids: readonly string[],
  rules: Ruleset,
): GameProgress["inventory"] {
  const inventory = { ...game.inventory };
  for (const id of ids) {
    const ingredient = rules.ingredientById[id];
    if (!ingredient) continue;
    const existing = inventory[id];
    const sample = Math.min(
      rules.params.progression.unlockStock,
      shelfLimit(game, ingredient, rules),
    );
    inventory[id] = {
      ...existing,
      quantity: Math.max(existing?.quantity ?? 0, sample),
      freshness: Math.max(existing?.freshness ?? 0, boughtFreshness(ingredient)),
    };
  }
  return inventory;
}

export interface OvernightStock {
  inventory: GameProgress["inventory"];
  /** Units thrown away because they spoiled. */
  spoiled: Array<{ ingredientId: string; quantity: number }>;
}

/** Age the pantry by one night. `game` already carries the new day's world. */
export function decayInventory(
  game: GameProgress,
  extraFreshness: number,
  rules: Ruleset,
): OvernightStock {
  rules ??= OFFICIAL_RULES;
  const { freshness: settings, difficulty } = rules.params;
  const spoiled: OvernightStock["spoiled"] = [];
  if (!settings.enabled) return { inventory: game.inventory, spoiled };
  const chilled = freshnessDecayMultiplier(game, rules);
  const shelved = freshnessDecayMultiplier(game, rules, false);
  // The night belongs to the whole day ahead, whatever the hours of its events.
  const worldDecay = serviceModifiers(game, rules, true).decay;
  const inventory: GameProgress["inventory"] = {};
  for (const [id, stock] of Object.entries(game.inventory)) {
    const ingredient = rules.ingredientById[id];
    const baseDecay =
      ingredient?.decayRate ?? rules.categoryByKey[ingredient?.category ?? "spices"]?.decay ?? 3;
    const multiplier = ingredient?.refrigerated === false ? shelved : chilled;
    const seasonalBonus = game.seasonal.includes(id) ? settings.seasonalBonus : 0;
    const freshness = Math.max(
      0,
      Math.min(
        ingredient?.maxFreshness ?? 100,
        stock.freshness -
          baseDecay * multiplier * difficulty.freshnessLoss * worldDecay +
          extraFreshness +
          seasonalBonus,
      ),
    );
    if (
      ingredient?.spoilEffect === "discard" &&
      stock.quantity > 0 &&
      freshness <= (ingredient.spoilAt ?? 0)
    ) {
      spoiled.push({ ingredientId: id, quantity: stock.quantity });
      inventory[id] = { quantity: 0, freshness: boughtFreshness(ingredient) };
      continue;
    }
    inventory[id] = { ...stock, freshness: Math.round(freshness * 10) / 10 };
  }
  return { inventory, spoiled };
}

/** Whoever has the morning restock skill tops up a few low shelves. */
function morningRestock(game: GameProgress, rules: Ruleset): GameProgress["inventory"] {
  const { restockKinds, restockUnits, restockBelow } = rules.params.service;
  let current = game;
  for (const { id, level } of morningRestockers(game, rules)) {
    const low = rules.ingredients.filter(
      (ingredient) =>
        marketStatus(current, ingredient, rules) === "available" &&
        (current.inventory[ingredient.id]?.quantity ?? 0) <
          Math.min(restockBelow, shelfLimit(current, ingredient, rules)),
    );
    const rng = mulberry32(makeSeed(game.seed, game.day, id));
    const kinds = Math.min(low.length, restockKinds + level);
    for (let i = 0; i < kinds; i++) {
      const index = Math.floor(rng() * low.length);
      const ingredient = low.splice(index, 1)[0];
      if (!ingredient) break;
      const existing = current.inventory[ingredient.id] ?? {
        quantity: 0,
        freshness: boughtFreshness(ingredient),
      };
      const add = Math.min(restockUnits + level, roomFor(current, ingredient, rules));
      current = {
        ...current,
        inventory: {
          ...current.inventory,
          [ingredient.id]: {
            ...existing,
            quantity: existing.quantity + add,
            freshness: Math.max(
              existing.freshness,
              Math.min(90, ingredient.maxFreshness ?? 100),
            ),
          },
        },
      };
    }
  }
  return current.inventory;
}

export interface NextDay {
  game: GameProgress;
  spoiled: OvernightStock["spoiled"];
}

export function beginNextDay(game: GameProgress, rules: Ruleset): NextDay {
  rules ??= OFFICIAL_RULES;
  const { time } = rules.params;
  const planned = planDay({ ...game, timeMinute: time.openMinute }, game.day + 1, rules);
  const { inventory, spoiled } = decayInventory(
    planned,
    eventFreshness(planned, game),
    rules,
  );

  const nextGame: GameProgress = {
    ...planned,
    customers: [],
    slots: Array.from({ length: stationCount(game, rules) }, (_, index) =>
      createEmptySlot(index),
    ),
    nextArrivalMinute: time.openMinute + time.firstArrivalDelay,
    selectedCustomerId: null,
    selectedSlotId: null,
    inventory,
    daily: createEmptyDaily(),
    dailySpecialsServed: [],
    pendingReport: null,
    updatedAt: new Date().toISOString(),
  };
  if (nextGame.ext) {
    nextGame.employees = Object.fromEntries(
      Object.entries(nextGame.employees).map(([id, state]) => [
        id,
        { ...state, days: (state.days ?? 0) + 1 },
      ]),
    );
    nextGame.relationships = fadeLoyalty(nextGame, rules);
    nextGame.ext = {
      ...nextGame.ext,
      carry: 0,
      guestsToday: 0,
      queue: [],
      turnedAway: 0,
      impactToday: 0,
      localToday: 0,
      itemsToday: 0,
      today: emptyLedgerDay(nextGame.day),
    };
  }
  nextGame.inventory = morningRestock(nextGame, rules);
  return { game: nextGame, spoiled };
}

/** Loyalty some guests lose with every day that passes. */
function fadeLoyalty(game: GameProgress, rules: Ruleset): GameProgress["relationships"] {
  return Object.fromEntries(
    Object.entries(game.relationships).map(([id, relationship]) => {
      const decay = rules.customerById[id]?.loyaltyDecay ?? 0;
      return [
        id,
        decay > 0
          ? {
              ...relationship,
              loyalty: Math.max(0, Math.round((relationship.loyalty - decay) * 10) / 10),
            }
          : relationship,
      ];
    }),
  );
}

export function relationshipAfterVisit(
  old: Relationship | undefined,
  visit: {
    score: number;
    feedback: string;
    dishName: string;
    day: number;
    archetype: CustomerArchetype;
    /** Loyalty added by configured rules. */
    bonus?: number;
    /** How much faster loyalty grows, thanks to skills. */
    growth?: number;
  },
  rules: Ruleset,
): Relationship {
  rules ??= OFFICIAL_RULES;
  const { guests, scoring } = rules.params;
  const { score, archetype } = visit;
  const growth =
    (archetype.loyaltyGrowth ?? 1) * combinedTraits(archetype, rules).loyalty * (visit.growth ?? 1);
  const change =
    score >= scoring.perfect
      ? guests.loyaltyPerfect * growth
      : score >= scoring.great
        ? guests.loyaltyGreat * growth
        : score < scoring.meh
          ? -guests.loyaltyBad
          : 0;
  const loyalty = Math.max(
    0,
    Math.min(guests.maxLoyalty, (old?.loyalty ?? 0) + change + (visit.bonus ?? 0)),
  );
  return {
    ...(old ?? {
      visits: 0,
      totalScore: 0,
      lastScore: 0,
      lastFeedback: "",
      lastDish: "",
      lastDay: 0,
      loyalty: 0,
    }),
    visits: (old?.visits ?? 0) + 1,
    totalScore: (old?.totalScore ?? 0) + score,
    lastScore: score,
    lastFeedback: visit.feedback,
    lastDish: visit.dishName,
    lastDay: visit.day,
    loyalty: Math.round(loyalty * 10) / 10,
  };
}

/** Return the customer whose patience is closest to expiring. */
export function mostUrgentCustomer(game: GameProgress): CustomerVisit | null {
  const waiting = game.customers.filter((customer) => customer.state === "waiting");
  if (waiting.length === 0) return null;
  return waiting.reduce((urgent, customer) =>
    customer.patience / customer.maxPatience < urgent.patience / urgent.maxPatience
      ? customer
      : urgent,
  );
}

export function customersWaiting(game: GameProgress): CustomerVisit[] {
  return game.customers.filter((customer) => customer.state === "waiting");
}

export function availableSlots(game: GameProgress): CookingSlot[] {
  return game.slots.filter((slot) => slot.visitId === null);
}

export function findSlotForVisit(
  slots: CookingSlot[],
  visitId: string,
): CookingSlot | undefined {
  return slots.find((slot) => slot.visitId === visitId);
}

export function addDiscovered(game: GameProgress, ingredientIds: string[]): {
  game: GameProgress;
  newlyDiscovered: string[];
} {
  const discovered = new Set(game.discovered);
  const newly: string[] = [];
  for (const id of ingredientIds) {
    if (!discovered.has(id)) {
      discovered.add(id);
      newly.push(id);
    }
  }
  if (newly.length === 0) return { game, newlyDiscovered: [] };
  return {
    game: { ...game, discovered: [...discovered] },
    newlyDiscovered: newly,
  };
}

export function dailySnapshot(game: GameProgress): DailyStats {
  return game.daily;
}

export function pickForcedSpecialId(game: GameProgress): string | undefined {
  return game.event?.forceArchetype;
}

export function archetypeForVisit(visit: CustomerVisit, rules: Ruleset) {
  return rules.customerById[visit.archetypeId];
}

export function stockForIngredient(
  game: GameProgress,
  ingredientId: string,
): number {
  return game.inventory[ingredientId]?.quantity ?? 0;
}

export function reservedQuantity(
  game: GameProgress,
  ingredientId: string,
): number {
  return game.slots.reduce((sum, slot) => {
    if (slot.visitId === null || slot.phase !== "assembling") return sum;
    const item = slot.ingredients.find((entry) => entry.ingredientId === ingredientId);
    return sum + (item?.quantity ?? 0);
  }, 0);
}

export function availableQuantity(game: GameProgress, ingredientId: string): number {
  return Math.max(0, stockForIngredient(game, ingredientId) - reservedQuantity(game, ingredientId));
}

/** Build an empty dish for the daily/creative challenge screens. */
export function makeSandboxSlot(ingredients: Slot["ingredients"] = []): Slot {
  return {
    id: "sandbox_station",
    index: 0,
    visitId: null,
    ingredients,
    phase: "assembling",
    cookElapsed: 0,
    cookDuration: 0,
    readyAtMinute: null,
    quality: null,
    lastAction: null,
  };
}
