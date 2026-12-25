/**
 * The flavor laboratory: test one dish on many guests, explain every number,
 * and keep experiments for comparison. Scores come from the normal engine.
 */
import { t } from "../i18n";
import type { Ruleset } from "./configuration/configTypes";
import { amount, line, listOf, lookupOf, oneOf, safeId, shape, stamp, whole } from "./configuration/readers";
import { difficultyFor } from "./config";
import { evaluateDish } from "./flavorEngine";
import { FLAVOR_ORDER } from "./flavors";
import { generateFlavorTarget } from "./orders";
import { makeSeed, mulberry32 } from "./rng";
import type {
  CustomerArchetype,
  DishEvaluation,
  EvaluationContext,
  FlavorKey,
  FlavorRange,
  FlavorTarget,
  FlavorVector,
  Grade,
  RecipeItemInput,
} from "./types";

/** Cravings are drawn as in a restaurant of this level. */
const LAB_LEVEL = 5;
export const MAX_GUESTS = 8;
export const MAX_EXPERIMENTS = 40;
export const MAX_COMPARED = 4;

export interface GuestTest {
  guest: CustomerArchetype;
  target: FlavorTarget;
  context: EvaluationContext;
  evaluation: DishEvaluation | null;
}

/** The craving a guest brings to the laboratory. The same seed gives the same craving. */
export function labTarget(guest: CustomerArchetype, seed: number, rules: Ruleset): FlavorTarget {
  return generateFlavorTarget(guest, mulberry32(makeSeed("laboratory", guest.id, seed)), LAB_LEVEL, rules);
}

/** A first visit on an ordinary day: no loyalty, event, or staff involved. */
export function labContext(guest: CustomerArchetype, target: FlavorTarget, rules: Ruleset): EvaluationContext {
  return {
    archetype: guest,
    target,
    patienceRemaining: guest.patience,
    patienceMax: guest.patience,
    loyalty: 0,
    event: null,
    notebookLevel: 0,
    difficultyTolerance: difficultyFor({ difficulty: "classic" }, rules).tolerance,
    staffBonus: 0,
  };
}

/** Taste one dish with several guests. Guests missing from the rules are skipped. */
export function testDish(
  recipe: RecipeItemInput[],
  guestIds: readonly string[],
  seed: number,
  rules: Ruleset,
): GuestTest[] {
  const usable = usableRecipe(recipe, rules);
  return guestIds.flatMap((id) => {
    const guest = rules.customerById[id];
    if (!guest) return [];
    const target = labTarget(guest, seed, rules);
    const context = labContext(guest, target, rules);
    return [{ guest, target, context, evaluation: usable.length > 0 ? evaluateDish(usable, context, rules) : null }];
  });
}

/** The part of a dish that exists under these rules. */
export function usableRecipe(recipe: readonly RecipeItemInput[], rules: Ruleset): RecipeItemInput[] {
  return recipe.filter((item) => rules.ingredientById[item.ingredientId]);
}

export interface ScorePart {
  label: string;
  value: number;
}

/** How the final score adds up, before it is limited to 0-100. */
export function scoreParts({ breakdown }: DishEvaluation): ScorePart[] {
  const parts: ScorePart[] = [
    { label: "Flavor match", value: breakdown.baseScore },
    { label: "Dish quality", value: breakdown.qualityBonus },
    { label: "Favorite flavors", value: breakdown.favoriteBonus },
    { label: "Disliked flavors", value: breakdown.dislikedPenalty },
    { label: "Guest tolerance", value: breakdown.toleranceBonus },
    { label: "Sustainable ingredients", value: breakdown.ecoBonus },
    { label: "Loyalty", value: breakdown.loyaltyBonus },
    { label: "Staff", value: breakdown.staffBonus },
    ...(breakdown.extras ?? []),
  ];
  return parts.filter((part, index) => index < 2 || part.value !== 0);
}

/** One dish as it was tested, with the numbers it reached at that time. */
export interface Experiment {
  id: string;
  name: string;
  createdAt: string;
  profileId: string;
  profileName: string;
  /** Identifies the exact rules, because a profile may change later. */
  checksum: string;
  seed: number;
  recipe: RecipeItemInput[];
  /** Names at the time of the test, for ingredients that no longer exist. */
  names: Record<string, string>;
  flavors: FlavorVector;
  quality: number;
  synergies: string[];
  conflicts: string[];
  results: ExperimentResult[];
}

export interface ExperimentResult {
  guestId: string;
  name: string;
  score: number;
  grade: Grade;
  target: FlavorTarget;
}

export function recordExperiment(
  info: Pick<Experiment, "id" | "name" | "createdAt" | "profileId" | "profileName" | "checksum" | "seed">,
  recipe: readonly RecipeItemInput[],
  tests: readonly GuestTest[],
  rules: Ruleset,
): Experiment | null {
  const usable = usableRecipe(recipe, rules);
  const first = tests.find((test) => test.evaluation)?.evaluation;
  if (usable.length === 0 || !first) return null;
  const { calculation } = first;
  return {
    ...info,
    recipe: usable.map((item) => ({ ...item })),
    names: Object.fromEntries(usable.map((item) => [item.ingredientId, rules.ingredientById[item.ingredientId].name])),
    flavors: calculation.flavors,
    quality: calculation.quality,
    synergies: calculation.synergies.map((hit) => hit.label),
    conflicts: calculation.conflicts.map((hit) => hit.label),
    results: tests.flatMap(({ guest, target, evaluation }) =>
      evaluation ? [{ guestId: guest.id, name: guest.name, score: evaluation.score, grade: evaluation.grade, target }] : [],
    ),
  };
}

const perFlavor = <T>(read: (value: unknown) => T | undefined) =>
  shape<Record<FlavorKey, T>>(Object.fromEntries(FLAVOR_ORDER.map((flavor) => [flavor, read])) as never);

const readRange = shape<FlavorRange>({ min: amount(0, 5, 0), max: amount(0, 5, 0), weight: amount(0, 10, 0) });

const readExperiment = shape<Experiment>({
  id: safeId,
  name: line(80, ""),
  createdAt: stamp,
  profileId: line(80, ""),
  profileName: line(80, ""),
  checksum: line(40, ""),
  seed: whole(0, 2_000_000_000, 1),
  recipe: listOf(
    shape<RecipeItemInput>({ ingredientId: safeId, quantity: whole(1, 100, 1), freshness: amount(0, 100, 100) }),
    12,
  ),
  names: lookupOf(line(80, ""), 12),
  flavors: perFlavor(amount(0, 60, 0)),
  quality: amount(0, 5, 0),
  synergies: listOf(line(80), 20),
  conflicts: listOf(line(80), 20),
  results: listOf(
    shape<ExperimentResult>({
      guestId: safeId,
      name: line(80, ""),
      score: amount(0, 100, 0),
      grade: oneOf(["perfect", "great", "good", "meh", "poor", "terrible"] as const, "meh"),
      target: perFlavor(readRange),
    }),
    MAX_GUESTS,
  ),
});

/** Stored experiments. Damaged entries are left out. */
export const readExperiments = (raw: unknown): Experiment[] => listOf(readExperiment, MAX_EXPERIMENTS)(raw) ?? [];

/** "2× Lemon, Honey" */
export const recipeText = ({ recipe, names }: Pick<Experiment, "recipe" | "names">): string =>
  recipe
    .map(({ ingredientId, quantity }) => {
      const name = t(names[ingredientId] ?? ingredientId);
      return quantity > 1 ? `${quantity}× ${name}` : name;
    })
    .join(", ");
