import type { ConflictHit, SynergyRule } from "./types";
import { localizeRecord } from "../i18n";

/**
 * Pairing rules fire once per dish when both ingredients are present.
 * They are game-balance rules, not strict culinary laws.
 */
const SYNERGY_DATA: SynergyRule[] = [
  {
    id: "sea_breeze",
    ingredients: ["fish", "lemon"],
    bonus: { umami: 1, sour: 1 },
    label: "Sea Breeze",
    description: "Lemon lifts the clean savor of fish.",
  },
  {
    id: "deep_tide",
    ingredients: ["fish", "soy_sauce"],
    bonus: { umami: 1 },
    label: "Deep Tide",
    description: "Soy sauce adds a dark, rounded depth to fish.",
  },
  {
    id: "sweet_ember",
    ingredients: ["chili", "honey"],
    bonus: { sweet: 1, spicy: -1 },
    label: "Sweet Ember",
    description: "Honey rounds off the sharpest edge of chili heat.",
  },
  {
    id: "garden_glow",
    ingredients: ["tomato", "garlic"],
    bonus: { umami: 1, sweet: 1 },
    label: "Garden Glow",
    description: "Garlic coaxes out tomato's hidden sweetness.",
  },
  {
    id: "sour_honey",
    ingredients: ["lemon", "honey"],
    bonus: { sour: 1, sweet: 1 },
    label: "Honeyed Lemon",
    description: "Acid and sweetness sharpen each other into balance.",
  },
  {
    id: "forest_soy",
    ingredients: ["mushroom", "soy_sauce"],
    bonus: { umami: 1 },
    label: "Forest & Soy",
    description: "Mushroom and soy stack into a deep, meaty savor.",
  },
  {
    id: "calm_curry",
    ingredients: ["coconut_milk", "chili"],
    bonus: { spicy: -1, sweet: 1 },
    label: "Calm Curry",
    description: "Coconut milk softens heat and adds a silky sweetness.",
  },
  {
    id: "shrimp_scampi",
    ingredients: ["shrimp", "garlic"],
    bonus: { umami: 1, salty: 1 },
    label: "Shrimp Scampi",
    description: "Garlic and shrimp make each other taste more of the sea.",
  },
  {
    id: "basil_tomato",
    ingredients: ["tomato", "basil"],
    bonus: { umami: 1, bitter: -1 },
    label: "Summer Garden",
    description: "Basil's green edge brightens tomato and softens its acid.",
  },
  {
    id: "pepper_steak",
    ingredients: ["beef", "black_pepper"],
    bonus: { umami: 1 },
    label: "Pepper Steak",
    description: "Cracked pepper wakes up the deep savor of beef.",
  },
  {
    id: "miso_sea",
    ingredients: ["miso", "kombu"],
    bonus: { umami: 2, salty: -1 },
    label: "Tidal Miso",
    description: "Kombu and miso bloom into a gentle, sea-deep broth.",
  },
  {
    id: "truffle_forest",
    ingredients: ["truffle", "mushroom"],
    bonus: { umami: 1 },
    label: "Midnight Forest",
    description: "Two earthy wonders multiply into something luxurious.",
  },
  {
    id: "chili_chocolate",
    ingredients: ["dark_chocolate", "chili"],
    bonus: { bitter: -1, sweet: 1 },
    label: "Mayan Ember",
    description: "Chili gives chocolate a warm, mysterious glow.",
  },
  {
    id: "honey_brie",
    ingredients: ["brie", "honey"],
    bonus: { sweet: 1, umami: 1 },
    label: "Golden Brie",
    description: "Honey turns creamy brie into a sweet-savory treat.",
  },
  {
    id: "mango_lime",
    ingredients: ["mango", "lime"],
    bonus: { sweet: 1, sour: -1 },
    label: "Tropic Spark",
    description: "Lime sharpens mango's perfume without overwhelming it.",
  },
  {
    id: "ginger_honey",
    ingredients: ["ginger", "honey"],
    bonus: { spicy: -1, sweet: 1 },
    label: "Warm Hearth",
    description: "Honey smooths ginger's bright, rooty heat.",
  },
  {
    id: "vinegar_honey",
    ingredients: ["aged_vinegar", "honey"],
    bonus: { sour: 1, sweet: 1 },
    label: "Sweet & Sharp",
    description: "Aged acid and honey create a glossy, balanced finish.",
  },
  {
    id: "saffron_butter",
    ingredients: ["saffron", "butter"],
    bonus: { sweet: 1, bitter: -1 },
    label: "Golden Hour",
    description: "Butter carries saffron's floral perfume and tames its edge.",
  },
  {
    id: "salmon_lemon",
    ingredients: ["salmon", "lemon"],
    bonus: { umami: 1, sour: 1 },
    label: "Riverlight",
    description: "Lemon makes rich salmon taste fresh and bright.",
  },
  {
    id: "spinach_nutmeg",
    ingredients: ["spinach", "butter"],
    bonus: { bitter: -1, umami: 1 },
    label: "Silken Greens",
    description: "Butter rounds spinach's iron edge into something silky.",
  },
];

export const SYNERGIES: SynergyRule[] = SYNERGY_DATA.map((synergy) =>
  localizeRecord(synergy, ["label", "description"]),
);

export const CONFLICT_DATA: Array<{
  id: string;
  label: string;
  description: string;
}> = [
  {
    id: "salt_overload",
    label: "Salt Overload",
    description: "Too much salt flattens sweetness and mutes everything else.",
  },
  {
    id: "heat_overload",
    label: "Heat Overload",
    description: "Excessive chili drowns out the gentler flavors.",
  },
  {
    id: "sour_overload",
    label: "Sour Overload",
    description: "Too much acid leaves an unpleasant, puckering finish.",
  },
  {
    id: "bitter_overload",
    label: "Bitter Overload",
    description: "Bitterness has run away with the dish.",
  },
  {
    id: "complexity",
    label: "Muddled Flavors",
    description: "Too many ingredients make the flavor profile noisy.",
  },
  {
    id: "intensity",
    label: "Overwhelming",
    description: "The overall flavor is so intense that nuance disappears.",
  },
];

export const CONFLICT_RULES = CONFLICT_DATA.map((conflict) =>
  localizeRecord(conflict, ["label", "description"]),
);

export const CONFLICT_BY_ID: Record<string, ConflictHit> = Object.fromEntries(
  CONFLICT_RULES.map((rule) => [rule.id, rule]),
);

export const SYNERGY_BY_PAIR: Record<string, SynergyRule> = Object.fromEntries(
  SYNERGIES.map((rule) => [[...rule.ingredients].sort().join("+"), rule]),
);

export function findSynergies(
  ingredientIds: string[],
): SynergyRule[] {
  const set = new Set(ingredientIds);
  return SYNERGIES.filter(
    (rule) => set.has(rule.ingredients[0]) && set.has(rule.ingredients[1]),
  );
}