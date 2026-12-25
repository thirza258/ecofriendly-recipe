/** Difficulty levels, a summary by dimension, and an estimated challenge rating. */
import type { RulesetSnapshot } from "./configTypes";
import { PARAM_BY_PATH, getParam, withParam, type ParamEntry, type RulesetParams } from "./paramRegistry";

export type DifficultyKey = Exclude<keyof RulesetParams["difficulty"], "dynamic" | "dynamicStep">;

const KEYS: readonly DifficultyKey[] = [
  "patience",
  "flavorMatching",
  "ingredientCost",
  "guestFrequency",
  "cookingTime",
  "freshnessLoss",
  "expectations",
  "reputationPenalty",
  "dailyExpenses",
  "eventFrequency",
  "progressionSpeed",
];

export interface DifficultyLevel {
  id: string;
  label: string;
  help: string;
  values: Record<DifficultyKey, number>;
}

export const DIFFICULTY_LEVELS: readonly DifficultyLevel[] = [
  {
    id: "relaxed",
    label: "Relaxed",
    help: "Patient guests, cheap food, and small penalties.",
    values: {
      patience: 1.5,
      flavorMatching: 5,
      ingredientCost: 0.85,
      guestFrequency: 0.8,
      cookingTime: 0.85,
      freshnessLoss: 0.5,
      expectations: -1,
      reputationPenalty: 0.3,
      dailyExpenses: 0.7,
      eventFrequency: 1,
      progressionSpeed: 1.25,
    },
  },
  {
    id: "balanced",
    label: "Balanced",
    help: "The pace of Story Mode.",
    values: {
      patience: 1,
      flavorMatching: 0,
      ingredientCost: 1,
      guestFrequency: 1,
      cookingTime: 1,
      freshnessLoss: 1,
      expectations: 0,
      reputationPenalty: 1,
      dailyExpenses: 1,
      eventFrequency: 1,
      progressionSpeed: 1,
    },
  },
  {
    id: "demanding",
    label: "Demanding",
    help: "More guests, less time, and higher prices.",
    values: {
      patience: 0.8,
      flavorMatching: -2,
      ingredientCost: 1.15,
      guestFrequency: 1.2,
      cookingTime: 1.1,
      freshnessLoss: 1.5,
      expectations: 0,
      reputationPenalty: 1.5,
      dailyExpenses: 1.3,
      eventFrequency: 1.2,
      progressionSpeed: 0.9,
    },
  },
  {
    id: "severe",
    label: "Severe",
    help: "Every mistake costs money and reputation.",
    values: {
      patience: 0.6,
      flavorMatching: -5,
      ingredientCost: 1.4,
      guestFrequency: 1.4,
      cookingTime: 1.25,
      freshnessLoss: 2.5,
      expectations: 1,
      reputationPenalty: 2.5,
      dailyExpenses: 1.75,
      eventFrequency: 1.4,
      progressionSpeed: 0.75,
    },
  },
];

const entryOf = (key: DifficultyKey) => PARAM_BY_PATH.get(`difficulty.${key}`) as ParamEntry;

export function applyDifficultyLevel(rules: RulesetSnapshot, level: DifficultyLevel): RulesetSnapshot {
  let { params } = rules;
  for (const key of KEYS) {
    const entry = entryOf(key);
    if (getParam(params, entry) !== level.values[key]) params = withParam(params, entry, level.values[key]);
  }
  return params === rules.params ? rules : { ...rules, params };
}

/** The level the settings match exactly, or undefined for a custom mix. */
export function matchingLevel(params: RulesetParams): DifficultyLevel | undefined {
  return DIFFICULTY_LEVELS.find((level) => KEYS.every((key) => params.difficulty[key] === level.values[key]));
}

export interface DifficultyDimension {
  key: DifficultyKey;
  path: string;
  /** −1 is as easy as the setting allows, 1 as hard, 0 is Story Mode. */
  hardness: number;
}

const doublings = (value: number, range: number) => Math.log2(Math.max(0.01, value)) / Math.log2(range);

/** Zero to one below the default, logarithmic above it. */
const aroundOne = (value: number, max: number) => (value < 1 ? value - 1 : doublings(value, max));

const HARDNESS: Record<DifficultyKey, (value: number) => number> = {
  patience: (value) => -doublings(value, 4),
  flavorMatching: (value) => -value / 15,
  ingredientCost: (value) => doublings(value, 5),
  guestFrequency: (value) => doublings(value, 4),
  cookingTime: (value) => doublings(value, 4),
  freshnessLoss: (value) => aroundOne(value, 5),
  expectations: (value) => value / 2,
  reputationPenalty: (value) => aroundOne(value, 5),
  dailyExpenses: (value) => aroundOne(value, 5),
  eventFrequency: (value) => aroundOne(value, 5),
  progressionSpeed: (value) => -doublings(value, 5),
};

/** How strongly each dimension is felt. */
const WEIGHTS: Record<DifficultyKey, number> = {
  patience: 34,
  flavorMatching: 34,
  ingredientCost: 22,
  guestFrequency: 16,
  cookingTime: 18,
  freshnessLoss: 6,
  expectations: 14,
  reputationPenalty: 8,
  dailyExpenses: 4,
  eventFrequency: 3,
  progressionSpeed: 5,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Levels off toward 0 and 100, so easy and hard mixes stay comparable. */
const squash = (score: number) =>
  score < 40 ? 40 * Math.exp((score - 40) / 40) : 100 - 60 * Math.exp((40 - score) / 60);

export interface ChallengeRating {
  /** Near 0 is effortless, 40 is Story Mode, near 100 is barely playable. */
  score: number;
  label: string;
  dimensions: DifficultyDimension[];
  /** Pressure from money: bills, starting coins, and what guests pay. */
  money: number;
}

const LABELS: ReadonlyArray<readonly [min: number, label: string]> = [
  [80, "Brutal"],
  [62, "Hard"],
  [48, "Demanding"],
  [30, "Balanced"],
  [15, "Gentle"],
  [0, "Relaxed"],
];

export function challengeRating({ params }: RulesetSnapshot): ChallengeRating {
  const { difficulty, economy, upkeep, time } = params;
  const dimensions = KEYS.map((key) => ({
    key,
    path: `difficulty.${key}`,
    hardness: clamp(HARDNESS[key](difficulty[key]), -1, 1),
  }));
  let score = 40;
  for (const { key, hardness } of dimensions) score += WEIGHTS[key] * hardness;

  // A level 1 restaurant earns roughly 400 coins a day under the official rules.
  const bills = (upkeep.rent + upkeep.utilities + upkeep.operating + upkeep.utilitiesPerDish * 12) * difficulty.dailyExpenses;
  const income = 400 * economy.revenue * economy.spending;
  const money = clamp(
    bills / Math.max(40, income) + upkeep.tax * 0.6 + (1 - Math.min(2, economy.revenue * economy.spending)) * 0.8 +
      (economy.startingCoins < 500 ? (500 - economy.startingCoins) / 1000 : 0),
    -1,
    1.5,
  );
  score += money * 20;
  // Nobody runs out of time when the clock waits for the player.
  if (time.flow === "turns" || time.flow === "manual") score -= 14;
  else if (time.flow === "slow") score -= 6;
  else if (time.flow === "accelerated") score += 8;
  if (difficulty.dynamic) score = 40 + (score - 40) * 0.8;

  const rounded = Math.round(squash(score));
  return {
    score: rounded,
    label: (LABELS.find(([min]) => rounded >= min) ?? LABELS[LABELS.length - 1])[1],
    dimensions,
    money,
  };
}
