import type {
  CustomerArchetype,
  DishEvaluation,
  EvaluationContext,
  FlavorCalculation,
  FlavorKey,
  FlavorTarget,
  FlavorVector,
  Grade,
  RecipeItemInput,
  ScoreBreakdown,
  SynergyHit,
  ConflictHit,
} from "./types";
import {
  FLAVORS,
  FLAVOR_ORDER,
  clamp,
  clampFlavor,
  dominantFlavor,
  emptyFlavorVector,
} from "./flavors";
import { GAME_CONFIG } from "./config";
import { INGREDIENTS_BY_ID } from "./ingredients";
import { findSynergies } from "./synergies";
import { pickReaction } from "./customers";
import { makeSeed, mulberry32 } from "./rng";
import { targetFocusFlavors, targetMidpoint } from "./orders";
import { getLanguage, localizeRecord, t } from "../i18n";

const QUANTITY_WEIGHTS: Record<number, number> = {
  1: 0.7,
  2: 1.0,
  3: 1.25,
};

export function quantityWeight(quantity: number): number {
  const clamped = Math.max(1, Math.min(3, Math.round(quantity)));
  return QUANTITY_WEIGHTS[clamped] ?? 1;
}

export function freshnessMultiplier(freshness: number): number {
  return 0.85 + 0.15 * (Math.max(0, Math.min(100, freshness)) / 100);
}

/** Normalize a recipe. Duplicate ingredient entries are merged and clamped. */
export function normalizeRecipe(
  recipe: RecipeItemInput[],
): Array<RecipeItemInput & { ingredientName: string; cost: number }> {
  const merged = new Map<string, RecipeItemInput>();
  for (const item of recipe) {
    if (!INGREDIENTS_BY_ID[item.ingredientId]) continue;
    const quantity = Math.max(
      1,
      Math.min(GAME_CONFIG.maxQuantityPerIngredient, Math.round(item.quantity)),
    );
    const existing = merged.get(item.ingredientId);
    if (existing) {
      existing.quantity = Math.min(
        GAME_CONFIG.maxQuantityPerIngredient,
        existing.quantity + quantity,
      );
      existing.freshness = Math.min(existing.freshness, item.freshness);
    } else {
      merged.set(item.ingredientId, {
        ingredientId: item.ingredientId,
        quantity,
        freshness: Math.max(0, Math.min(100, item.freshness)),
      });
    }
  }
  return [...merged.values()].slice(0, GAME_CONFIG.maxIngredientsPerDish).map((item) => ({
    ...item,
    ingredientName: INGREDIENTS_BY_ID[item.ingredientId].name,
    cost: INGREDIENTS_BY_ID[item.ingredientId].cost,
  }));
}

/**
 * Deterministic flavor calculation for a dish.
 *
 * Ingredients contribute their six-dimensional flavor vector scaled by
 * quantity and freshness. Pairing bonuses and over-intensity conflicts are
 * then applied. The same inputs always produce exactly the same result.
 */
