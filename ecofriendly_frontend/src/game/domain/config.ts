import type { GameDifficulty, GameSpeed } from "./types";
import { DIFFICULTY_MODIFIERS, GAME_CONFIG } from "./content/baseRules";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { getLanguage, localizeRecord, t, type Language } from "../i18n";

export { GAME_CONFIG };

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

/** Modifiers of the Story Mode difficulty levels. */
export function difficultyModifiers(difficulty: GameDifficulty) {
  return DIFFICULTY_MODIFIERS[difficulty] ?? DIFFICULTY_MODIFIERS.classic;
}

/** Difficulty in effect: the Story level times the profile's own dimensions. */
export function difficultyFor(game: { difficulty: GameDifficulty }, rules: Ruleset) {
  rules ??= OFFICIAL_RULES;
  const story = difficultyModifiers(game.difficulty);
  const { difficulty } = rules.params;
  return {
    patience: story.patience * difficulty.patience,
    spawn: story.spawn / difficulty.guestFrequency,
    reward: story.reward,
    tolerance: story.tolerance + difficulty.flavorMatching,
  };
}

const GAME_SPEEDS: readonly GameSpeed[] = [1, 1.5, 2, 3, 5, 8];

/** Speeds offered by the speed control, up to the limit in the rules. */
export function gameSpeedOptions(rules: Ruleset): GameSpeed[] {
  rules ??= OFFICIAL_RULES;
  return GAME_SPEEDS.filter((speed) => speed <= rules.params.time.maxSpeed);
}

/** The speed in effect: the player's choice, or the fastest one these rules offer below it. */
export function effectiveGameSpeed(chosen: number, rules: Ruleset): GameSpeed {
  return gameSpeedOptions(rules).reduce((best, speed) => (speed <= chosen ? speed : best));
}

export function levelForReputation(reputation: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  let level = 1;
  for (const entry of rules.levels) {
    if (reputation >= entry.reputation) level = entry.level;
  }
  return level;
}

export function levelTitle(level: number, rules: Ruleset): string {
  rules ??= OFFICIAL_RULES;
  return t(rules.levels.find((entry) => entry.level === level)?.title ?? "Tiny Kitchen");
}

export function reputationForNextLevel(level: number, rules: Ruleset): number | null {
  rules ??= OFFICIAL_RULES;
  const next = rules.levels.find((entry) => entry.level === level + 1);
  return next ? next.reputation : null;
}

export function starsForReputation(reputation: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  let stars = 1;
  rules.starThresholds.forEach((threshold, index) => {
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
  rules: Ruleset,
): { current: number; next: number | null; percent: number } {
  rules ??= OFFICIAL_RULES;
  const currentFloor = rules.levels.find((entry) => entry.level === level)?.reputation ?? 0;
  const next = reputationForNextLevel(level, rules);
  if (next === null) return { current: reputation - currentFloor, next: null, percent: 100 };
  const span = next - currentFloor;
  const progress = Math.max(0, Math.min(1, (reputation - currentFloor) / span));
  return { current: reputation - currentFloor, next: next - currentFloor, percent: progress * 100 };
}

export function starProgress(
  reputation: number,
  rules: Ruleset,
): {
  stars: number;
  current: number;
  next: number | null;
  percent: number;
} {
  rules ??= OFFICIAL_RULES;
  const stars = starsForReputation(reputation, rules);
  if (stars >= 5) return { stars, current: reputation, next: null, percent: 100 };
  const floor = rules.starThresholds[stars - 1];
  const next = rules.starThresholds[stars];
  return {
    stars,
    current: reputation - floor,
    next: next - floor,
    percent: Math.max(0, Math.min(100, ((reputation - floor) / (next - floor)) * 100)),
  };
}

/** Cooking time in seconds. `timeFactor` carries ingredient and workload effects. */
export function cookingDurationForSlots(
  ingredientCount: number,
  quantities: number,
  stoveLevel: number,
  speedBonus: number,
  rules: Ruleset,
  timeFactor = 1,
): number {
  rules ??= OFFICIAL_RULES;
  const { cooking, difficulty, upgradeEffects } = rules.params;
  const base =
    (cooking.baseSeconds +
      ingredientCount * cooking.secondsPerIngredient +
      quantities * cooking.secondsPerUnit) *
    difficulty.cookingTime *
    timeFactor;
  const speed = 1 + stoveLevel * upgradeEffects.stove + (speedBonus ?? 0);
  return Math.max(cooking.minimumSeconds, Math.round((base / speed) * 10) / 10);
}
