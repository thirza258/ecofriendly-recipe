/**
 * Dish suggestions from plain search. The same inputs always give the same
 * suggestions, and every number shown is what the engine would really award.
 */
import type {
  ConflictHit,
  EvaluationContext,
  FlavorKey,
  FlavorVector,
  Ingredient,
  RecipeItemInput,
  SynergyHit,
} from "./types";
import type { Ruleset } from "./configuration/configTypes";
import { FLAVOR_ORDER, emptyFlavorVector } from "./flavors";
import { scoreDish } from "./flavorEngine";
import { targetMidpoint } from "./orders";

export interface PantryItem {
  ingredientId: string;
  /** Units at hand. Use Infinity in the laboratory. */
  available: number;
  freshness: number;
}

export interface DishSuggestion {
  /** The complete dish with the suggestion applied. */
  recipe: RecipeItemInput[];
  added: RecipeItemInput[];
  score: number;
  /** Score compared with the dish before the suggestion. */
  gain: number;
  change: Partial<FlavorVector>;
  /** Pairings and conflicts the suggestion causes. */
  synergies: SynergyHit[];
  conflicts: ConflictHit[];
  cost: number;
}

export interface SearchLimits {
  /** Ingredients considered after a quick first look at the whole catalog. */
  shortlist: number;
  /** Partial dishes kept at each step. */
  beam: number;
  /** Most ingredients in a suggested dish. */
  depth: number;
}

export const LAB_SEARCH: SearchLimits = { shortlist: 28, beam: 5, depth: 4 };

interface Scored {
  recipe: RecipeItemInput[];
  score: number;
  /** Match without bonuses, to tell apart dishes that both reach 100. */
  match: number;
  cost: number;
  flavors: FlavorVector;
  synergies: SynergyHit[];
  conflicts: ConflictHit[];
}

function evaluate(recipe: RecipeItemInput[], context: EvaluationContext, rules: Ruleset): Scored {
  if (recipe.length === 0) {
    return { recipe, score: 0, match: 0, cost: 0, flavors: emptyFlavorVector(), synergies: [], conflicts: [] };
  }
  const { calculation, score, breakdown } = scoreDish(recipe, context, rules);
  return {
    recipe,
    score,
    match: breakdown.baseScore,
    cost: calculation.totalCost,
    flavors: calculation.flavors,
    synergies: calculation.synergies,
    conflicts: calculation.conflicts,
  };
}

const nameOf = (entry: Scored) => entry.recipe.map((item) => `${item.ingredientId}:${item.quantity}`).join("|");

/** Best first. Equal dishes are ordered by price and then by name, never by chance. */
function better(a: Scored, b: Scored): number {
  return b.score - a.score || b.match - a.match || a.cost - b.cost || (nameOf(a) < nameOf(b) ? -1 : 1);
}

/** How well one ingredient fits what is still missing from the target. */
function promise(ingredient: Ingredient, missing: FlavorVector, weights: Record<FlavorKey, number>): number {
  const strength = ingredient.intensity ?? 1;
  let value = 0;
  for (const flavor of FLAVOR_ORDER) {
    const amount = ingredient.flavors[flavor] * strength;
    const useful = Math.min(amount, Math.max(0, missing[flavor]));
    value += useful * weights[flavor] - (amount - useful) * 0.45;
  }
  return value;
}

function shortlist(
  pantry: readonly PantryItem[],
  current: Scored,
  context: EvaluationContext,
  rules: Ruleset,
  size: number,
): PantryItem[] {
  const used = new Set(current.recipe.map((item) => item.ingredientId));
  const missing = emptyFlavorVector();
  const weights = {} as Record<FlavorKey, number>;
  for (const flavor of FLAVOR_ORDER) {
    const range = context.target[flavor];
    missing[flavor] = targetMidpoint(range) - current.flavors[flavor];
    weights[flavor] = rules.flavors[flavor].enabled ? range.weight : 0;
  }
  const usable = pantry.filter((item) => item.available > 0 && !used.has(item.ingredientId) && rules.ingredientById[item.ingredientId]);
  if (usable.length <= size) return usable;
  return usable
    .map((item) => ({ item, value: promise(rules.ingredientById[item.ingredientId], missing, weights) }))
    .sort((a, b) => b.value - a.value || (a.item.ingredientId < b.item.ingredientId ? -1 : 1))
    .slice(0, size)
    .map(({ item }) => item);
}