export function computeDish(recipe: RecipeItemInput[]): FlavorCalculation {
  const normalized = normalizeRecipe(recipe);
  const n = normalized.length;
  const totalQuantity = normalized.reduce((sum, item) => sum + item.quantity, 0);
  const raw: FlavorVector = emptyFlavorVector();
  let freshnessWeighted = 0;
  let totalCost = 0;
  let sustainableCount = 0;

  for (const item of normalized) {
    const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
    const multiplier = quantityWeight(item.quantity) * freshnessMultiplier(item.freshness);
    for (const flavor of FLAVOR_ORDER) {
      raw[flavor] += ingredient.flavors[flavor] * multiplier;
    }
    freshnessWeighted += item.freshness * item.quantity;
    totalCost += ingredient.cost * item.quantity;
    if (ingredient.sustainable) sustainableCount += 1;
  }

  const avgFreshness = totalQuantity > 0 ? freshnessWeighted / totalQuantity : 0;

  const ingredientIds = normalized.map((item) => item.ingredientId);
  const synergyRules = findSynergies(ingredientIds);
  const synergies: SynergyHit[] = synergyRules.map((rule) => ({
    id: rule.id,
    label: rule.label,
    description: rule.description,
    bonus: rule.bonus,
  }));
  for (const rule of synergyRules) {
    for (const flavor of FLAVOR_ORDER) {
      raw[flavor] += rule.bonus[flavor] ?? 0;
    }
  }

  const conflicts: ConflictHit[] = [];
  const addConflict = (id: string, label: string, description: string) => {
    if (!conflicts.some((conflict) => conflict.id === id)) {
      conflicts.push({ id, label, description });
    }
  };

  // Salty overwhelms sweet.
  if (raw.salty >= 4.5 && raw.sweet >= 1.5) {
    raw.sweet -= 1;
    addConflict(
      "salt_overload",
      "Salt Overload",
      "Too much salt flattens the sweetness and mutes the other flavors.",
    );
  }

  // Excessive heat drowns balance.
  if (raw.spicy >= 4.6) {
    if (raw.umami >= 1.5) {
      raw.umami -= 1;
    } else if (raw.sweet >= 2) {
      raw.sweet -= 1;
    }
    addConflict(
      "heat_overload",
      "Heat Overload",
      "Excessive chili overwhelms the gentler notes.",
    );
  }

  // Too much acid muddies savoriness.
  if (raw.sour >= 4.6 && raw.umami >= 1.5) {
    raw.umami -= 1;
    addConflict(
      "sour_overload",
      "Sour Overload",
      "Too much acid leaves a sharp, puckering finish.",
    );
  }

  // A bitter wall with no sweetness to soften it.
  if (raw.bitter >= 3.8 && raw.sweet <= 1.3) {
    raw.umami -= 1;
    addConflict(
      "bitter_overload",
      "Bitter Overload",
      "Bitterness has run away with the dish and buried its depth.",
    );
  }

  // Too many ingredients make everything taste like committee decisions.
  if (n >= GAME_CONFIG.maxIngredientsPerDish) {
    for (const flavor of FLAVOR_ORDER) {
      if (raw[flavor] >= 3.4) raw[flavor] -= 1;
    }
    addConflict(
      "complexity",
      "Muddled Flavors",
      "Too many ingredients make the flavor profile noisy and unfocused.",
    );
  }

  // Absolute intensity can become exhausting.
  const rawIntensity = FLAVOR_ORDER.reduce((sum, flavor) => sum + Math.max(0, raw[flavor]), 0);
  if (rawIntensity > 21) {
    let highest: FlavorKey = "umami";
    for (const flavor of FLAVOR_ORDER) {
      if (raw[flavor] > raw[highest]) highest = flavor;
    }
    raw[highest] = Math.max(0, raw[highest] - 1);
    addConflict(
      "intensity",
      "Overwhelming",
      "The overall intensity is so high that nuance disappears.",
    );
  }

  const flavors: FlavorVector = FLAVOR_ORDER.reduce((vector, flavor) => {
    vector[flavor] = clampFlavor(raw[flavor]);
    return vector;
  }, {} as FlavorVector);

  const isZero = FLAVOR_ORDER.every((flavor) => flavors[flavor] === 0);
  const isValid = n > 0 && !isZero;

  let quality = 0;
  if (isValid) {
    let q = 0.6 + (avgFreshness / 100) * 0.28;
    q += Math.min(3, synergies.length) * 0.035;
    q -= conflicts.length * 0.045;
    if (n === 1) q -= 0.02;
    if (n >= 5) q -= (n - 4) * 0.025;
    const sorted = FLAVOR_ORDER.map((flavor) => flavors[flavor]).sort((a, b) => b - a);
    if (sorted[0] >= 3 && sorted[0] - sorted[1] >= 2) q += 0.02;
    quality = Math.round(clamp(q, 0.45, 1.1) * 100) / 100;
  }

  return {
    flavors,
    synergies,
    conflicts,
    quality,
    avgFreshness: Math.round(avgFreshness),
    ingredientCount: n,
    totalQuantity,
    totalCost,
    sustainableCount,
    dominantFlavor: dominantFlavor(flavors),
    isValid,
  };
}

