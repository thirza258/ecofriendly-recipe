import type {
  FlavorVector,
  Ingredient,
  IngredientCategory,
  IngredientStock,
} from "./types";
import { emptyFlavorVector } from "./flavors";
import { localizeRecord, t } from "../i18n";

function fv(partial: Partial<FlavorVector>): FlavorVector {
  return { ...emptyFlavorVector(), ...partial };
}

export interface CategoryDefinition {
  key: IngredientCategory;
  label: string;
  icon: string;
  color: string;
}

const CATEGORY_DATA: CategoryDefinition[] = [
  { key: "seafood", label: "Seafood", icon: "fish", color: "#7ec8d8" },
  { key: "meat", label: "Meat", icon: "steak", color: "#d97b6c" },
  { key: "vegetables", label: "Veggies", icon: "tomato", color: "#8fbf7f" },
  { key: "fruits", label: "Fruits", icon: "citrus", color: "#ffd76e" },
  { key: "herbs", label: "Herbs", icon: "leaf", color: "#9ccc80" },
  { key: "spices", label: "Spices", icon: "chili", color: "#f28b50" },
  { key: "sauces", label: "Sauces", icon: "bottle", color: "#b98a63" },
  { key: "dairy", label: "Dairy", icon: "cheese", color: "#f4e2ac" },
  { key: "sweeteners", label: "Sweet", icon: "jar", color: "#ffb3cf" },
  { key: "grains", label: "Grains", icon: "grain", color: "#d9c29a" },
];

export const CATEGORIES: CategoryDefinition[] = CATEGORY_DATA.map((category) =>
  localizeRecord(category, ["label"]),
);

