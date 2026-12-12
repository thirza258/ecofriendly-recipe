import type {
  CookingSlot,
  CookingSlot as Slot,
  CustomerVisit,
  DailyStats,
  GameProgress,
  NewGameOptions,
  Relationship,
} from "./types";
import {
  GAME_CONFIG,
  difficultyModifiers,
  levelForReputation,
  starsForReputation,
} from "./config";
import {
  createInitialInventory,
  INGREDIENTS,
  INGREDIENTS_BY_ID,
} from "./ingredients";
import { chooseCustomerArchetype, CUSTOMER_BY_ID } from "./customers";
import { generateFlavorTarget, generateRiddle, relationshipGreeting } from "./orders";
import { createEmptyDaily, createEmptyLifetime } from "./economy";
import { createInitialEvent, pickSeasonalIngredients, rollDailyEvent } from "./events";
import { freshnessDecayMultiplier, patienceMaxMultiplier, seatCapacity, stationCount, stockCap } from "./upgrades";
import {
  makeSeed,
  mulberry32,
  randInt,
  uid,
} from "./rng";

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

function makeInitialEvent() {
  return createInitialEvent();
}

export function createNewGame(options: NewGameOptions): GameProgress {
  const now = new Date().toISOString();
  const seed =
    options.seed ??
    Math.floor(Math.random() * 2_000_000_000) + 1_000;
  const inventory = createInitialInventory();
  const initialIds = Object.keys(inventory);
  const seasonal = pickSeasonalIngredients(mulberry32(makeSeed(seed, 1, "seasonal")), initialIds, 3);
  const level = 1;

  const game: GameProgress = {
    id: uid("restaurant"),
    createdAt: now,
    updatedAt: now,
    chefName: options.chefName.trim() || "Chef",
    restaurantName: options.restaurantName.trim() || "The Little Ladle",
    difficulty: options.difficulty,
    seed,
    day: 1,
    timeMinute: GAME_CONFIG.openMinute,
    coins: GAME_CONFIG.startingCoins,
    reputation: GAME_CONFIG.startingReputation,
    level,
    stars: 1,
    inventory,
    discovered: [],
    customers: [],
    slots: Array.from({ length: GAME_CONFIG.baseCookingStations }, (_, index) =>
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
    nextArrivalMinute: GAME_CONFIG.firstArrivalMinute,
    visitCounter: 0,
    selectedCustomerId: null,
    selectedSlotId: null,
    event: makeInitialEvent(),
    seasonal,
    pendingReport: null,
    dailySpecialsServed: [],
    version: GAME_CONFIG.saveVersion,
  };
  return game;
}

export function freeSeatIndices(game: GameProgress): number[] {
  const capacity = seatCapacity(game);
  const occupied = new Set(game.customers.map((customer) => customer.seatIndex));
  const seats: number[] = [];
  for (let i = 0; i < capacity; i++) {
    if (!occupied.has(i)) seats.push(i);
  }
  return seats;
}

export function nextArrivalGap(game: GameProgress, rng: () => number): number {
  const modifiers = difficultyModifiers(game.difficulty);
  const eventMultiplier = game.event?.spawnMultiplier ?? 1;
  const levelSpeedup = 1 - Math.min(0.16, (game.level - 1) * 0.022);
  const gap =
    randInt(rng, GAME_CONFIG.arrivalGapMin, GAME_CONFIG.arrivalGapMax) *
    modifiers.spawn *
    levelSpeedup /
    Math.max(0.5, eventMultiplier);
  return Math.max(16, Math.round(gap));
}

/**
 * Create the next customer at the first available seat.
 * Returns the same game object if there is no room or nobody available.
 */
export function spawnCustomer(game: GameProgress): SpawnResult {
  const freeSeats = freeSeatIndices(game);
  if (freeSeats.length === 0) return { game, visit: null };

  const seatIndex = freeSeats[0];
  const spawnSeed = makeSeed(game.seed, game.day, game.visitCounter, "spawn");
  const archetypeRng = mulberry32(spawnSeed);
  const activeArchetypes = game.customers.map((customer) => customer.archetypeId);
  const archetype = chooseCustomerArchetype(archetypeRng, {
    level: game.level,
    day: game.day,
    activeArchetypes,
    servedSpecialsToday: game.dailySpecialsServed,
    forcedArchetype: game.event?.forceArchetype,
    returning: true,
  });

  if (!archetype) return { game, visit: null };

  const detailRng = mulberry32(makeSeed(spawnSeed, "detail"));
  const target = generateFlavorTarget(archetype, detailRng, game.level);
  const riddle = generateRiddle(target, archetype, detailRng);
  const relationship = game.relationships[archetype.id];
  const returning = Boolean(relationship && relationship.visits > 0);
  const difficulty = difficultyModifiers(game.difficulty);
  const maxPatience = Math.round(
    archetype.patience *
      difficulty.patience *
      patienceMaxMultiplier(game) *
      (game.event?.patienceMultiplier ?? 1),
  );

  const note = returning
    ? relationshipGreeting(
        archetype,
        relationship?.lastScore ?? 0,
        relationship?.lastDish,
        detailRng,
      )
    : undefined;

  const visit: CustomerVisit = {
    id: uid("guest"),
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
    },
    visit,
    archetypeId: archetype.id,
    returning,
  };
}

export function nextArrivalAfter(game: GameProgress, rng: () => number): number {
  return game.timeMinute + nextArrivalGap(game, rng);
}