export interface TargetScore {
  score: number;
  deviations: Record<FlavorKey, number>;
  rawScore: number;
  coveragePenalty: number;
}

/**
 * Compare a dish's flavor vector with a target profile.
 *
 * Headline flavors are scored against their midpoint. Small background notes
 * are only penalized when they leave the acceptable band, so a stray hint of
 * an unrelated flavor does not ruin an otherwise excellent dish.
 */
export function scoreFlavorAgainstTarget(
  flavors: FlavorVector,
  target: FlavorTarget,
  weightsOverride?: Partial<Record<FlavorKey, number>>,
): TargetScore {
  let weightSum = 0;
  let errorSum = 0;
  const deviations = {} as Record<FlavorKey, number>;
  let coveragePenalty = 0;

  for (const flavor of FLAVOR_ORDER) {
    const range = target[flavor];
    if (!range) continue;
    const weight = weightsOverride?.[flavor] ?? range.weight;
    const midpoint = targetMidpoint(range);
    const deviation = flavors[flavor] - midpoint;
    deviations[flavor] = deviation;

    let error: number;
    if (weight >= 0.6) {
      error = Math.abs(deviation);
    } else if (flavors[flavor] < range.min) {
      error = range.min - flavors[flavor];
    } else if (flavors[flavor] > range.max) {
      error = flavors[flavor] - range.max;
    } else {
      error = 0;
    }

    // Small background dims still contribute a tiny amount to the denominator.
    const effectiveWeight = Math.max(0, weight);
    weightSum += effectiveWeight;
    errorSum += error * effectiveWeight;

    if (weight >= 1 && Math.abs(deviation) >= 2) {
      coveragePenalty += Math.abs(deviation) >= 3 ? 12 : 8;
    }
  }

  if (weightSum === 0) {
    return { score: 0, deviations, rawScore: 0, coveragePenalty: 0 };
  }

  const rawScore = 100 * (1 - errorSum / (5 * weightSum));
  const score = clamp(rawScore - coveragePenalty, 0, 100);
  return {
    score: Math.round(score),
    deviations,
    rawScore: Math.round(rawScore * 10) / 10,
    coveragePenalty,
  };
}

export function gradeForScore(score: number): Grade {
  if (score >= 95) return "perfect";
  if (score >= 80) return "great";
  if (score >= 65) return "good";
  if (score >= 45) return "meh";
  if (score >= 25) return "poor";
  return "terrible";
}

const RAW_GRADE_LABELS: Record<Grade, string> = {
  perfect: "Perfect",
  great: "Excellent",
  good: "Good",
  meh: "Acceptable",
  poor: "Poor",
  terrible: "Terrible",
};

export const GRADE_LABELS = localizeRecord(RAW_GRADE_LABELS, [
  "perfect",
  "great",
  "good",
  "meh",
  "poor",
  "terrible",
]);

export const GRADE_COLORS: Record<Grade, string> = {
  perfect: "#ffc857",
  great: "#8fbf7f",
  good: "#6cc7c3",
  meh: "#ddc597",
  poor: "#f28b50",
  terrible: "#e4574f",
};

function complaintFor(
  calculation: FlavorCalculation,
  target: FlavorTarget,
  archetype: CustomerArchetype,
  deviations: Record<FlavorKey, number>,
): string | null {
  // A disliked flavor is the most serious problem a dish can have.
  let worstDislike: FlavorKey | null = null;
  let worstDislikeValue = 0;
  for (const flavor of archetype.disliked) {
    if (calculation.flavors[flavor] > worstDislikeValue) {
      worstDislike = flavor;
      worstDislikeValue = calculation.flavors[flavor];
    }
  }
  if (worstDislike && worstDislikeValue >= 2) {
    return `It is a little too ${FLAVORS[worstDislike].label.toLowerCase()} for my taste`;
  }

  const focus = targetFocusFlavors(target, 0.8);
  let worstFlavor: FlavorKey | null = null;
  let worstError = 0;
  for (const flavor of focus) {
    const error = Math.abs(deviations[flavor] ?? 0);
    if (error > worstError) {
      worstError = error;
      worstFlavor = flavor;
    }
  }

  if (worstFlavor && worstError >= 0.75) {
    const flavor = FLAVORS[worstFlavor];
    const deviation = deviations[worstFlavor] ?? 0;
    if (deviation < 0) {
      return `It needs a little more ${flavor.label.toLowerCase()}`;
    }
    return `It is a touch too ${flavor.label.toLowerCase()} for me`;
  }

  if (calculation.conflicts.length > 0) {
    return "The flavors are a little muddled";
  }

  return null;
}

