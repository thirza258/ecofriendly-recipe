/** Baseline numbers for the official game. */

export const GAME_CONFIG = {
  baseSeats: 8,
  baseCookingStations: 2,
  startingCoins: 500,
  startingReputation: 0,
  openMinute: 8 * 60,
  lastSeatingMinute: 20 * 60 + 30,
  closeMinute: 22 * 60,
  /** Game-world minutes that pass per real second at 1x speed. */
  minutesPerSecond: 2,
  /** Patience drains by this many patience-seconds per game-second. */
  patienceDrainPerSecond: 1,
  firstArrivalMinute: 8 * 60 + 8,
  arrivalGapMin: 38,
  arrivalGapMax: 68,
  maxIngredientsPerDish: 6,
  maxQuantityPerIngredient: 3,
  baseStockCap: 20,
  pantryCapPerUpgrade: 12,
  warmWindowSeconds: 30,
  eatingMinutes: 14,
  leavingMinutes: 4,
  plateCost: 3,
  autoSaveIntervalMs: 30_000,
  saveVersion: 3,
  defaultSeed: 1_947_531,
} as const;

export const LEVELS = [
  { level: 1, title: "Tiny Kitchen", reputation: 0 },
  { level: 2, title: "Cozy Restaurant", reputation: 55 },
  { level: 3, title: "Neighborhood Favorite", reputation: 150 },
  { level: 4, title: "Popular Bistro", reputation: 300 },
  { level: 5, title: "Gourmet Kitchen", reputation: 500 },
  { level: 6, title: "Famous Restaurant", reputation: 750 },
  { level: 7, title: "Master Chef", reputation: 1050 },
  { level: 8, title: "Culinary Legend", reputation: 1400 },
] as const;

export const STAR_THRESHOLDS = [0, 100, 280, 520, 800];

/** Difficulty levels offered by Story Mode. Configured games use parameters instead. */
export const DIFFICULTY_MODIFIERS = {
  cozy: { patience: 1.3, spawn: 1.18, reward: 1.0, tolerance: 3 },
  classic: { patience: 1.0, spawn: 1.0, reward: 1.0, tolerance: 0 },
  chaotic: { patience: 0.8, spawn: 0.82, reward: 1.1, tolerance: -2 },
} as const;
