import type {
  CustomerArchetype,
  DailyReport,
  DailyStats,
  DishEvaluation,
  FlavorKey,
  Grade,
  LifetimeStats,
  RecipeItemInput,
  RewardContext,
} from "./types";
import { clamp } from "./flavors";
import { INGREDIENTS_BY_ID } from "./ingredients";
import { GAME_CONFIG, starsForReputation } from "./config";
import { GRADE_LABELS } from "./flavorEngine";
import { t } from "../i18n";

export interface RewardResult {
  coins: number;
  basePrice: number;
  scoreMultiplier: number;
  qualityMultiplier: number;
  patienceMultiplier: number;
  perfectBonus: number;
  tip: number;
  rejected: boolean;
}

const DIFFICULTY_BASE: Record<CustomerArchetype["difficulty"], number> = {
  beginner: 4,
  intermediate: 9,
  advanced: 15,
};

export function calculateOrderReward(
  recipe: RecipeItemInput[],
  evaluation: DishEvaluation,
  context: RewardContext,
): RewardResult {
  let ingredientCost = 0;
  let rarityTotal = 0;
  let itemCount = 0;
  for (const item of recipe) {
    const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
    if (!ingredient) continue;
    ingredientCost += ingredient.cost * item.quantity;
    rarityTotal += ingredient.rarity;
    itemCount += 1;
  }
  const avgRarity = itemCount > 0 ? rarityTotal / itemCount : 1;

  const basePrice = Math.round(
    12 +
      ingredientCost * 0.75 +
      DIFFICULTY_BASE[context.archetype.difficulty] +
      avgRarity * 2,
  );
  const scoreMultiplier = 0.5 + evaluation.score / 100;
  const qualityMultiplier = 0.92 + (evaluation.calculation.quality - 0.85) * 0.45;
  const patienceRatio = clamp(
    context.patienceMax > 0 ? context.patienceRemaining / context.patienceMax : 0,
    0,
    1,
  );
  const patienceMultiplier = 0.7 + patienceRatio * 0.45;
  const eventMultiplier = context.event?.rewardMultiplier ?? 1;
  const seasonalMultiplier =
    context.seasonalIngredientIds?.some((id) =>
      recipe.some((item) => item.ingredientId === id),
    )
      ? 1.08
      : 1;

  let coins = Math.round(
    basePrice *
      scoreMultiplier *
      Math.max(0.7, qualityMultiplier) *
      patienceMultiplier *
      context.archetype.tipMultiplier *
      eventMultiplier *
      seasonalMultiplier *
      context.rewardMultiplier *
      context.difficultyReward,
  );

  const perfectBonus =
    evaluation.score >= 95 ? Math.round(basePrice * 0.2) + 6 : 0;
  coins += perfectBonus;

  let rejected = false;
  if (evaluation.score < 25) {
    coins = 0;
    rejected = true;
  } else if (evaluation.score < 45) {
    coins = Math.round(coins * 0.55);
  }

  const tip = evaluation.score >= 45 ? Math.round(coins * 0.08) : 0;

  return {
    coins: Math.max(0, coins),
    basePrice,
    scoreMultiplier,
    qualityMultiplier,
    patienceMultiplier,
    perfectBonus,
    tip,
    rejected,
  };
}

const BASE_REPUTATION: Record<Grade, number> = {
  perfect: 12,
  great: 8,
  good: 5,
  meh: 1,
  poor: -2,
  terrible: -6,
};

export function reputationForGrade(
  grade: Grade,
  archetype: CustomerArchetype,
  multiplier: number,
): number {
  let value = BASE_REPUTATION[grade];
  if (archetype.special && value > 0) value += 1;
  if (value > 0) value = Math.round(value * multiplier);
  return value;
}

export function reputationPenaltyForLostCustomer(): number {
  return -4;
}

export function satisfactionRating(score: number): string {
  return GRADE_LABELS[
    score >= 95
      ? "perfect"
      : score >= 80
        ? "great"
        : score >= 65
          ? "good"
          : score >= 45
            ? "meh"
            : score >= 25
              ? "poor"
              : "terrible"
  ];
}

export function createEmptyDaily(): DailyStats {
  return {
    revenue: 0,
    expenses: 0,
    ingredientExpenses: 0,
    salaries: 0,
    tips: 0,
    served: 0,
    failed: 0,
    perfect: 0,
    satisfactionSum: 0,
    satisfactionCount: 0,
    waste: 0,
    dishesCooked: 0,
    returningServed: 0,
    criticsServed: 0,
    fastServes: 0,
    maxSynergies: 0,
    cleanDays: 0,
    totalCoinsEarned: 0,
    maxSeated: 0,
    reputationChange: 0,
  };
}

export function createEmptyLifetime(): LifetimeStats {
  return {
    served: 0,
    failed: 0,
    perfect: 0,
    totalCoinsEarned: 0,
    satisfactionSum: 0,
    satisfactionCount: 0,
    waste: 0,
    dishesCooked: 0,
    returningServed: 0,
    criticsServed: 0,
    fastServes: 0,
    maxSynergies: 0,
    cleanDays: 0,
    maxSeated: 0,
    mysteryGreat: 0,
    challengesCompleted: 0,
  };
}

