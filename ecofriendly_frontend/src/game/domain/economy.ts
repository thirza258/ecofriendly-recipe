import type {
  CustomerArchetype,
  DailyReport,
  DailyStats,
  DishEvaluation,
  FlavorKey,
  Grade,
  LedgerDay,
  LifetimeStats,
  RecipeItemInput,
  RewardContext,
} from "./types";
import { GAME_CONFIG } from "./content/baseRules";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { combinedTraits } from "./customers";
import { clamp } from "./flavors";
import { starsForReputation } from "./config";
import { GRADE_LABELS, gradeForScore } from "./flavorEngine";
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

export function calculateOrderReward(
  recipe: RecipeItemInput[],
  evaluation: DishEvaluation,
  context: RewardContext,
  rules: Ruleset,
): RewardResult {
  rules ??= OFFICIAL_RULES;
  const { economy, guests, scoring } = rules.params;
  const { archetype } = context;
  const traits = combinedTraits(archetype, rules);
  const tierPay = {
    beginner: economy.payBeginner,
    intermediate: economy.payIntermediate,
    advanced: economy.payAdvanced,
  };
  let ingredientCost = 0;
  let rarityTotal = 0;
  let itemCount = 0;
  let ingredientBonus = 0;
  for (const item of recipe) {
    const ingredient = rules.ingredientById[item.ingredientId];
    if (!ingredient) continue;
    ingredientCost += ingredient.cost * item.quantity;
    rarityTotal += ingredient.rarity * (ingredient.rarityMultiplier ?? 1);
    ingredientBonus += ingredient.rewardBonus ?? 0;
    itemCount += 1;
  }
  const avgRarity = itemCount > 0 ? rarityTotal / itemCount : 1;

  const basePrice = Math.round(
    (economy.basePay +
      ingredientCost * economy.ingredientPay +
      tierPay[archetype.difficulty] +
      avgRarity * economy.rarityPay +
      ingredientBonus) *
      economy.spending *
      traits.spending,
  );
  const scoreMultiplier = economy.scoreFloor + evaluation.score / 100;
  const qualityMultiplier =
    economy.qualityBase + (evaluation.calculation.quality - 0.85) * economy.qualityRange;
  const patienceRatio = clamp(
    context.patienceMax > 0 ? context.patienceRemaining / context.patienceMax : 0,
    0,
    1,
  );
  const patienceMultiplier = economy.patienceFloor + patienceRatio * economy.patienceRange;
  const eventMultiplier = context.modifiers?.rewards ?? context.event?.rewardMultiplier ?? 1;
  const seasonalMultiplier =
    context.seasonalIngredientIds?.some((id) =>
      recipe.some((item) => item.ingredientId === id),
    )
      ? economy.seasonalPay
      : 1;
  const perfect = evaluation.score >= scoring.perfect;
  const requestPay =
    context.request && recipe.some((item) => item.ingredientId === context.request)
      ? 1 + guests.requestPay
      : 1;

  let coins = Math.round(
    basePrice *
      scoreMultiplier *
      Math.max(economy.qualityFloor, qualityMultiplier) *
      patienceMultiplier *
      archetype.tipMultiplier *
      eventMultiplier *
      seasonalMultiplier *
      context.rewardMultiplier *
      context.difficultyReward *
      requestPay *
      (perfect ? traits.perfectPay : 1) *
      economy.revenue,
  );

  const perfectBonus = perfect
    ? Math.round((Math.round(basePrice * economy.perfectShare) + economy.perfectFlat) * economy.revenue)
    : 0;
  coins += perfectBonus;

  let rejected = false;
  if (evaluation.score < scoring.poor) {
    coins = 0;
    rejected = true;
  } else if (evaluation.score < scoring.meh) {
    coins = Math.round(coins * economy.poorShare);
  }
  if (archetype.budget) coins = Math.min(coins, archetype.budget);

  const tip =
    evaluation.score >= scoring.meh
      ? Math.round(
          coins *
            economy.tipRate *
            traits.tip *
            (1 + (context.loyalty ?? 0) * guests.loyaltyTip) *
            (context.modifiers?.tips ?? 1),
        )
      : 0;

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

export function reputationForGrade(
  grade: Grade,
  archetype: CustomerArchetype,
  multiplier: number,
  rules: Ruleset,
): number {
  rules ??= OFFICIAL_RULES;
  const { reputation, difficulty } = rules.params;
  const impact = combinedTraits(archetype, rules).reputation;
  let value = reputation[grade];
  if (archetype.special && value > 0) value += reputation.special;
  if (value > 0) return Math.round(value * multiplier * impact);
  return Math.round(value * difficulty.reputationPenalty * impact);
}

export function reputationPenaltyForLostCustomer(rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { reputation, difficulty } = rules.params;
  return -Math.round(reputation.lostGuest * difficulty.reputationPenalty);
}

export function satisfactionRating(score: number, rules: Ruleset): string {
  return GRADE_LABELS[gradeForScore(score, rules)];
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

/** Sourcing behind a day's dishes. Only configured games measure it. */
export interface Sourcing {
  averageImpact: number;
  localShare: number;
}

export function ecoScoreForDay(daily: DailyStats, rules: Ruleset, sourcing?: Sourcing): number {
  rules ??= OFFICIAL_RULES;
  const { sustainability } = rules.params;
  const served = Math.max(1, daily.served);
  const wasteRatio = daily.waste / served;
  const base =
    sustainability.base - wasteRatio * sustainability.waste - daily.failed * sustainability.lost;
  const sourced = sourcing
    ? sourcing.localShare * sustainability.local - sourcing.averageImpact * sustainability.impact
    : 0;
  return Math.round(clamp(base + sourced, 0, 100));
}

export interface DailyReportInput {
  day: number;
  daily: DailyStats;
  reputationBefore: number;
  reputationAfter: number;
  eventTitle: string;
  stars: number;
  /** Bookkeeping of a configured game, which replaces the simple totals. */
  finance?: LedgerDay;
  sourcing?: Sourcing;
}

/** Operating result of one ledger day, before one-off investments. */
export function ledgerTotals(entry: LedgerDay): { income: number; costs: number; profit: number } {
  const income = entry.sales + entry.tips + entry.otherIncome;
  const costs =
    entry.ingredients +
    entry.salaries +
    entry.rent +
    entry.utilities +
    entry.maintenance +
    entry.operating +
    entry.taxes;
  return { income, costs, profit: income - costs };
}

export function buildDailyReport(input: DailyReportInput, rules: Ruleset): DailyReport {
  const daily = input.daily;
  const totals = input.finance ? ledgerTotals(input.finance) : null;
  const expenses = totals ? totals.costs : daily.ingredientExpenses + daily.salaries;
  const profit = totals ? totals.profit : daily.revenue - expenses;
  const avgSatisfaction =
    daily.satisfactionCount > 0
      ? Math.round((daily.satisfactionSum / daily.satisfactionCount) * 10) / 10
      : 0;
  const ecoScore = ecoScoreForDay(daily, rules, input.sourcing);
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
  if (profit < 0) {
    const runningCosts = input.finance ? expenses - input.finance.ingredients - input.finance.taxes : 0;
    notes.push(
      input.finance && runningCosts > input.finance.ingredients
        ? t("The day ended in the red. Running costs ate into the till.")
        : t("The day ended in the red. Ingredient costs ate into the till."),
    );
  }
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
    ...(input.finance ? { finance: input.finance } : {}),
  };
}

export function xpForReputationChange(change: number): number {
  return change;
}

export function priceForQuantity(unitCost: number, quantity: number): number {
  return unitCost * quantity;
}

/** Share of the list price paid when buying this many units at once. */
export function bulkFactor(quantity: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { market } = rules.params;
  if (quantity >= market.bulkLargeAt) return market.bulkLargePrice;
  return quantity >= market.bulkSmallAt ? market.bulkSmallPrice : 1;
}

export function marketBulkPrice(unitCost: number, quantity: number, rules: Ruleset): number {
  return Math.max(1, Math.round(unitCost * quantity * bulkFactor(quantity, rules)));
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

export function starsForDay(avgSatisfaction: number, reputation: number, rules: Ruleset): number {
  const restaurantStars = starsForReputation(reputation, rules);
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
