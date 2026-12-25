import type {
  CategoryDefinition,
  FlavorVector,
  GameProgress,
  Ingredient,
  IngredientCategory,
  IngredientStock,
  RarityTier,
} from "./types";
import {
  CATEGORY_DATA,
  INGREDIENT_DATA,
  INITIAL_INGREDIENT_IDS,
} from "./content/ingredientData";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { ingredientLevel } from "./upgrades";
import { localizeRecord, t } from "../i18n";

export type { CategoryDefinition };
export { INITIAL_INGREDIENT_IDS };

// The official starter catalog. Configured games read `rules.ingredients`.

export const CATEGORIES: CategoryDefinition[] = CATEGORY_DATA.map((category) =>
  localizeRecord(category, ["label"]),
);

export const INGREDIENTS: Ingredient[] = INGREDIENT_DATA.map((ingredient) =>
  localizeRecord(ingredient, ["name", "description", "note"]),
);

export const INGREDIENTS_BY_ID: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((ingredient) => [ingredient.id, ingredient]),
);

export const CATEGORY_BY_KEY = Object.fromEntries(
  CATEGORIES.map((category) => [category.key, category]),
) as Record<IngredientCategory, CategoryDefinition>;

export function createInitialInventory(rules: Ruleset): Record<string, IngredientStock> {
  rules ??= OFFICIAL_RULES;
  const inventory: Record<string, IngredientStock> = {};
  for (const { ingredientId, quantity } of rules.snapshot.content.start.stock) {
    const ingredient = rules.ingredientById[ingredientId];
    if (!ingredient) continue;
    inventory[ingredientId] = { quantity, freshness: boughtFreshness(ingredient) };
  }
  return inventory;
}

/** Freshness of a newly bought unit. */
export function boughtFreshness(ingredient: Ingredient): number {
  return Math.min(ingredient.initialFreshness ?? 100, ingredient.maxFreshness ?? 100);
}

/** Whether the restaurant has reached this ingredient, by level, by a rule, or by a skill. */
export function ingredientUnlocked(
  ingredient: Ingredient,
  game: Pick<GameProgress, "level"> & Partial<Pick<GameProgress, "employees" | "ext">>,
  rules: Ruleset,
): boolean {
  rules ??= OFFICIAL_RULES;
  return (
    ingredient.unlockLevel <= game.level ||
    rules.params.progression.unlockEverything ||
    Boolean(game.ext?.unlockedByRule.includes(ingredient.id)) ||
    ingredientLevel(ingredient, game, rules) <= game.level
  );
}

/** Primary flavor is the highest-valued dimension, ties broken by FLAVOR_ORDER. */
export function primaryFlavor(ingredientId: string, rules: Ruleset): keyof FlavorVector {
  rules ??= OFFICIAL_RULES;
  const ingredient = rules.ingredientById[ingredientId];
  if (!ingredient) return "umami";
  const order: Array<keyof FlavorVector> = [
    "umami",
    "spicy",
    "sour",
    "sweet",
    "salty",
    "bitter",
  ];
  let best: keyof FlavorVector = order[0];
  let value = -1;
  for (const key of order) {
    if (ingredient.flavors[key] > value) {
      best = key;
      value = ingredient.flavors[key];
    }
  }
  return best;
}

export function freshnessLabel(freshness: number): {
  label: string;
  color: string;
  tier: "fresh" | "good" | "okay" | "tired";
} {
  if (freshness >= 90) return { label: t("Fresh"), color: "#8fbf7f", tier: "fresh" };
  if (freshness >= 70) return { label: t("Good"), color: "#ffc857", tier: "good" };
  if (freshness >= 45) return { label: t("Okay"), color: "#f28b50", tier: "okay" };
  return { label: t("Tired"), color: "#e4574f", tier: "tired" };
}

export function rarityLabel(rarity: 1 | 2 | 3 | RarityTier): string {
  if (rarity === 3 || rarity === "rare") return t("Rare");
  return t(rarity === 2 || rarity === "uncommon" ? "Uncommon" : "Common");
}