function extensions(
  current: Scored,
  items: readonly PantryItem[],
  context: EvaluationContext,
  rules: Ruleset,
): Scored[] {
  const { ingredientsPerDish, unitsPerIngredient } = rules.params.limits;
  if (current.recipe.length >= ingredientsPerDish) return [];
  return items.flatMap(({ ingredientId, available, freshness }) => {
    const most = Math.min(unitsPerIngredient, Math.floor(available));
    return Array.from({ length: most }, (_, index) =>
      evaluate([...current.recipe, { ingredientId, quantity: index + 1, freshness }], context, rules),
    );
  });
}

function toSuggestion(entry: Scored, before: Scored): DishSuggestion {
  const change: Partial<FlavorVector> = {};
  for (const flavor of FLAVOR_ORDER) {
    const difference = entry.flavors[flavor] - before.flavors[flavor];
    if (difference !== 0) change[flavor] = difference;
  }
  const known = new Set([...before.synergies, ...before.conflicts].map((hit) => hit.id));
  return {
    recipe: entry.recipe,
    added: entry.recipe.slice(before.recipe.length),
    score: entry.score,
    gain: entry.score - before.score,
    change,
    synergies: entry.synergies.filter((hit) => !known.has(hit.id)),
    conflicts: entry.conflicts.filter((hit) => !known.has(hit.id)),
    cost: entry.cost - before.cost,
  };
}

/** The best single ingredients to add, each with its best quantity. */
export function suggestAdditions(
  recipe: RecipeItemInput[],
  context: EvaluationContext,
  pantry: readonly PantryItem[],
  rules: Ruleset,
  count = 5,
): DishSuggestion[] {
  const before = evaluate(recipe, context, rules);
  const best = new Map<string, Scored>();
  for (const entry of extensions(before, shortlist(pantry, before, context, rules, 80), context, rules)) {
    const id = entry.recipe[entry.recipe.length - 1].ingredientId;
    const known = best.get(id);
    if (!known || better(entry, known) < 0) best.set(id, entry);
  }
  return [...best.values()]
    .filter((entry) => entry.score > before.score || recipe.length === 0)
    .sort(better)
    .slice(0, count)
    .map((entry) => toSuggestion(entry, before));
}

/**
 * A complete dish built from what is available, or null when nothing fits.
 * With `required`, only dishes that contain this ingredient count.
 */
export function suggestDish(
  context: EvaluationContext,
  pantry: readonly PantryItem[],
  rules: Ruleset,
  limits: SearchLimits = LAB_SEARCH,
  required?: string,
): DishSuggestion | null {
  const start = evaluate([], context, rules);
  let frontier: Scored[] = [start];
  let best: Scored | null = null;
  if (required) {
    const item = pantry.find((entry) => entry.ingredientId === required && entry.available > 0);
    // Every amount of it stays in the race, because the best start is not always the best dish.
    frontier = item && rules.ingredientById[required] ? extensions(start, [item], context, rules).sort(better) : [];
    best = frontier[0] ?? null;
  }
  for (let depth = best ? 1 : 0; depth < limits.depth; depth++) {
    const seen = new Set<string>();
    const next = frontier
      .flatMap((entry) => extensions(entry, shortlist(pantry, entry, context, rules, limits.shortlist), context, rules))
      .sort(better)
      .filter((entry) => {
        // The same ingredients in another order make the same dish.
        const key = entry.recipe.map((item) => `${item.ingredientId}:${item.quantity}`).sort().join("|");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, limits.beam);
    if (next.length === 0) break;
    if (best && better(next[0], best) >= 0) break;
    best = next[0];
    frontier = next;
  }
  return best && best.score > 0 ? toSuggestion(best, start) : null;
}