function feedbackFor(
  calculation: FlavorCalculation,
  target: FlavorTarget,
  archetype: CustomerArchetype,
  breakdown: ScoreBreakdown,
  rng: () => number,
): string {
  const grade = gradeForScore(breakdown.finalScore);
  const complaint = complaintFor(
    calculation,
    target,
    archetype,
    breakdown.deviations,
  );

  const baseByGrade: Record<Grade, string[]> = {
    perfect: [
      "Perfect! Exactly what I was craving.",
      "This is exactly the flavor I had in mind. Beautiful.",
      "Yes — that is the craving, down to the last bite.",
    ],
    great: [
      complaint ? `${complaint}, but otherwise excellent.` : "Excellent. This is very close to perfect.",
      complaint ? `Very close! ${complaint}, and it would be perfect.` : "Excellent balance. I am impressed.",
      complaint ? `Strong dish. ${complaint}.` : "That is a very good plate of food.",
    ],
    good: [
      complaint ? `Lovely. ${complaint}.` : "Lovely dish. I would order it again.",
      complaint ? `Tasty, though ${complaint.toLowerCase()}.` : "Good cooking. I am satisfied.",
      "A nice dish. It has a clear point of view.",
    ],
    meh: [
      complaint ? `Hmm. ${complaint}.` : "It is fine, but it does not quite hit the craving.",
      complaint ? `It is okay. ${complaint}, if you ask me.` : "Acceptable. I might try something else next time.",
      "Not bad, not quite right. The idea is there.",
    ],
    poor: [
      complaint ? `I am sorry, this is not quite it. ${complaint}.` : "This is not what I was craving at all.",
      complaint ? `The flavors are off for me. ${complaint}.` : "I wanted to like this, but the balance is wrong.",
      "This misses the mark for me, I am afraid.",
    ],
    terrible: [
      complaint ? `I cannot eat this. ${complaint}.` : "I cannot eat this. The flavors are overwhelming.",
      complaint ? `No, no. ${complaint}. This is not a dish I can finish.` : "This is not something I can finish.",
      "I am sorry. This one went very wrong.",
    ],
  };

  const pool = baseByGrade[grade];
  let text = pool[Math.floor(rng() * pool.length) % pool.length];

  if (grade !== "terrible" && grade !== "poor") {
    if (calculation.synergies.length > 0 && breakdown.finalScore >= 78) {
      const pairing = calculation.synergies[0];
      text += ` The ${pairing.label.toLowerCase()} pairing was a lovely touch.`;
    }
    if (calculation.sustainableCount >= 2 && breakdown.finalScore >= 65) {
      text += " I appreciate the fresh, thoughtful ingredients too.";
    }
  }

  return text;
}

/**
 * Full dish evaluation: flavor math, target match, customer modifiers, and
 * personality-flavored feedback. Deterministic for identical inputs.
 */
