import type {
  CustomerArchetype,
  DishEvaluation,
  DishWorld,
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
import { FLAVOR_ORDER, clamp, dominantFlavor, emptyFlavorVector } from "./flavors";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import {
  applyTally,
  runRules,
  type EffectTally,
  type RuleContext,
} from "./configuration/ruleEngine";
import { combinedTraits, pickReaction } from "./customers";
import { findSynergies } from "./synergies";
import { makeSeed, mulberry32 } from "./rng";
import { targetFocusFlavors, targetMidpoint } from "./orders";
import { getLanguage, localizeRecord, t } from "../i18n";

export function quantityWeight(quantity: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { flavor, limits } = rules.params;
  const weights = [
    flavor.quantity1,
    flavor.quantity2,
    flavor.quantity3,
    flavor.quantity4,
    flavor.quantity5,
    flavor.quantity6,
  ];
  return weights[clamp(Math.round(quantity), 1, limits.unitsPerIngredient) - 1] ?? 1;
}

export function freshnessMultiplier(freshness: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { freshnessFloor, freshnessRange } = rules.params.flavor;
  return freshnessFloor + freshnessRange * (Math.max(0, Math.min(100, freshness)) / 100);
}

/** Normalize a recipe. Duplicate entries follow the profile's rule and are clamped. */
export function normalizeRecipe(
  recipe: RecipeItemInput[],
  rules: Ruleset,
): Array<RecipeItemInput & { ingredientName: string; cost: number }> {
  rules ??= OFFICIAL_RULES;
  const { limits, flavor } = rules.params;
  const merged = new Map<string, RecipeItemInput>();
  for (const item of recipe) {
    if (!rules.ingredientById[item.ingredientId]) continue;
    const quantity = Math.max(
      1,
      Math.min(limits.unitsPerIngredient, Math.round(item.quantity)),
    );
    const existing = merged.get(item.ingredientId);
    if (existing) {
      if (flavor.duplicates === "first") continue;
      existing.quantity =
        flavor.duplicates === "strongest"
          ? Math.max(existing.quantity, quantity)
          : Math.min(limits.unitsPerIngredient, existing.quantity + quantity);
      existing.freshness = Math.min(existing.freshness, item.freshness);
    } else {
      merged.set(item.ingredientId, {
        ingredientId: item.ingredientId,
        quantity,
        freshness: Math.max(0, Math.min(100, item.freshness)),
      });
    }
  }
  return [...merged.values()].slice(0, limits.ingredientsPerDish).map((item) => ({
    ...item,
    ingredientName: rules.ingredientById[item.ingredientId].name,
    cost: rules.ingredientById[item.ingredientId].cost,
  }));
}

/** World values shared by every rule context. */
export function worldFacts(world: DishWorld | undefined): Record<string, RuleContext[string]> {
  if (!world) return {};
  return {
    "time.day": world.day,
    "time.minute": world.minute,
    "restaurant.level": world.level,
    "restaurant.reputation": world.reputation,
    "restaurant.stars": world.stars,
    "restaurant.coins": world.coins,
    "restaurant.served": world.served,
    "restaurant.waste": world.waste,
    "event.id": world.eventIds,
    "weather.id": world.weatherId,
    "season.id": world.seasonId,
  };
}

/** What changed the pot at one step, for the laboratory's breakdowns. */
export interface DishStep {
  kind: "base" | "ingredient" | "world" | "effect" | "synergy" | "conflict" | "rounding";
  id: string;
  label: string;
  change: Partial<FlavorVector>;
  quality?: number;
}

export interface DishTrace {
  steps: DishStep[];
  /** Flavor totals just before they are rounded and limited. */
  raw: FlavorVector;
  qualityParts: Array<{ label: string; value: number }>;
}

/** Rounding strategy of the profile. The official game rounds to whole points. */
function roundFlavor(value: number, rules: Ruleset): number {
  switch (rules.params.flavor.rounding) {
    case "down":
      return Math.floor(value + 1e-9);
    case "up":
      return Math.ceil(value - 1e-9);
    case "half":
      return Math.round(value * 2) / 2;
    default:
      return Math.round(value);
  }
}

/**
 * Deterministic flavor calculation for a dish.
 *
 * Ingredients contribute their six-dimensional flavor vector scaled by
 * quantity and freshness. Pairing bonuses and over-intensity conflicts are
 * then applied. The same inputs always produce exactly the same result.
 */
export function computeDish(
  recipe: RecipeItemInput[],
  rules: Ruleset,
  world?: DishWorld,
): FlavorCalculation {
  return calculate(recipe, rules ?? OFFICIAL_RULES, world);
}

/** The same calculation, with every step recorded. */
export function explainDish(
  recipe: RecipeItemInput[],
  rules: Ruleset,
  world?: DishWorld,
): { calculation: FlavorCalculation; trace: DishTrace } {
  const trace: DishTrace = { steps: [], raw: emptyFlavorVector(), qualityParts: [] };
  const calculation = calculate(recipe, rules, world, trace);
  return { calculation, trace };
}

function calculate(
  recipe: RecipeItemInput[],
  rules: Ruleset,
  world?: DishWorld,
  trace?: DishTrace,
): FlavorCalculation {
  const { params, flavorOrder } = rules;
  const normalized = normalizeRecipe(recipe, rules);
  const n = normalized.length;
  const totalQuantity = normalized.reduce((sum, item) => sum + item.quantity, 0);
  const raw: FlavorVector = emptyFlavorVector();
  let freshnessWeighted = 0;
  let totalCost = 0;
  let sustainableCount = 0;

  // Records the difference between two moments of the pot, for explainDish only.
  let before = trace ? { ...raw } : raw;
  const record = (kind: DishStep["kind"], id: string, label: string, quality?: number) => {
    if (!trace) return;
    const change: Partial<FlavorVector> = {};
    for (const flavor of FLAVOR_ORDER) {
      const difference = raw[flavor] - before[flavor];
      if (Math.abs(difference) > 1e-9) change[flavor] = difference;
    }
    before = { ...raw };
    if (kind === "base" && Object.keys(change).length === 0) return;
    trace.steps.push({ kind, id, label, change, ...(quality ? { quality } : {}) });
  };

  for (const flavor of flavorOrder) raw[flavor] = rules.flavors[flavor].base;
  record("base", "base", "Base value");

  for (const item of normalized) {
    const ingredient = rules.ingredientById[item.ingredientId];
    const multiplier =
      quantityWeight(item.quantity, rules) *
      freshnessMultiplier(item.freshness, rules) *
      (ingredient.intensity ?? 1);
    for (const flavor of flavorOrder) {
      raw[flavor] += Math.min(
        params.flavor.contributionCap,
        ingredient.flavors[flavor] * multiplier,
      );
    }
    freshnessWeighted += item.freshness * item.quantity;
    totalCost += ingredient.cost * item.quantity;
    if (ingredient.sustainable) sustainableCount += 1;
    record("ingredient", ingredient.id, item.ingredientName);
  }

  const avgFreshness = totalQuantity > 0 ? freshnessWeighted / totalQuantity : 0;
  const ingredientIds = normalized.map((item) => item.ingredientId);

  if (world?.flavorScale) {
    for (const flavor of flavorOrder) raw[flavor] *= world.flavorScale[flavor] ?? 1;
    record("world", "event", "Today's events");
  }
  const special = ingredientEffects(normalized, raw, rules);
  for (const effect of special.effects) record("effect", effect.id, effect.label);

  // Conditional pairings and custom conflicts read the pot through this view.
  const facts = (synergyCount: number): RuleContext => {
    const used = ingredientIds.map((id) => rules.ingredientById[id]);
    return {
      ...worldFacts(world),
      ...Object.fromEntries(FLAVOR_ORDER.map((flavor) => [`flavor.${flavor}`, raw[flavor]])),
      "dish.ingredients": n,
      "dish.units": totalQuantity,
      "dish.freshness": avgFreshness,
      "dish.cost": totalCost,
      "dish.sustainable": sustainableCount,
      "dish.synergies": synergyCount,
      "dish.ingredient": ingredientIds,
      "dish.category": used.map((ingredient) => ingredient.category),
      "dish.tag": used.flatMap((ingredient) => ingredient.tags ?? []),
    };
  };

  const conditional = rules.synergies.some((rule) => rule.conditions && rule.conditions.length > 0);
  const synergyRules = findSynergies(
    ingredientIds,
    rules,
    conditional ? facts(0) : undefined,
    world?.level,
  );
  const synergies: SynergyHit[] = synergyRules.map((rule) => {
    const units = normalized
      .filter((item) => rule.ingredients.includes(item.ingredientId))
      .map((item) => item.quantity);
    const strength = params.synergy.strength * Math.min(rule.stacks ?? 1, ...units);
    return {
      id: rule.id,
      label: rule.label,
      description: rule.description,
      bonus: strength === 1 ? rule.bonus : scaleVector(rule.bonus, strength),
    };
  });
  for (const hit of synergies) {
    for (const flavor of flavorOrder) {
      raw[flavor] += hit.bonus[flavor] ?? 0;
    }
    record("synergy", hit.id, hit.label);
  }

  const conflicts = officialConflicts(raw, n, rules, record);
  const custom =
    rules.conflicts.length > 0
      ? runRules(rules.conflicts, "dish", facts(synergies.length))
      : undefined;
  const customConflicts: ConflictHit[] = custom ? applyCustomConflicts(custom, raw, rules) : [];
  if (custom && customConflicts.length > 0) {
    record("conflict", "custom", customConflicts.map((hit) => hit.label).join(", "));
  }

  const flavors: FlavorVector = FLAVOR_ORDER.reduce((vector, flavor) => {
    const { min, max, enabled } = rules.flavors[flavor];
    vector[flavor] = enabled ? Math.max(min, Math.min(max, roundFlavor(raw[flavor], rules))) : 0;
    return vector;
  }, {} as FlavorVector);
  if (trace) {
    trace.raw = { ...raw };
    Object.assign(raw, flavors);
    record("rounding", "rounding", "Rounding and limits");
  }

  const isZero = FLAVOR_ORDER.every((flavor) => flavors[flavor] === 0);
  const isValid = n > 0 && !isZero;

  let quality = 0;
  if (isValid) {
    const settings = params.quality;
    let q = settings.base + (avgFreshness / 100) * settings.freshness;
    const note = (label: string, change: number) => {
      q += change;
      if (trace && Math.abs(change) > 1e-9) trace.qualityParts.push({ label, value: change });
    };
    trace?.qualityParts.push(
      { label: "Starting quality", value: settings.base },
      { label: "Freshness", value: q - settings.base },
    );
    note(
      "Pairings",
      Math.min(params.synergy.qualityCap, synergies.length) * params.synergy.qualityBonus,
    );
    note("Conflicts", -(conflicts.length * params.conflicts.qualityLoss));
    if (n === 1) note("Single ingredient", -settings.singlePenalty);
    if (n > settings.crowdFree) {
      note("Too many ingredients", -((n - settings.crowdFree) * settings.crowdPenalty));
    }
    const sorted = FLAVOR_ORDER.map((flavor) => flavors[flavor]).sort((a, b) => b - a);
    if (
      sorted[0] >= params.flavor.dominanceLevel &&
      sorted[0] - sorted[1] >= params.flavor.dominanceLead
    ) {
      note("Clear focus", params.flavor.dominanceBonus);
    }
    note("Ingredients", special.quality);
    note("Staff and skills", world?.quality ?? 0);
    if (custom) note("Custom conflicts", applyTally(custom, "dish.quality", q) - q);
    quality =
      Math.round(clamp(q, settings.minimum, Math.max(settings.minimum, settings.maximum)) * 100) /
      100;
  }

  return {
    flavors,
    synergies,
    conflicts: customConflicts.length > 0 ? [...conflicts, ...customConflicts] : conflicts,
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

function scaleVector(vector: Partial<FlavorVector>, factor: number): Partial<FlavorVector> {
  return Object.fromEntries(
    Object.entries(vector).map(([flavor, value]) => [flavor, value * factor]),
  );
}

const NO_EFFECTS = { quality: 0, effects: [] };

/** Spoilage, special cooking effects, textures, and clashes. */
function ingredientEffects(
  items: Array<RecipeItemInput & { ingredientName: string }>,
  raw: FlavorVector,
  rules: Ruleset,
): { quality: number; effects: Array<{ id: string; label: string }> } {
  const used = items.map((item) => ({ item, ingredient: rules.ingredientById[item.ingredientId] }));
  // Official ingredients have none of these properties.
  const plain = used.every(
    ({ ingredient }) =>
      !ingredient.spoilEffect &&
      !ingredient.cookingEffect &&
      !ingredient.quality &&
      !ingredient.texture &&
      !ingredient.avoidWith,
  );
  if (plain) return NO_EFFECTS;
  const effects: Array<{ id: string; label: string }> = [];
  const { quality: settings } = rules.params;
  let quality = 0;

  for (const { item, ingredient } of used) {
    const effect = ingredient.spoilEffect ?? "none";
    if (effect === "none" || item.freshness > (ingredient.spoilAt ?? 0)) continue;
    if (effect === "sour" || effect === "bitter") {
      if (rules.flavors[effect].enabled) raw[effect] += 1;
    } else if (effect === "quality") {
      quality -= 0.1;
    }
    effects.push({ id: `spoiled:${ingredient.id}`, label: ingredient.name });
  }

  // Each special effect works once per dish, however many ingredients carry it.
  const special = new Set(used.map(({ ingredient }) => ingredient.cookingEffect ?? "none"));
  const present = rules.flavorOrder.filter((flavor) => raw[flavor] > 0);
  if (special.has("mellow") && present.length > 0) {
    const strongest = present.reduce((a, b) => (raw[b] > raw[a] ? b : a));
    raw[strongest] = Math.max(0, raw[strongest] - 1);
    effects.push({ id: "mellow", label: "Mellow" });
  }
  if (special.has("brighten") && present.length > 0) {
    const weakest = present.reduce((a, b) => (raw[b] < raw[a] ? b : a));
    raw[weakest] += 1;
    effects.push({ id: "brighten", label: "Brighten" });
  }
  if (special.has("deepen") && rules.flavors.umami.enabled) {
    raw.umami += 1;
    effects.push({ id: "deepen", label: "Deepen" });
  }

  if (used.length > 0) {
    quality += used.reduce((sum, { ingredient }) => sum + (ingredient.quality ?? 0), 0) / used.length;
  }
  const textures = new Set(
    used.flatMap(({ ingredient }) => (ingredient.texture ? [ingredient.texture.toLowerCase()] : [])),
  );
  if (textures.size >= 2) quality += settings.textureBonus;
  for (let i = 0; i < used.length; i++) {
    for (let j = i + 1; j < used.length; j++) {
      const a = used[i].ingredient;
      const b = used[j].ingredient;
      if (
        a.avoidWith?.some((id) => id === b.id || id === b.category) ||
        b.avoidWith?.some((id) => id === a.id || id === a.category)
      ) {
        quality -= settings.clashPenalty;
      }
    }
  }
  return { quality, effects };
}

/** The six built-in conflicts, checked in a fixed order on the running totals. */
function officialConflicts(
  raw: FlavorVector,
  n: number,
  rules: Ruleset,
  record: (kind: DishStep["kind"], id: string, label: string) => void,
): ConflictHit[] {
  const settings = rules.params.conflicts;
  const loss = settings.flavorLoss;
  const conflicts: ConflictHit[] = [];
  const addConflict = (id: string, label: string, description: string) => {
    conflicts.push({ id, label, description });
    record("conflict", id, label);
  };

  // Salty overwhelms sweet.
  if (settings.salt && raw.salty >= settings.saltLevel && raw.sweet >= settings.saltSweet) {
    raw.sweet -= loss;
    addConflict(
      "salt_overload",
      "Salt Overload",
      "Too much salt flattens the sweetness and mutes the other flavors.",
    );
  }

  // Excessive heat drowns balance.
  if (settings.heat && raw.spicy >= settings.heatLevel) {
    if (raw.umami >= settings.heatUmami) {
      raw.umami -= loss;
    } else if (raw.sweet >= settings.heatSweet) {
      raw.sweet -= loss;
    }
    addConflict(
      "heat_overload",
      "Heat Overload",
      "Excessive chili overwhelms the gentler notes.",
    );
  }

  // Too much acid muddies savoriness.
  if (settings.sour && raw.sour >= settings.sourLevel && raw.umami >= settings.sourUmami) {
    raw.umami -= loss;
    addConflict(
      "sour_overload",
      "Sour Overload",
      "Too much acid leaves a sharp, puckering finish.",
    );
  }

  // A bitter wall with no sweetness to soften it.
  if (settings.bitter && raw.bitter >= settings.bitterLevel && raw.sweet <= settings.bitterSweet) {
    raw.umami -= loss;
    addConflict(
      "bitter_overload",
      "Bitter Overload",
      "Bitterness has run away with the dish and buried its depth.",
    );
  }

  // Too many ingredients make everything taste like committee decisions.
  if (settings.crowding && n >= settings.crowdingCount) {
    for (const flavor of rules.flavorOrder) {
      if (raw[flavor] >= settings.crowdingLevel) raw[flavor] -= loss;
    }
    addConflict(
      "complexity",
      "Muddled Flavors",
      "Too many ingredients make the flavor profile noisy and unfocused.",
    );
  }

  // Absolute intensity can become exhausting.
  const rawIntensity = FLAVOR_ORDER.reduce((sum, flavor) => sum + Math.max(0, raw[flavor]), 0);
  if (settings.intensity && rawIntensity > settings.intensityTotal) {
    let highest: FlavorKey = "umami";
    for (const flavor of FLAVOR_ORDER) {
      if (raw[flavor] > raw[highest]) highest = flavor;
    }
    raw[highest] = Math.max(0, raw[highest] - loss);
    addConflict(
      "intensity",
      "Overwhelming",
      "The overall intensity is so high that nuance disappears.",
    );
  }
  return conflicts;
}

/** Apply the flavor effects of custom conflicts. Their quality effect is applied later. */
function applyCustomConflicts(tally: EffectTally, raw: FlavorVector, rules: Ruleset): ConflictHit[] {
  for (const flavor of rules.flavorOrder) {
    raw[flavor] = applyTally(tally, `flavor.${flavor}`, raw[flavor]);
  }
  const fired = new Set(tally.fired);
  return rules.conflicts
    .filter((rule) => fired.has(rule.id))
    .map((rule) => ({
      id: rule.id,
      label: rules.text(rule.name),
      description: rules.text(rule.description),
    }));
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
  rules: Ruleset,
  /** Extra importance per flavor for this guest. */
  emphasis?: Partial<Record<FlavorKey, number>>,
): TargetScore {
  rules ??= OFFICIAL_RULES;
  const { scoring } = rules.params;
  let weightSum = 0;
  let errorSum = 0;
  const deviations = {} as Record<FlavorKey, number>;
  let coveragePenalty = 0;

  for (const flavor of FLAVOR_ORDER) {
    const range = target[flavor];
    if (!range) continue;
    const { enabled, importance } = rules.flavors[flavor];
    if (!enabled) {
      deviations[flavor] = 0;
      continue;
    }
    const weight = range.weight;
    const midpoint = targetMidpoint(range);
    const deviation = flavors[flavor] - midpoint;
    deviations[flavor] = deviation;

    const headline = weight >= scoring.headlineWeight;
    if (!headline && scoring.background === "ignore") continue;
    let error: number;
    if (headline || scoring.background === "midpoint") {
      error = Math.abs(deviation);
    } else if (flavors[flavor] < range.min) {
      error = range.min - flavors[flavor];
    } else if (flavors[flavor] > range.max) {
      error = flavors[flavor] - range.max;
    } else {
      error = 0;
    }

    // Small background dims still contribute a tiny amount to the denominator.
    const effectiveWeight = Math.max(0, weight) * importance * (emphasis?.[flavor] ?? 1);
    weightSum += effectiveWeight;
    errorSum += error * effectiveWeight;

    const distance = Math.abs(deviation);
    if (weight >= scoring.coverageWeight && effectiveWeight > 0) {
      if (distance >= scoring.coverageSevereGap) coveragePenalty += scoring.coverageSeverePenalty;
      else if (distance >= scoring.coverageGap) coveragePenalty += scoring.coveragePenalty;
    }
  }

  if (weightSum === 0) {
    return { score: 0, deviations, rawScore: 0, coveragePenalty: 0 };
  }

  const rawScore = 100 * (1 - errorSum / (scoring.errorScale * weightSum));
  const score = clamp(rawScore - coveragePenalty, 0, 100);
  return {
    score: Math.round(score),
    deviations,
    rawScore: Math.round(rawScore * 10) / 10,
    coveragePenalty,
  };
}

export function gradeForScore(score: number, rules: Ruleset): Grade {
  rules ??= OFFICIAL_RULES;
  const { scoring } = rules.params;
  if (score >= scoring.perfect) return "perfect";
  if (score >= scoring.great) return "great";
  if (score >= scoring.good) return "good";
  if (score >= scoring.meh) return "meh";
  if (score >= scoring.poor) return "poor";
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
  rules: Ruleset,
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
    return `It is a little too ${rules.flavors[worstDislike].label.toLowerCase()} for my taste`;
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
    const flavor = rules.flavors[worstFlavor];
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
  rules: Ruleset,
): string {
  const grade = gradeForScore(breakdown.finalScore, rules);
  const complaint = complaintFor(
    calculation,
    target,
    archetype,
    breakdown.deviations,
    rules,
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

/** Per-guest importance of each flavor, or nothing for guests without preferences. */
export function guestEmphasis(
  archetype: CustomerArchetype,
): Partial<Record<FlavorKey, number>> | undefined {
  if (!archetype.weights && !archetype.strictAvoid) return undefined;
  const emphasis = { ...archetype.weights };
  if (archetype.strictAvoid) {
    for (const flavor of archetype.disliked) emphasis[flavor] = (emphasis[flavor] ?? 1) * 2;
  }
  return emphasis;
}

/** Facts about a guest that order and arrival rules can check. */
export function guestFacts(archetype: CustomerArchetype, loyalty: number, rules: Ruleset): RuleContext {
  return {
    "customer.id": archetype.id,
    "customer.trait": archetype.traits ?? [],
    "customer.category": rules.guestCategories[archetype.id] ?? "",
    "customer.tier": archetype.difficulty,
    "customer.special": archetype.special ? 1 : 0,
    "customer.loyalty": loyalty,
  };
}

/** Facts about a finished dish that order rules can check. */
export function dishFacts(
  recipe: RecipeItemInput[],
  calculation: FlavorCalculation,
  rules: Ruleset,
): RuleContext {
  const used = normalizeRecipe(recipe, rules).map((item) => rules.ingredientById[item.ingredientId]);
  return {
    ...Object.fromEntries(
      FLAVOR_ORDER.map((flavor) => [`flavor.${flavor}`, calculation.flavors[flavor]]),
    ),
    "dish.ingredients": calculation.ingredientCount,
    "dish.units": calculation.totalQuantity,
    "dish.freshness": calculation.avgFreshness,
    "dish.cost": calculation.totalCost,
    "dish.sustainable": calculation.sustainableCount,
    "dish.synergies": calculation.synergies.length,
    "dish.ingredient": used.map((ingredient) => ingredient.id),
    "dish.category": used.map((ingredient) => ingredient.category),
    "dish.tag": used.flatMap((ingredient) => ingredient.tags ?? []),
    "order.quality": Math.round(calculation.quality * 100),
  };
}

/** Trait, request, and rule adjustments. Always empty in the official game. */
function scoreExtras(
  recipe: RecipeItemInput[],
  calculation: FlavorCalculation,
  context: EvaluationContext,
  rules: Ruleset,
): NonNullable<ScoreBreakdown["extras"]> {
  const { archetype } = context;
  const extras: NonNullable<ScoreBreakdown["extras"]> = [];
  const add = (label: string, value: number) => {
    if (value !== 0) extras.push({ label, value });
  };
  const uses = (id: string) => recipe.some((item) => item.ingredientId === id);

  if (archetype.traits?.length) {
    const traits = combinedTraits(archetype, rules);
    add("Strictness", traits.tolerance * rules.params.scoring.personality);
    if (calculation.ingredientCount >= 4) add("Variety", traits.varietyBonus);
    if (calculation.sustainableCount >= rules.params.scoring.ecoCount) {
      add("Sustainable choice", traits.ecoBonus);
    } else if (calculation.sustainableCount === 0) {
      add("Unsustainable choice", -traits.ecoPenalty);
    }
    if (archetype.signature?.some(uses)) add("Signature ingredient", traits.signatureBonus);
  }
  if (context.request && uses(context.request)) {
    add("Special request", rules.params.guests.requestScore);
  }
  const scoring = rules.rules.filter(
    (rule) => rule.trigger === "order" && rule.effects.some((effect) => effect.target === "order.score"),
  );
  if (scoring.length > 0) {
    // The score itself is not known yet, so conditions on it do not match here.
    const tally = runRules(scoring, "order", {
      ...worldFacts(context.world),
      ...guestFacts(archetype, context.loyalty, rules),
      ...dishFacts(recipe, calculation, rules),
    });
    add("House rules", tally.add["order.score"] ?? 0);
  }
  return extras;
}

/**
 * The numbers behind an evaluation, without the written feedback. Searches use
 * it because they score hundreds of dishes and show only a few.
 */
export function scoreDish(
  recipe: RecipeItemInput[],
  context: EvaluationContext,
  rules: Ruleset,
): { calculation: FlavorCalculation; score: number; breakdown: ScoreBreakdown } {
  rules ??= OFFICIAL_RULES;
  const { scoring } = rules.params;
  const { archetype } = context;
  const calculation = computeDish(recipe, rules, context.world);
  const targetScore = scoreFlavorAgainstTarget(
    calculation.flavors,
    context.target,
    rules,
    guestEmphasis(archetype),
  );
  let baseScore = targetScore.score;

  if (!calculation.isValid) baseScore = 0;

  const qualityBonus = calculation.isValid
    ? Math.round((calculation.quality - scoring.qualityPivot) * scoring.qualityWeight)
    : 0;

  let favoriteBonus = 0;
  for (const flavor of archetype.favorites) {
    if (calculation.flavors[flavor] >= scoring.favoriteLevel) favoriteBonus += scoring.favoriteBonus;
  }
  favoriteBonus = Math.min(scoring.favoriteCap, favoriteBonus);

  let dislikedPenalty = 0;
  for (const flavor of archetype.disliked) {
    const value = calculation.flavors[flavor];
    if (value >= scoring.dislikeLevel) dislikedPenalty -= scoring.dislikePenalty;
    else if (value >= scoring.dislikeMildLevel) dislikedPenalty -= scoring.dislikeMildPenalty;
  }
  dislikedPenalty = Math.max(-scoring.dislikeCap, dislikedPenalty);

  const toleranceBonus = archetype.tolerance * scoring.personality + context.difficultyTolerance;
  const ecoBonus = calculation.sustainableCount >= scoring.ecoCount ? scoring.ecoBonus : 0;
  const loyaltyBonus = Math.min(
    scoring.loyaltyCap,
    Math.floor(context.loyalty / scoring.loyaltyStep),
  );
  const staffBonus = context.staffBonus;
  const extras = calculation.isValid ? scoreExtras(recipe, calculation, context, rules) : [];

  let finalScore =
    baseScore +
    qualityBonus +
    favoriteBonus +
    dislikedPenalty +
    toleranceBonus +
    ecoBonus +
    loyaltyBonus +
    staffBonus;
  for (const extra of extras) finalScore += extra.value;

  if (!calculation.isValid) finalScore = 0;
  finalScore = clamp(Math.round(finalScore), 0, 100);
  // A truly perfect flavor match should remain reachable even for strict
  // personalities. The base score is the dominant term.
  if (scoring.perfectGuarantee && baseScore >= 99 && finalScore < scoring.perfect) {
    finalScore = scoring.perfect;
  }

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
    ...(extras.length > 0 ? { extras } : {}),
  };
  return { calculation, score: finalScore, breakdown };
}

/**
 * Full dish evaluation: flavor math, target match, customer modifiers, and
 * personality-flavored feedback. Deterministic for identical inputs.
 */
export function evaluateDish(
  recipe: RecipeItemInput[],
  context: EvaluationContext,
  rules: Ruleset,
): DishEvaluation {
  rules ??= OFFICIAL_RULES;
  const { calculation, score: finalScore, breakdown } = scoreDish(recipe, context, rules);
  const grade = gradeForScore(finalScore, rules);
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
      ? feedbackFor(calculation, context.target, context.archetype, breakdown, feedbackRng, rules)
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
  rules: Ruleset,
): string | null {
  rules ??= OFFICIAL_RULES;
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
      flavor: rules.flavors[biggest.flavor].label.toLowerCase(),
      direction: t(
        biggest.actualDelta > 0 ? "running a little high" : "running a little low",
      ),
    });
  }
  const second = scored[1];
  const extra =
    second && second.delta >= 1
      ? t(" The {flavor} is {direction} too.", {
          flavor: rules.flavors[second.flavor].label.toLowerCase(),
          direction: t(second.actualDelta > 0 ? "high" : "low"),
        })
      : "";
  return `${t("Notebook: {action} the {flavor}.", {
    action: t(biggest.actualDelta > 0 ? "ease off" : "lean into"),
    flavor: rules.flavors[biggest.flavor].label.toLowerCase(),
  })}${extra}`;
}