const INGREDIENT_DATA: Ingredient[] = [
  {
    id: "fish",
    name: "Ocean Fish",
    category: "seafood",
    shape: "fish",
    colors: ["#7fa9b8", "#c4e1e8", "#3b6274", "#f4f0d8"],
    flavors: fv({ salty: 1, umami: 3 }),
    cost: 9,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A silver-backed fish from the morning market. Mild, clean, and full of deep ocean savor.",
    note: "The backbone of seafood dishes. Lemon brightens it; soy deepens it.",
    sustainable: true,
  },
  {
    id: "shrimp",
    name: "Pink Shrimp",
    category: "seafood",
    shape: "shrimp",
    colors: ["#ec8a6c", "#ffc9ae", "#a9503a", "#fff0d0"],
    flavors: fv({ salty: 1, sweet: 2, umami: 2 }),
    cost: 11,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Sweet, snappy shrimp with a gentle sea-salt finish. They curl up into little pink commas when cooked.",
    note: "Naturally sweet for a seafood. Garlic and chili love shrimp.",
    sustainable: false,
  },
  {
    id: "chili",
    name: "Red Chili",
    category: "spices",
    shape: "chili",
    colors: ["#e4574f", "#ff8b7c", "#912b28", "#5f8a45"],
    flavors: fv({ spicy: 4 }),
    cost: 3,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A small red firecracker. A single chili can change the whole weather of a dish.",
    note: "Heat stacks fast. Honey or coconut milk can soften the burn.",
    sustainable: true,
  },
  {
    id: "honey",
    name: "Wild Honey",
    category: "sweeteners",
    shape: "jar",
    colors: ["#e9a63b", "#ffd27d", "#8c5a16", "#f8edcf"],
    flavors: fv({ sweet: 4 }),
    cost: 6,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Golden honey from a local hive. Rounded, floral sweetness with a warm finish.",
    note: "More complex than sugar. A natural partner for lemon and chili.",
    sustainable: true,
  },
  {
    id: "lemon",
    name: "Sun Lemon",
    category: "fruits",
    shape: "citrus",
    colors: ["#f6d743", "#fff08a", "#a38b1d", "#eef5d4"],
    flavors: fv({ sour: 4 }),
    cost: 3,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A bright, thin-skinned lemon. Its acid cuts through rich dishes like a ray of light.",
    note: "Adds a clean finish. Fish and honey both shine beside it.",
    sustainable: true,
  },
  {
    id: "salt",
    name: "Sea Salt",
    category: "spices",
    shape: "crystal",
    colors: ["#e7f1f5", "#ffffff", "#93aab5", "#c0d5dd"],
    flavors: fv({ salty: 5 }),
    cost: 2,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Coarse sea salt. The oldest seasoning in the kitchen and still the most important.",
    note: "Use with care. Too much salt flattens sweetness and hides subtle flavors.",
    sustainable: true,
  },
  {
    id: "sugar",
    name: "Cane Sugar",
    category: "sweeteners",
    shape: "crystal",
    colors: ["#f8edcf", "#fffdf2", "#c8b28a", "#f0dcc4"],
    flavors: fv({ sweet: 5 }),
    cost: 2,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Fine cane sugar. Pure, straightforward sweetness that balances acid and heat.",
    note: "Sugar is louder than honey. A little goes a long way.",
    sustainable: false,
  },
  {
    id: "garlic",
    name: "Garlic",
    category: "vegetables",
    shape: "root",
    colors: ["#efe8d2", "#fffaf0", "#b9a888", "#d9ccb2"],
    flavors: fv({ spicy: 1, umami: 3 }),
    cost: 3,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A fragrant bulb with a pungent bite. Cooked gently, it turns sweet and deeply savory.",
    note: "The savory backbone of the kitchen. Tomato and shrimp love garlic.",
    sustainable: true,
  },
  {
    id: "soy_sauce",
    name: "Soy Sauce",
    category: "sauces",
    shape: "bottle",
    colors: ["#5b3a29", "#8a5a3d", "#2a1710", "#d7b98e"],
    flavors: fv({ salty: 3, umami: 3 }),
    cost: 5,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A dark, aged sauce. It brings salt and mouth-filling savoriness in a single pour.",
    note: "A double threat: salty and umami. Pair with fish or mushrooms.",
    sustainable: false,
  },
  {
    id: "tomato",
    name: "Vine Tomato",
    category: "vegetables",
    shape: "tomato",
    colors: ["#d84b42", "#f47a68", "#8f2723", "#6f9a4b"],
    flavors: fv({ sweet: 2, sour: 3, umami: 1 }),
    cost: 4,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A ripe tomato still warm from the vine. Sweet, acidic, and quietly savory.",
    note: "Naturally balances sweet and sour. Garlic makes it sing.",
    sustainable: true,
  },
  {
    id: "mushroom",
    name: "Forest Mushroom",
    category: "vegetables",
    shape: "mushroom",
    colors: ["#a97b5b", "#d4ad8a", "#5c3a28", "#f2e4cc"],
    flavors: fv({ bitter: 1, umami: 4 }),
    cost: 6,
    rarity: 1,
    unlockLevel: 1,
    description:
      "An earthy brown mushroom with a meaty cap. It makes vegetarian food taste profound.",
    note: "Umami giant. Soy sauce or truffle doubles the depth.",
    sustainable: true,
  },
  {
    id: "spinach",
    name: "Spinach",
    category: "vegetables",
    shape: "leaf",
    colors: ["#4f8a46", "#7cb968", "#2f5829", "#a7cf8f"],
    flavors: fv({ bitter: 3, umami: 1 }),
    cost: 4,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Dark green leaves with an iron edge. Earthy and just a little bitter.",
    note: "A touch of sweetness or dairy rounds out its bitterness.",
    sustainable: true,
  },
  {
    id: "ginger",
    name: "Fresh Ginger",
    category: "spices",
    shape: "root",
    colors: ["#d5a96b", "#f0d3a0", "#8c6236", "#b6d9a8"],
    flavors: fv({ spicy: 3, umami: 1 }),
    cost: 4,
    rarity: 1,
    unlockLevel: 1,
    description:
      "A knobby root with a sharp, citrusy heat. It warms a dish from the inside out.",
    note: "A different heat from chili — brighter and more aromatic.",
    sustainable: true,
  },
  {
    id: "coconut_milk",
    name: "Coconut Milk",
    category: "dairy",
    shape: "bottle",
    colors: ["#f6f1e3", "#fffdf7", "#b8ac94", "#6cc7c3"],
    flavors: fv({ sweet: 2, umami: 1 }),
    cost: 6,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Thick, silky coconut milk. Sweet and soothing, with a soft tropical richness.",
    note: "Softens chili heat and adds body to soups and curries.",
    sustainable: true,
  },
  {
    id: "black_pepper",
    name: "Black Pepper",
    category: "spices",
    shape: "crystal",
    colors: ["#5c5049", "#8b7d72", "#2a2420", "#c8bba9"],
    flavors: fv({ spicy: 3, bitter: 1 }),
    cost: 5,
    rarity: 1,
    unlockLevel: 1,
    description:
      "Freshly cracked black pepper. A dry, woody heat that blooms at the back of the throat.",
    note: "A finishing spice. Beef and mushrooms respond beautifully.",
    sustainable: true,
  },

  // ----- Mid-game -----
  {
    id: "salmon",
    name: "River Salmon",
    category: "seafood",
    shape: "fish",
    colors: ["#ef8f75", "#ffc0a8", "#a54a38", "#f8edcf"],
    flavors: fv({ salty: 1, sweet: 1, umami: 3 }),
    cost: 16,
    rarity: 2,
    unlockLevel: 2,
    description:
      "Rich, coral-pink salmon with a buttery texture. Luxurious but never heavy.",
    note: "A treat for returning customers. Lemon and dill-adjacent herbs lift it.",
    sustainable: true,
  },
  {
    id: "beef",
    name: "Marbled Beef",
    category: "meat",
    shape: "steak",
    colors: ["#b3594d", "#e4897b", "#6b2a23", "#f0ded0"],
    flavors: fv({ salty: 1, umami: 4 }),
    cost: 18,
    rarity: 2,
    unlockLevel: 2,
    description:
      "A marbled cut with intense flavor. Sear it hard and let the savoriness do the talking.",
    note: "Deep umami. Black pepper and garlic are classic companions.",
    sustainable: false,
  },
  {
    id: "chicken",
    name: "Farm Chicken",
    category: "meat",
    shape: "drumstick",
    colors: ["#e8bc8d", "#f7d8b2", "#a17145", "#f8edcf"],
    flavors: fv({ salty: 1, umami: 3 }),
    cost: 12,
    rarity: 2,
    unlockLevel: 2,
    description:
      "Tender farm chicken. A blank canvas for whichever direction the craving pulls.",
    note: "Mild and versatile. Honey, lemon, or chili all work.",
    sustainable: true,
  },
  {
    id: "basil",
    name: "Sweet Basil",
    category: "herbs",
    shape: "leaf",
    colors: ["#4f9a4e", "#87c879", "#2d632d", "#c7e5b4"],
    flavors: fv({ sour: 1, bitter: 2, umami: 2 }),
    cost: 5,
    rarity: 2,
    unlockLevel: 2,
    description:
      "Fragrant green basil with a peppery, herbal edge. Summer in leaf form.",
    note: "Brightens tomato and fish. Too much can tip a dish bitter.",
    sustainable: true,
  },
  {
    id: "cheese",
    name: "Aged Cheese",
    category: "dairy",
    shape: "cheese",
    colors: ["#f2c14e", "#ffe08a", "#ad7d1d", "#f8edcf"],
    flavors: fv({ salty: 3, sour: 1, umami: 3 }),
    cost: 10,
    rarity: 2,
    unlockLevel: 3,
    description:
      "A firm, nutty cheese with a crystalline crunch. Salty, savory, and faintly sharp.",
    note: "Adds richness. A little acid balances its salt.",
    sustainable: false,
  },
  {
    id: "sesame_oil",
    name: "Sesame Oil",
    category: "sauces",
    shape: "bottle",
    colors: ["#b97a36", "#e0a75e", "#6b3e15", "#f0dcc4"],
    flavors: fv({ bitter: 1, umami: 3 }),
    cost: 8,
    rarity: 2,
    unlockLevel: 3,
    description:
      "Toasted sesame oil, dark and fragrant. A few drops add warmth and nutty depth.",
    note: "A finishing oil. Use it sparingly to avoid bitterness.",
    sustainable: true,
  },
  {
    id: "scallion",
    name: "Scallion",
    category: "herbs",
    shape: "leaf",
    colors: ["#69b65a", "#a4dd8f", "#3a7b31", "#f4f6dc"],
    flavors: fv({ spicy: 1, bitter: 2, umami: 1 }),
    cost: 4,
    rarity: 2,
    unlockLevel: 2,
    description:
      "Green onions with a clean, grassy bite. The finishing flourish on a hundred dishes.",
    note: "A gentle aromatic. Adds freshness without overpowering.",
    sustainable: true,
  },
  {
    id: "pineapple",
    name: "Golden Pineapple",
    category: "fruits",
    shape: "fruit",
    colors: ["#e8b12c", "#ffd95c", "#9b6b12", "#65a84b"],
    flavors: fv({ sweet: 3, sour: 3 }),
    cost: 7,
    rarity: 2,
    unlockLevel: 3,
    description:
      "Sunny, juicy pineapple. Sweet and tart at the same time, with a tropical perfume.",
    note: "Brings sweet-sour balance all by itself. Grilling deepens the sweetness.",
    sustainable: true,
  },
  {
    id: "lime",
    name: "Green Lime",
    category: "fruits",
    shape: "citrus",
    colors: ["#8fbf4a", "#c5e17d", "#567a22", "#eef5d4"],
    flavors: fv({ sour: 4, bitter: 1 }),
    cost: 5,
    rarity: 2,
    unlockLevel: 2,
    description:
      "A sharp green lime with a bitter peel note. More aggressive than lemon.",
    note: "A little goes far. Cuts through spicy and rich dishes.",
    sustainable: true,
  },
  {
    id: "rice",
    name: "Jasmine Rice",
    category: "grains",
    shape: "grain",
    colors: ["#f4f0e4", "#fffdf4", "#bdb49d", "#d9c9a8"],
    flavors: fv({ sweet: 1, umami: 1 }),
    cost: 3,
    rarity: 2,
    unlockLevel: 2,
    description:
      "Fragrant jasmine rice. Soft, floral, and the quiet foundation of a satisfying meal.",
    note: "Mild and forgiving. It can carry strong sauces without competing.",
    sustainable: true,
  },
  {
    id: "butter",
    name: "Cultured Butter",
    category: "dairy",
    shape: "butter",
    colors: ["#f7d56d", "#fff0a8", "#b89826", "#fff8e2"],
    flavors: fv({ salty: 1, sweet: 1, umami: 2 }),
    cost: 6,
    rarity: 2,
    unlockLevel: 3,
    description:
      "Golden cultured butter with a faint tang. Richness that makes everything taste finished.",
    note: "Fat softens bitterness and carries aromatics.",
    sustainable: true,
  },
  {
    id: "onion",
    name: "Sweet Onion",
    category: "vegetables",
    shape: "root",
    colors: ["#d9c3a4", "#f4e7d1", "#9a7852", "#b07acc"],
    flavors: fv({ sweet: 2, spicy: 1, umami: 2 }),
    cost: 4,
    rarity: 2,
    unlockLevel: 2,
    description:
      "A pale, sweet onion. Slowly caramelized, it becomes jammy and deeply savory.",
    note: "Aromatic base note. Pairs with almost everything savory.",
    sustainable: true,
  },

  // ----- Late game -----
  {
    id: "truffle",
    name: "Black Truffle",
    category: "vegetables",
    shape: "truffle",
    colors: ["#3c2b2b", "#67504d", "#1c1111", "#c09b6a"],
    flavors: fv({ bitter: 2, umami: 5 }),
    cost: 40,
    rarity: 3,
    unlockLevel: 7,
    description:
      "A rare, aromatic truffle. Earthy and intoxicating, it turns a dish into an occasion.",
    note: "Powerful umami. A little is plenty; don't drown it.",
    sustainable: false,
  },
  {
    id: "saffron",
    name: "Saffron Threads",
    category: "spices",
    shape: "flower",
    colors: ["#d88a3b", "#f6bf72", "#8f4f1c", "#a878c0"],
    flavors: fv({ sweet: 1, bitter: 1, umami: 2 }),
    cost: 38,
    rarity: 3,
    unlockLevel: 7,
    description:
      "Hand-picked saffron threads. Floral, honeyed, and faintly bitter, with a golden halo.",
    note: "A luxurious aromatic. Delicate flavors need room to breathe.",
    sustainable: false,
  },
  {
    id: "lobster",
    name: "Rock Lobster",
    category: "seafood",
    shape: "shrimp",
    colors: ["#d94f45", "#ff8a75", "#8c2a25", "#ffd9c2"],
    flavors: fv({ salty: 1, sweet: 2, umami: 4 }),
    cost: 32,
    rarity: 3,
    unlockLevel: 6,
    description:
      "A sweet, rich lobster from the cold rocks. The kind of ingredient that needs no excuse.",
    note: "Deep sweet-savory. Butter and lemon are its oldest friends.",
    sustainable: false,
  },
  {
    id: "miso",
    name: "White Miso",
    category: "sauces",
    shape: "jar",
    colors: ["#d9b878", "#f0d9a8", "#8f6e35", "#f8edcf"],
    flavors: fv({ salty: 2, umami: 4 }),
    cost: 14,
    rarity: 3,
    unlockLevel: 5,
    description:
      "Fermented soybean paste, mellow and sweet-savory. The flavor of a warm bowl on a cold night.",
    note: "Salty and umami together. Kombu makes it even deeper.",
    sustainable: true,
  },
  {
    id: "gochujang",
    name: "Gochujang",
    category: "sauces",
    shape: "jar",
    colors: ["#b53525", "#e66a4e", "#6b1d15", "#f0c27b"],
    flavors: fv({ sweet: 2, spicy: 4, umami: 2 }),
    cost: 12,
    rarity: 3,
    unlockLevel: 5,
    description:
      "A thick, fermented chili paste. Sweet, funky heat that stains everything a beautiful red.",
    note: "Heat with sweetness and depth. A little transforms a dish.",
    sustainable: false,
  },
  {
    id: "dark_chocolate",
    name: "Dark Chocolate",
    category: "sweeteners",
    shape: "chocolate",
    colors: ["#4a2c21", "#7b4a35", "#24120d", "#d9b07a"],
    flavors: fv({ sweet: 2, bitter: 4 }),
    cost: 18,
    rarity: 3,
    unlockLevel: 5,
    description:
      "Bittersweet dark chocolate. Intense, earthy, and surprisingly at home in savory dishes.",
    note: "A grown-up bitterness. Chili and fruit are natural partners.",
    sustainable: true,
  },
  {
    id: "passionfruit",
    name: "Passionfruit",
    category: "fruits",
    shape: "fruit",
    colors: ["#7f4c8f", "#c184c9", "#4e2a58", "#f6c85f"],
    flavors: fv({ sweet: 3, sour: 4 }),
    cost: 10,
    rarity: 3,
    unlockLevel: 5,
    description:
      "A wrinkled purple fruit hiding a golden, intensely aromatic pulp. Sweet, sour, and wild.",
    note: "A bold tropical acidity. Honey softens its sharp edges.",
    sustainable: true,
  },
  {
    id: "brie",
    name: "Creamy Brie",
    category: "dairy",
    shape: "cheese",
    colors: ["#f4e6bf", "#fff8e0", "#c9b380", "#e8d6a4"],
    flavors: fv({ salty: 2, sweet: 1, umami: 3 }),
    cost: 16,
    rarity: 3,
    unlockLevel: 6,
    description:
      "A soft, bloomy cheese with a rich, mushroomy savor. Decadent with fruit or honey.",
    note: "Creamy umami. Sweet and sour notes keep it from feeling heavy.",
    sustainable: false,
  },
  {
    id: "wasabi",
    name: "Fresh Wasabi",
    category: "spices",
    shape: "root",
    colors: ["#8cad4a", "#c3db7f", "#4f6d1e", "#eef5d4"],
    flavors: fv({ spicy: 5, bitter: 1 }),
    cost: 14,
    rarity: 3,
    unlockLevel: 6,
    description:
      "Grated wasabi root. Its heat strikes fast and fades clean, leaving a green, herbal cool.",
    note: "A sharp, fleeting heat. Soy sauce tames its intensity.",
    sustainable: true,
  },
  {
    id: "aged_vinegar",
    name: "Aged Vinegar",
    category: "sauces",
    shape: "bottle",
    colors: ["#5a2d21", "#8f503d", "#2b100b", "#d7b98e"],
    flavors: fv({ sour: 4, umami: 1 }),
    cost: 9,
    rarity: 3,
    unlockLevel: 6,
    description:
      "A dark, syrupy vinegar aged in oak. Sharp acidity mellowed by time and depth.",
    note: "A finishing acid. Drops of it can balance a rich sauce.",
    sustainable: false,
  },
  {
    id: "kombu",
    name: "Kombu",
    category: "vegetables",
    shape: "leaf",
    colors: ["#385a45", "#5e8469", "#1f3527", "#a8c3a0"],
    flavors: fv({ salty: 2, umami: 4 }),
    cost: 12,
    rarity: 3,
    unlockLevel: 5,
    description:
      "A thick dried kelp with a glossy, mineral sheen. It quietly builds a sea-deep stock.",
    note: "Slow, steady umami. Let it simmer rather than rush it.",
    sustainable: true,
  },
  {
    id: "mango",
    name: "Ripe Mango",
    category: "fruits",
    shape: "fruit",
    colors: ["#e7a33b", "#ffcf6e", "#9c611c", "#6ba14a"],
    flavors: fv({ sweet: 4, sour: 1 }),
    cost: 8,
    rarity: 3,
    unlockLevel: 5,
    description:
      "A fragrant, sunset-colored mango. Honey-sweet with a faint resinous edge.",
    note: "Sweet and aromatic. Lime keeps it from cloying.",
    sustainable: true,
  },
];