export function evaluateDish(
  recipe: RecipeItemInput[],
  context: EvaluationContext,
): DishEvaluation {
  const calculation = computeDish(recipe);
  const targetScore = scoreFlavorAgainstTarget(calculation.flavors, context.target);
  let baseScore = targetScore.score;

  if (!calculation.isValid) baseScore = 0;

  const qualityBonus = calculation.isValid
    ? Math.round((calculation.quality - 0.85) * 22)
    : 0;

  let favoriteBonus = 0;
  for (const flavor of context.archetype.favorites) {
    if (calculation.flavors[flavor] >= 3) favoriteBonus += 2;
  }
  favoriteBonus = Math.min(4, favoriteBonus);

  let dislikedPenalty = 0;
  for (const flavor of context.archetype.disliked) {
    const value = calculation.flavors[flavor];
    if (value >= 3) dislikedPenalty -= 7;
    else if (value >= 2) dislikedPenalty -= 3;
  }
  dislikedPenalty = Math.max(-10, dislikedPenalty);

  const toleranceBonus = context.archetype.tolerance + context.difficultyTolerance;
  const ecoBonus = calculation.sustainableCount >= 2 ? 2 : 0;
  const loyaltyBonus = Math.min(3, Math.floor(context.loyalty / 2));
  const staffBonus = context.staffBonus;

  let finalScore =
    baseScore +
    qualityBonus +
    favoriteBonus +
    dislikedPenalty +
    toleranceBonus +
    ecoBonus +
    loyaltyBonus +
    staffBonus;

  if (!calculation.isValid) finalScore = 0;
  finalScore = clamp(Math.round(finalScore), 0, 100);
  // A truly perfect flavor match should remain reachable even for strict
  // personalities. The base score is the dominant term.
  if (baseScore >= 99 && finalScore < 95) finalScore = 95;

  const breakdown: ScoreBreakdown = {
    baseScore,
    qualityBonus,
    favoriteBonus,
    dislikedPenalty,
    toleranceBonus,
    ecoBonus,
    loyaltyBonus,
    staffBonus,
    finalScore,
    deviations: targetScore.deviations,
  };

  const grade = gradeForScore(finalScore);
  const feedbackRng = mulberry32(
    makeSeed(
      context.archetype.id,
      JSON.stringify(recipe),
      String(finalScore),
      String(calculation.quality),
    ),
  );
  const genericFeedback: Record<Grade, string> = {
    perfect: "This plate has a clear, thoughtful balance. I would gladly come back for it.",
    great: "A lovely dish. The flavors are close to what I was hoping for.",
    good: "Good cooking. It is not quite my dream plate, but I enjoyed it.",
    meh: "It is acceptable, though it does not quite answer my craving.",
    poor: "The flavors miss the mark for me, I am afraid.",
    terrible: "This one went too far for me. I cannot finish it.",
  };
  const feedback =
    getLanguage() === "en"
      ? feedbackFor(calculation, context.target, context.archetype, breakdown, feedbackRng)
      : t(genericFeedback[grade]);
  const customerReaction = pickReaction(context.archetype, grade, feedbackRng);

  return {
    calculation,
    score: finalScore,
    grade,
    breakdown,
    feedback,
    customerReaction,
  };
}

export function flavorDeltaLabel(
  calculation: FlavorCalculation,
  target: FlavorTarget,
  notebookLevel: number,
): string | null {
  if (notebookLevel <= 0) return null;
  const focus = targetFocusFlavors(target, 0.8);
  if (focus.length === 0) return null;
  const scored = focus
    .map((flavor) => {
      const range = target[flavor];
      const mid = targetMidpoint(range);
      const delta = calculation.flavors[flavor] - mid;
      return { flavor, delta: Math.abs(delta), actualDelta: delta };
    })
    .sort((a, b) => b.delta - a.delta);
  const biggest = scored[0];
  if (biggest.delta < 0.5) {
    return t("Your profile is sitting right on the customer's target.");
  }
  if (notebookLevel === 1) {
    return t("Notebook: {flavor} is {direction}.", {
      flavor: FLAVORS[biggest.flavor].label.toLowerCase(),
      direction: t(
        biggest.actualDelta > 0 ? "running a little high" : "running a little low",
      ),
    });
  }
  const second = scored[1];
  const extra =
    second && second.delta >= 1
      ? t(" The {flavor} is {direction} too.", {
          flavor: FLAVORS[second.flavor].label.toLowerCase(),
          direction: t(second.actualDelta > 0 ? "high" : "low"),
        })
      : "";
  return `${t("Notebook: {action} the {flavor}.", {
    action: t(biggest.actualDelta > 0 ? "ease off" : "lean into"),
    flavor: FLAVORS[biggest.flavor].label.toLowerCase(),
  })}${extra}`;
}
