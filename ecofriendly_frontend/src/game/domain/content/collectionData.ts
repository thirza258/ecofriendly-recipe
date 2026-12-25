/**
 * Starter collections: themed sets of ingredients a profile can add. They name
 * official ingredients by ID. The experimental one also brings ingredients that
 * Story Mode does not have, because they bend its rules. IDs are permanent, like
 * those of the official catalog.
 */
import type { FlavorVector, Ingredient, IngredientShape } from "../types";
import type { IngredientCollection } from "../configuration/configTypes";

type Colors = [string, string, string, string];

function item(
  id: string,
  name: string,
  category: string,
  shape: IngredientShape,
  colors: Colors,
  flavors: Partial<FlavorVector>,
  cost: number,
  description: string,
  extra: Partial<Ingredient> = {},
): Ingredient {
  return {
    id,
    name,
    category,
    shape,
    colors,
    flavors: { salty: 0, sweet: 0, sour: 0, spicy: 0, bitter: 0, umami: 0, ...flavors },
    cost,
    rarity: 1,
    unlockLevel: 1,
    description,
    note: "",
    sustainable: false,
    ...extra,
  };
}

const EXPERIMENTAL: Ingredient[] = [
  item("ghost_pepper", "Ghost Pepper", "spices", "chili", ["#d8342c", "#ff7a5e", "#7a1612", "#5f8a45"], { spicy: 5 }, 12, "Handle with gloves. Serve with a waiver.", { rarity: 3, unlockLevel: 5, intensity: 1.5, tags: ["vegan"] }),
  item("black_garlic", "Black Garlic", "vegetables", "root", ["#2f2733", "#5e5166", "#16111b", "#a08fae"], { sweet: 2, sour: 1, umami: 4 }, 17, "Aged for weeks until it tastes of plum and smoke.", { rarity: 3, unlockLevel: 5, tags: ["vegan"], decayRate: 0.5, cookingEffect: "deepen" }),
  item("bitter_melon", "Bitter Melon", "vegetables", "fruit", ["#7fae5a", "#b9d998", "#48722c", "#e4f0cc"], { bitter: 5 }, 6, "Loved by few, respected by all.", { unlockLevel: 3, sustainable: true, tags: ["vegan"], avoidWith: ["dark_chocolate"] }),
];

export interface StarterCollection {
  collection: IngredientCollection;
  /** Ingredients that are not in the official catalog. */
  added: Ingredient[];
}

const starter = (
  id: string,
  name: string,
  description: string,
  official: string[],
  added: Ingredient[] = [],
): StarterCollection => ({
  collection: { id, name, description, ingredients: [...official, ...added.map((entry) => entry.id)] },
  added,
});

export const STARTER_COLLECTIONS: readonly StarterCollection[] = [
  starter("japanese_cuisine", "Japanese Cuisine", "Clean, deep flavors built on seaweed, soy, and rice.",
    ["salmon", "tuna", "shrimp", "sea_urchin", "rice", "noodles", "tofu", "nori", "soy_sauce", "miso", "mirin", "kombu", "wasabi", "ginger", "scallion", "sesame_oil", "yuzu", "matcha"]),
  starter("italian_cuisine", "Italian Cuisine", "Few ingredients, each one very good.",
    ["tomato", "basil", "oregano", "garlic", "mushroom", "eggplant", "pasta", "olive_oil", "cheese", "parmesan", "prosciutto", "butter", "aged_vinegar", "truffle"]),
  starter("indonesian_cuisine", "Indonesian Cuisine", "Sweet, sour, and spicy at the same time.",
    ["coconut_milk", "chili", "garlic", "ginger", "galangal", "lemongrass", "tamarind", "kecap_manis", "tempeh", "peanut", "lime", "chicken", "rice"]),
  starter("mediterranean_ingredients", "Mediterranean Ingredients", "Sun, salt, and olive trees.",
    ["fish", "squid", "lemon", "tomato", "onion", "garlic", "basil", "oregano", "olive_oil", "olives", "feta", "chickpeas", "yogurt", "mint"]),
  starter("tropical_ingredients", "Tropical Ingredients", "Ripe fruit and coconut from warm coasts.",
    ["mango", "pineapple", "passionfruit", "papaya", "banana", "lychee", "avocado", "lime", "coconut_milk", "shrimp"]),
  starter("dessert_collection", "Dessert Collection", "Everything for a sweet ending.",
    ["sugar", "honey", "maple_syrup", "dark_chocolate", "butter", "cream", "vanilla", "cinnamon", "matcha", "coffee", "strawberry", "apple", "banana", "mango", "passionfruit"]),
  starter("experimental_ingredients", "Experimental Ingredients", "Extreme flavors for curious cooks.",
    ["saffron", "gochujang", "truffle", "wasabi", "fish_sauce", "msg"], EXPERIMENTAL),
];