export const INGREDIENTS: Ingredient[] = INGREDIENT_DATA.map((ingredient) =>
  localizeRecord(ingredient, ["name", "description", "note"]),
);

export const INGREDIENTS_BY_ID: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((ingredient) => [ingredient.id, ingredient]),
);

export const CATEGORY_BY_KEY = Object.fromEntries(
  CATEGORIES.map((category) => [category.key, category]),
) as Record<IngredientCategory, CategoryDefinition>;

export const INITIAL_INGREDIENT_IDS = [
  "fish",
  "shrimp",
  "chili",
  "honey",
  "lemon",
  "salt",
  "sugar",
  "garlic",
  "soy_sauce",
  "tomato",
  "mushroom",
  "spinach",
  "ginger",
  "coconut_milk",
  "black_pepper",
] as const;

export const INITIAL_STOCK_QTY: Record<string, number> = {
  fish: 8,
  shrimp: 7,
  chili: 10,
  honey: 8,
  lemon: 10,
  salt: 16,
  sugar: 14,
  garlic: 10,
  soy_sauce: 11,
  tomato: 10,
  mushroom: 8,
  spinach: 8,
  ginger: 8,
  coconut_milk: 7,
  black_pepper: 10,
};

export function createInitialInventory(): Record<string, IngredientStock> {
  const inventory: Record<string, IngredientStock> = {};
  for (const id of INITIAL_INGREDIENT_IDS) {
    inventory[id] = {
      quantity: INITIAL_STOCK_QTY[id] ?? 8,
      freshness: 100,
    };
  }
  return inventory;
}

export function ingredientHasFlavor(id: string, flavor: keyof FlavorVector): boolean {
  return (INGREDIENTS_BY_ID[id]?.flavors[flavor] ?? 0) > 0;
}

/** Primary flavor is the highest-valued dimension, ties broken by FLAVOR_ORDER. */
export function primaryFlavor(ingredientId: string): keyof FlavorVector {
  const ingredient = INGREDIENTS_BY_ID[ingredientId];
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

export function ingredientsUnlockedAtLevel(level: number): Ingredient[] {
  return INGREDIENTS.filter((ingredient) => ingredient.unlockLevel <= level);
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

export function rarityLabel(rarity: 1 | 2 | 3): string {
  return t(rarity === 3 ? "Rare" : rarity === 2 ? "Uncommon" : "Common");
}