export function ecoScoreForDay(daily: DailyStats): number {
  const served = Math.max(1, daily.served);
  const wasteRatio = daily.waste / served;
  const base = 92 - wasteRatio * 22 - daily.failed * 4;
  return Math.round(clamp(base, 0, 100));
}

export interface DailyReportInput {
  day: number;
  daily: DailyStats;
  reputationBefore: number;
  reputationAfter: number;
  eventTitle: string;
  stars: number;
}

export function buildDailyReport(input: DailyReportInput): DailyReport {
  const daily = input.daily;
  const expenses = daily.ingredientExpenses + daily.salaries;
  const profit = daily.revenue - expenses;
  const avgSatisfaction =
    daily.satisfactionCount > 0
      ? Math.round((daily.satisfactionSum / daily.satisfactionCount) * 10) / 10
      : 0;
  const ecoScore = ecoScoreForDay(daily);
  const notes: string[] = [];

  if (daily.served === 0) {
    notes.push(t("A quiet day. Not a single dish left the kitchen."));
  } else {
    if (daily.perfect > 0) {
      notes.push(
        t("{count} perfect dishes — the kind guests talk about.", {
          count: daily.perfect,
        }),
      );
    }
    if (daily.failed > 0) {
      notes.push(
        t("{count} guests left unserved. Patience is part of the recipe.", {
          count: daily.failed,
        }),
      );
    }
    if (avgSatisfaction >= 85) {
      notes.push(t("The dining room had a happy, humming energy all day."));
    } else if (avgSatisfaction < 55 && daily.served > 0) {
      notes.push(t("A few plates missed the mark. Tomorrow is another chance to read the cravings."));
    }
    if (daily.waste === 0) {
      notes.push(t("Zero food waste. The compost bin is proud of you."));
    } else if (daily.waste > 4) {
      notes.push(t("{count} ingredients were wasted. Use smaller quantities when experimenting.", { count: daily.waste }));
    }
    if (daily.returningServed > 0) {
      notes.push(t("{count} familiar faces came back for another meal.", { count: daily.returningServed }));
    }
  }

  if (ecoScore >= 85) notes.push(t("The kitchen ran clean and green today."));
  if (profit < 0) notes.push(t("The day ended in the red. Ingredient costs ate into the till."));
  if (input.reputationAfter > input.reputationBefore) {
    notes.push(t("Word is spreading. The neighborhood likes what you are cooking."));
  } else if (input.reputationAfter < input.reputationBefore) {
    notes.push(t("A rough day for the restaurant's reputation. Service can turn that around."));
  }

  return {
    id: `report_day_${input.day}`,
    day: input.day,
    revenue: daily.revenue,
    expenses,
    ingredientExpenses: daily.ingredientExpenses,
    salaries: daily.salaries,
    tips: daily.tips,
    profit,
    served: daily.served,
    failed: daily.failed,
    perfect: daily.perfect,
    avgSatisfaction,
    reputationBefore: input.reputationBefore,
    reputationAfter: input.reputationAfter,
    reputationChange: input.reputationAfter - input.reputationBefore,
    waste: daily.waste,
    ecoScore,
    eventTitle: input.eventTitle,
    notes: notes.slice(0, 4),
    star: input.stars,
    completedAt: new Date().toISOString(),
  };
}

export function xpForReputationChange(change: number): number {
  return change;
}

export function priceForQuantity(unitCost: number, quantity: number): number {
  return unitCost * quantity;
}

export function marketBulkPrice(unitCost: number, quantity: number): number {
  const raw = unitCost * quantity;
  const discount = quantity >= 10 ? 0.9 : quantity >= 5 ? 0.95 : 1;
  return Math.max(1, Math.round(raw * discount));
}

export function wasteWeightForRecipe(recipe: RecipeItemInput[]): number {
  return recipe.reduce((sum, item) => sum + item.quantity, 0);
}

export const BASE_PLATE_COST = GAME_CONFIG.plateCost;

export function flavorFocusForReport(
  flavors: Array<Record<FlavorKey, number>>,
): FlavorKey | null {
  if (flavors.length === 0) return null;
  const totals: Record<FlavorKey, number> = {
    salty: 0,
    sweet: 0,
    sour: 0,
    spicy: 0,
    bitter: 0,
    umami: 0,
  };
  for (const vector of flavors) {
    for (const key of Object.keys(totals) as FlavorKey[]) totals[key] += vector[key];
  }
  const sorted = (Object.keys(totals) as FlavorKey[]).sort((a, b) => totals[b] - totals[a]);
  return sorted[0];
}

export function starsForDay(avgSatisfaction: number, reputation: number): number {
  const restaurantStars = starsForReputation(reputation);
  const serviceStars =
    avgSatisfaction >= 92
      ? 5
      : avgSatisfaction >= 78
        ? 4
        : avgSatisfaction >= 60
          ? 3
          : avgSatisfaction >= 40
            ? 2
            : 1;
  return Math.max(1, Math.min(5, Math.min(restaurantStars + 1, serviceStars)));
}