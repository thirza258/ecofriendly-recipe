import type { GameDifficulty, GameSpeed } from "./types";
import { getLanguage, localizeRecord, t, type Language } from "../i18n";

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

const RAW_DIFFICULTY_LABELS: Record<GameDifficulty, string> = {
  cozy: "Cozy",
  classic: "Classic",
  chaotic: "Chaotic",
};

export const DIFFICULTY_LABELS = localizeRecord(RAW_DIFFICULTY_LABELS, [
  "cozy",
  "classic",
  "chaotic",
]);

const RAW_DIFFICULTY_DESCRIPTIONS: Record<GameDifficulty, string> = {
  cozy: "Longer patience, forgiving guests, a gentle pace. Perfect for learning flavors.",
  classic: "The intended DinnerBits experience: warm, busy, and fair.",
  chaotic: "Shorter patience and a busier dining room. For confident chefs.",
};

export const DIFFICULTY_DESCRIPTIONS = localizeRecord(
  RAW_DIFFICULTY_DESCRIPTIONS,
  ["cozy", "classic", "chaotic"],
);

export function difficultyModifiers(difficulty: GameDifficulty) {
  switch (difficulty) {
    case "cozy":
      return { patience: 1.3, spawn: 1.18, reward: 1.0, tolerance: 3 };
    case "chaotic":
      return { patience: 0.8, spawn: 0.82, reward: 1.1, tolerance: -2 };
    default:
      return { patience: 1.0, spawn: 1.0, reward: 1.0, tolerance: 0 };
  }
}

export const GAME_SPEED_OPTIONS: GameSpeed[] = [1, 1.5, 2, 3];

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

export function levelForReputation(reputation: number): number {
  let level = 1;
  for (const entry of LEVELS) {
    if (reputation >= entry.reputation) level = entry.level;
  }
  return level;
}

export function levelTitle(level: number): string {
  return t(LEVELS.find((entry) => entry.level === level)?.title ?? "Tiny Kitchen");
}

export function reputationForNextLevel(level: number): number | null {
  const next = LEVELS.find((entry) => entry.level === level + 1);
  return next ? next.reputation : null;
}

export function starsForReputation(reputation: number): number {
  let stars = 1;
  STAR_THRESHOLDS.forEach((threshold, index) => {
    if (reputation >= threshold) stars = index + 1;
  });
  return Math.min(5, stars);
}

const NUMBER_LOCALES: Record<Language, string> = {
  en: "en-US",
  es: "es-ES",
  id: "id-ID",
  ja: "ja-JP",
  zh: "zh-CN",
  hi: "hi-IN",
};

export function formatCoins(value: number): string {
  if (value >= 100000) return `${(value / 1000).toFixed(1)}k`;
  return new Intl.NumberFormat(NUMBER_LOCALES[getLanguage()]).format(Math.round(value));
}

export function formatGameClock(minutes: number): string {
  const wrapped = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const paddedMinute = minute.toString().padStart(2, "0");
  // The added languages commonly use a 24-hour clock; English keeps the
  // familiar restaurant-style 12-hour clock.
  if (getLanguage() !== "en") {
    return `${hour24.toString().padStart(2, "0")}:${paddedMinute}`;
  }
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12.toString().padStart(2, "0")}:${paddedMinute} ${suffix}`;
}

export function formatDay(day: number): string {
  return day.toString().padStart(2, "0");
}

export function timeOfDayLabel(minutes: number): {
  label: string;
  phase: "morning" | "afternoon" | "evening" | "night";
} {
  const hour = Math.floor(minutes / 60) % 24;
  if (hour < 12) return { label: t("Morning"), phase: "morning" };
  if (hour < 17) return { label: t("Afternoon"), phase: "afternoon" };
  if (hour < 21) return { label: t("Evening"), phase: "evening" };
  return { label: t("Night"), phase: "night" };
}

export function xpProgress(
  reputation: number,
  level: number,
): { current: number; next: number | null; percent: number } {
  const currentFloor = LEVELS.find((entry) => entry.level === level)?.reputation ?? 0;
  const next = reputationForNextLevel(level);
  if (next === null) return { current: reputation - currentFloor, next: null, percent: 100 };
  const span = next - currentFloor;
  const progress = Math.max(0, Math.min(1, (reputation - currentFloor) / span));
  return { current: reputation - currentFloor, next: next - currentFloor, percent: progress * 100 };
}

export function starProgress(reputation: number): {
  stars: number;
  current: number;
  next: number | null;
  percent: number;
} {
  const stars = starsForReputation(reputation);
  if (stars >= 5) return { stars, current: reputation, next: null, percent: 100 };
  const floor = STAR_THRESHOLDS[stars - 1];
  const next = STAR_THRESHOLDS[stars];
  return {
    stars,
    current: reputation - floor,
    next: next - floor,
    percent: Math.max(0, Math.min(100, ((reputation - floor) / (next - floor)) * 100)),
  };
}

export function cookingDurationForSlots(
  ingredientCount: number,
  quantities: number,
  stoveLevel: number,
  speedBonus = 0,
): number {
  const base = 7 + ingredientCount * 1.3 + quantities * 0.7;
  const speed = 1 + stoveLevel * 0.12 + speedBonus;
  return Math.max(3.5, Math.round((base / speed) * 10) / 10);
}