export function applyLevelUnlocks(game: GameProgress, previousLevel: number): LevelUnlockResult {
  const newLevel = levelForReputation(game.reputation);
  if (newLevel <= previousLevel) {
    return {
      game: {
        ...game,
        level: Math.max(previousLevel, newLevel),
        stars: starsForReputation(game.reputation),
      },
      unlockedIngredientIds: [],
    };
  }

  const inventory = { ...game.inventory };
  const unlocked: string[] = [];
  for (const ingredient of INGREDIENTS) {
    if (
      ingredient.unlockLevel > previousLevel &&
      ingredient.unlockLevel <= newLevel
    ) {
      const existing = inventory[ingredient.id];
      inventory[ingredient.id] = {
        quantity: Math.max(existing?.quantity ?? 0, 4),
        freshness: Math.max(existing?.freshness ?? 0, 100),
      };
      unlocked.push(ingredient.id);
    }
  }

  return {
    game: {
      ...game,
      inventory,
      level: newLevel,
      stars: starsForReputation(game.reputation),
      updatedAt: new Date().toISOString(),
    },
    unlockedIngredientIds: unlocked,
  };
}

const DECAY_BY_CATEGORY: Record<string, number> = {
  seafood: 9,
  meat: 9,
  dairy: 7,
  vegetables: 5.5,
  fruits: 5.5,
  herbs: 6,
  spices: 2,
  sauces: 2,
  sweeteners: 2,
  grains: 2,
};

export function decayInventory(
  game: GameProgress,
  extraFreshness = 0,
): GameProgress["inventory"] {
  const multiplier = freshnessDecayMultiplier(game);
  const inventory: GameProgress["inventory"] = {};
  for (const [id, stock] of Object.entries(game.inventory)) {
    const ingredient = INGREDIENTS_BY_ID[id];
    const baseDecay = DECAY_BY_CATEGORY[ingredient?.category ?? "spices"] ?? 3;
    const seasonalBonus = game.seasonal.includes(id) ? 4 : 0;
    const freshness = Math.max(
      0,
      Math.min(
        100,
        stock.freshness -
          baseDecay * multiplier +
          extraFreshness +
          seasonalBonus,
      ),
    );
    inventory[id] = { ...stock, freshness: Math.round(freshness * 10) / 10 };
  }
  return inventory;
}

function pantryManagerRestock(game: GameProgress): GameProgress["inventory"] {
  const state = game.employees.pantry_manager;
  if (!state) return game.inventory;
  const inventory = { ...game.inventory };
  const cap = stockCap(game);
  const unlocked = INGREDIENTS.filter(
    (ingredient) =>
      ingredient.unlockLevel <= game.level &&
      (inventory[ingredient.id]?.quantity ?? 0) < Math.min(8, cap),
  );
  if (unlocked.length === 0) return inventory;
  const rng = mulberry32(makeSeed(game.seed, game.day, "pantry_manager"));
  const restockCount = Math.min(unlocked.length, 2 + state.level);
  for (let i = 0; i < restockCount; i++) {
    const index = Math.floor(rng() * unlocked.length);
    const ingredient = unlocked.splice(index, 1)[0];
    if (!ingredient) break;
    const existing = inventory[ingredient.id] ?? { quantity: 0, freshness: 100 };
    const add = 2 + state.level;
    inventory[ingredient.id] = {
      quantity: Math.min(cap, existing.quantity + add),
      freshness: Math.max(existing.freshness, 90),
    };
  }
  return inventory;
}

export function beginNextDay(game: GameProgress): GameProgress {
  const nextDay = game.day + 1;
  const eventRng = mulberry32(makeSeed(game.seed, nextDay, "event"));
  const event = rollDailyEvent(eventRng, nextDay, game.level);
  const unlockedIds = INGREDIENTS.filter(
    (ingredient) => ingredient.unlockLevel <= game.level,
  ).map((ingredient) => ingredient.id);
  const seasonal = pickSeasonalIngredients(
    mulberry32(makeSeed(game.seed, nextDay, "seasonal")),
    unlockedIds,
    3,
  );
  const inventoryAfterDecay = decayInventory(
    { ...game, day: nextDay, seasonal },
    event?.freshnessBonus ?? 0,
  );

  const nextGame: GameProgress = {
    ...game,
    day: nextDay,
    timeMinute: GAME_CONFIG.openMinute,
    customers: [],
    slots: Array.from({ length: stationCount(game) }, (_, index) =>
      createEmptySlot(index),
    ),
    nextArrivalMinute: GAME_CONFIG.openMinute + 8,
    selectedCustomerId: null,
    selectedSlotId: null,
    event,
    seasonal,
    inventory: inventoryAfterDecay,
    daily: createEmptyDaily(),
    dailySpecialsServed: [],
    pendingReport: null,
    updatedAt: new Date().toISOString(),
  };
  nextGame.inventory = pantryManagerRestock(nextGame);
  return nextGame;
}

export function relationshipAfterVisit(
  old: Relationship | undefined,
  score: number,
  feedback: string,
  dishName: string,
  day: number,
): Relationship {
  const base: Relationship =
    old ?? {
      visits: 0,
      totalScore: 0,
      lastScore: 0,
      lastFeedback: "",
      lastDish: "",
      lastDay: 0,
      loyalty: 0,
    };
  const visits = base.visits + 1;
  const totalScore = base.totalScore + score;
  let loyalty = base.loyalty;
  if (score >= 95) loyalty += 2;
  else if (score >= 80) loyalty += 1;
  else if (score >= 65) loyalty += 0;
  else if (score >= 45) loyalty -= 1;
  else loyalty -= 2;
  loyalty = Math.max(0, Math.min(5, loyalty));

  return {
    visits,
    totalScore,
    lastScore: score,
    lastFeedback: feedback,
    lastDish: dishName,
    lastDay: day,
    loyalty,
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

export function archetypeForVisit(visit: CustomerVisit) {
  return CUSTOMER_BY_ID[visit.archetypeId];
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