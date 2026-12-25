import type { FlavorVector, Ingredient, IngredientShape } from "../types";

type Colors = [string, string, string, string];

/**
 * The second delivery of official ingredients. They only use the fields that
 * the server knows as well, so orders cooked with them can be checked there.
 */
function item(
  id: string,
  name: string,
  category: string,
  shape: IngredientShape,
  colors: Colors,
  flavors: Partial<FlavorVector>,
  [unlockLevel, cost, rarity]: [level: number, cost: number, rarity: 1 | 2 | 3],
  description: string,
  note: string,
  sustainable = false,
): Ingredient {
  return {
    id,
    name,
    category,
    shape,
    colors,
    flavors: { salty: 0, sweet: 0, sour: 0, spicy: 0, bitter: 0, umami: 0, ...flavors },
    cost,
    rarity,
    unlockLevel,
    description,
    note,
    sustainable,
  };
}

export const MORE_INGREDIENTS: Ingredient[] = [
  // Level 1
  item("egg", "Farm Egg", "dairy", "egg", ["#f3dfc1", "#fff6e6", "#c69f72", "#f2b33d"], { umami: 2 }, [1, 3, 1],
    "Still warm from the coop, with a yolk the color of a sunrise.", "Gentle savor that never argues with its neighbors.", true),
  item("carrot", "Carrot", "vegetables", "carrot", ["#ef8a3c", "#ffb877", "#b0561c", "#6da04c"], { sweet: 2, umami: 1 }, [1, 3, 1],
    "Crunchy, honest, and pulled from the ground this morning.", "A quiet way to add sweetness without sugar.", true),
  item("potato", "Potato", "vegetables", "potato", ["#cfa263", "#ecd09b", "#8d6533", "#a97c45"], { sweet: 1, umami: 2 }, [1, 3, 1],
    "Humble, filling, and secretly good at everything.", "Soaks up strong flavors around it.", true),
  item("banana", "Banana", "fruits", "banana", ["#f2d24e", "#fff0a0", "#ac8c22", "#7a5a2a"], { sweet: 4 }, [1, 3, 1],
    "Caramelizes beautifully in a hot pan.", "Cheap sweetness for a busy evening."),
  item("olive_oil", "Olive Oil", "sauces", "bottle", ["#a8a63c", "#dcd98a", "#66641f", "#f3eebc"], { bitter: 1, umami: 1 }, [1, 5, 1],
    "Green and peppery, pressed from early olives.", "A small push toward bitter and savory at once.", true),

  // Level 2
  item("pasta", "Fresh Pasta", "grains", "noodles", ["#ecd48c", "#fbeec2", "#b0954e", "#fff6d8"], { sweet: 1, umami: 1 }, [2, 4, 1],
    "Rolled this morning and dusted with flour.", "A soft base. Parmesan knows what to do with it."),
  item("noodles", "Wheat Noodles", "grains", "noodles", ["#f2c56b", "#ffe6a8", "#b98330", "#fff3cf"], { salty: 1, umami: 1 }, [2, 4, 1],
    "Springy strands that were made for slurping.", "Kimchi turns a plain bowl into a good night."),
  item("tofu", "Silken Tofu", "vegetables", "block", ["#f1ead8", "#ffffff", "#c0b596", "#fbf7ea"], { sweet: 1, umami: 2 }, [2, 5, 1],
    "Soft as a cloud and happy to carry any sauce.", "Miso and tofu are old friends.", true),
  item("chickpeas", "Chickpeas", "grains", "beans", ["#d9b46c", "#f2dcaa", "#94743a", "#fff0cf"], { sweet: 1, umami: 2 }, [2, 3, 1],
    "Nutty, filling, and kind to the soil.", "Keeps for weeks and rarely disappoints.", true),
  item("strawberry", "Strawberry", "fruits", "strawberry", ["#e2504e", "#ff9088", "#972c30", "#6fa050"], { sweet: 3, sour: 2 }, [2, 6, 2],
    "Best on the day it was picked.", "Cream softens the tart edge.", true),
  item("apple", "Red Apple", "fruits", "apple", ["#cf4a45", "#f58a7a", "#8a2628", "#6da04c"], { sweet: 2, sour: 1 }, [2, 4, 1],
    "Crisp enough to be heard across the room.", "Friendly with smoky and salty things.", true),
  item("sweet_corn", "Sweet Corn", "vegetables", "corn", ["#f4cf4a", "#fff0a0", "#b8901f", "#6da04c"], { sweet: 3 }, [2, 4, 1],
    "Rows of tiny suns, wrapped in green paper.", "Sweet, but with its feet on the ground.", true),
  item("mint", "Mint", "herbs", "herb", ["#7fc08a", "#c3ecc8", "#3f7a4b", "#e4f7e4"], { bitter: 1, sour: 1 }, [2, 4, 1],
    "Grows everywhere, forgives everything, cools the room.", "Fresh and light. Yogurt loves it.", true),
  item("cinnamon", "Cinnamon", "spices", "stick", ["#a5633a", "#d49a6e", "#653719", "#ecc79e"], { sweet: 1, spicy: 1, bitter: 1 }, [2, 4, 1],
    "Warm bark for cold evenings.", "Touches three flavors at once, all of them softly."),
  item("yogurt", "Thick Yogurt", "dairy", "jar", ["#f4f0e6", "#ffffff", "#c9c0ad", "#dfe9f2"], { sweet: 1, sour: 2, umami: 1 }, [2, 5, 1],
    "Strained overnight until the spoon stands on its own.", "Mild sourness with a creamy landing."),

  // Level 3
  item("cream", "Heavy Cream", "dairy", "bottle", ["#f6ecd6", "#ffffff", "#c4b48e", "#fffaf0"], { sweet: 2, umami: 1 }, [3, 6, 2],
    "Softens every sharp corner.", "The easiest way to make a dish feel generous."),
  item("kecap_manis", "Kecap Manis", "sauces", "bottle", ["#4d2c22", "#855240", "#2a1510", "#c98f5e"], { salty: 2, sweet: 3, umami: 2 }, [3, 6, 2],
    "Thick, sweet soy sauce with a hint of palm sugar.", "Three flavors in one spoon. Chili wakes it up."),
  item("tempeh", "Tempeh", "vegetables", "block", ["#d8bf90", "#f3e4c2", "#93794c", "#fff3da"], { bitter: 1, umami: 3 }, [3, 5, 2],
    "Fermented soybeans pressed into a nutty cake.", "Fry it with garlic and stand back.", true),
  item("lemongrass", "Lemongrass", "herbs", "herb", ["#b9cf7a", "#e3efb6", "#7a9142", "#f6f9dc"], { sour: 2, sweet: 1 }, [3, 4, 2],
    "Citrus perfume without the fruit.", "Meant for coconut broth.", true),
  item("oregano", "Dried Oregano", "herbs", "herb", ["#7c9a5b", "#b3c98f", "#4b6433", "#d8e6b8"], { bitter: 2, umami: 1 }, [3, 3, 1],
    "A hillside in a jar.", "Gives bitterness a savory shoulder to lean on.", true),
  item("bacon", "Smoked Bacon", "meat", "bacon", ["#c4584a", "#f0c0a8", "#8a2f2a", "#f6e2cf"], { salty: 3, umami: 3 }, [3, 11, 2],
    "Announces itself from two streets away.", "Salt and savor in one strip. Eggs are waiting."),
  item("avocado", "Avocado", "fruits", "avocado", ["#a9c46c", "#dcebb0", "#4f6b2f", "#8a5a36"], { sweet: 1, umami: 2 }, [3, 8, 2],
    "Ripe for exactly eleven minutes. This one is ready.", "Buttery and calm. Lime gives it a voice.", true),
  item("eggplant", "Eggplant", "vegetables", "eggplant", ["#6b4a86", "#a686c0", "#3d2850", "#6da04c"], { bitter: 2, umami: 2 }, [3, 5, 1],
    "Glossy and dramatic, with a tender heart.", "Bitter and savory in equal parts.", true),
  item("parmesan", "Parmesan", "dairy", "cheese", ["#e8cf86", "#fbf0c4", "#a98b45", "#fff8dc"], { salty: 2, umami: 4 }, [3, 14, 2],
    "Two years in the cellar, all crystals and savor.", "A little goes a long way over pasta."),

  // Level 4
  item("prosciutto", "Prosciutto", "meat", "bacon", ["#d98279", "#f3bdb3", "#96463f", "#f8e4d4"], { salty: 3, sweet: 1, umami: 2 }, [4, 15, 2],
    "Paper-thin ham that melts at the edges.", "Elegant salt with a sweet finish."),
  item("feta", "Feta", "dairy", "block", ["#eee9dd", "#ffffff", "#b5ae9c", "#d8e6ea"], { salty: 3, sour: 2 }, [4, 8, 2],
    "Crumbly, briny, and bright.", "Salty and sour together, which few things manage."),
  item("olives", "Black Olives", "vegetables", "beans", ["#4a3a50", "#7c6884", "#2a1f30", "#8ea05a"], { salty: 2, bitter: 2 }, [4, 6, 2],
    "Cured slowly until the bitterness turns gentle.", "Best next to feta, in the shade.", true),
  item("nori", "Nori", "seafood", "sheet", ["#2f4f45", "#5a8272", "#16291f", "#8bb09c"], { salty: 2, umami: 3 }, [4, 6, 2],
    "Toasted sheets of seaweed that crackle.", "The sea in a single bite.", true),
  item("matcha", "Matcha", "herbs", "jar", ["#8fb04a", "#c8de8c", "#557025", "#eaf3c8"], { bitter: 4, sweet: 1, umami: 1 }, [4, 13, 2],
    "Stone-ground tea with a grassy bite.", "Serious bitterness. Vanilla makes it smile."),
  item("kimchi", "Kimchi", "vegetables", "jar", ["#d9573f", "#ff9a78", "#94301f", "#e8c08a"], { sour: 2, spicy: 3, umami: 2 }, [4, 9, 2],
    "Buried, forgotten, remembered, and better for it.", "Sour, spicy, and savory in one spoonful.", true),
  item("crab", "Harbor Crab", "seafood", "crab", ["#d9604a", "#ff9c80", "#93301f", "#f6e2cf"], { salty: 1, sweet: 2, umami: 3 }, [4, 22, 2],
    "Sweet meat, hard shell, bad temper.", "Butter brings out the gold."),
  item("vanilla", "Vanilla Bean", "sweeteners", "stick", ["#4f3527", "#86634d", "#2a1a12", "#efe0b8"], { sweet: 2, bitter: 1 }, [4, 16, 2],
    "One pod perfumes the whole kitchen.", "Sweetness with a shadow."),
  item("tamarind", "Tamarind", "fruits", "fruit", ["#8a4f2f", "#bd8156", "#512a16", "#e0b98c"], { sour: 4, sweet: 1 }, [4, 5, 2],
    "Sticky pods with a deep, dark sourness.", "Sour like lemon, but older and wiser.", true),
  item("galangal", "Galangal", "spices", "root", ["#dcb184", "#f4d9b8", "#99714a", "#c96f5c"], { spicy: 2, bitter: 1 }, [4, 4, 2],
    "Ginger's piney, sharper cousin.", "Light heat for careful cooks.", true),
  item("papaya", "Papaya", "fruits", "fruit", ["#f0914c", "#ffc48c", "#b05a22", "#3f4a2e"], { sweet: 3 }, [4, 5, 1],
    "Soft, honeyed, and bright as a sunset.", "Clean sweetness with nothing to hide.", true),

  // Level 5
  item("mirin", "Mirin", "sauces", "bottle", ["#d9a64e", "#f5d696", "#94692a", "#fff0cc"], { sweet: 3, umami: 1 }, [5, 7, 2],
    "Sweet rice wine for glazes.", "Brush it on duck and wait for the shine."),
  item("lychee", "Lychee", "fruits", "fruit", ["#e0726c", "#ffb3a8", "#9a3e3c", "#fff5ee"], { sweet: 3, sour: 1 }, [5, 8, 2],
    "Floral, juicy, and gone too soon.", "A perfume you can eat."),
  item("duck", "Roast Duck", "meat", "drumstick", ["#a8653a", "#dba06a", "#6b3a1c", "#f2dcc0"], { salty: 1, sweet: 1, umami: 4 }, [5, 24, 3],
    "Rich, dark meat under lacquered skin.", "Wants something sweet and shiny."),
  item("fish_sauce", "Fish Sauce", "sauces", "bottle", ["#b8702f", "#e8ac68", "#7a4214", "#ffe0b0"], { salty: 4, umami: 4 }, [5, 7, 2],
    "Smells like trouble, tastes like genius.", "Very strong. One unit changes the whole pot."),
  item("coffee", "Coffee Beans", "spices", "bean", ["#6a432c", "#a5755a", "#3a2114", "#c99e7f"], { bitter: 5 }, [5, 9, 2],
    "Dark roast. The rest of the kitchen woke up.", "The straight road to bitter."),
  item("squid", "Squid", "seafood", "squid", ["#e6b9b4", "#fff0ec", "#a8726e", "#6e4a56"], { salty: 1, sweet: 1, umami: 2 }, [5, 14, 2],
    "Ten arms, no bones, plenty of opinions.", "Mild and tender if you mind the clock.", true),
  item("peanut", "Peanuts", "grains", "peanut", ["#d9a866", "#f2d3a0", "#93683a", "#b8433c"], { sweet: 1, bitter: 1, umami: 2 }, [5, 5, 1],
    "Roasted in the shell and impossible to stop eating.", "Bananas have a crush on them.", true),

  // Level 6
  item("tuna", "Bluefin Tuna", "seafood", "steak", ["#a83248", "#e07488", "#6b1a2c", "#f7d4d0"], { salty: 1, umami: 4 }, [6, 28, 3],
    "Deep red, line-caught, and gone by noon.", "Wrap it in nori and say nothing."),
  item("msg", "Umami Crystals", "spices", "crystal", ["#f2f0ea", "#ffffff", "#b8b3a6", "#e6e2d6"], { umami: 5 }, [6, 8, 2],
    "Monosodium glutamate: pure savor by the pinch.", "Nothing but umami. Easy to overdo."),
  item("maple_syrup", "Maple Syrup", "sweeteners", "bottle", ["#b8652a", "#ec9f5c", "#6f3410", "#ffd9a0"], { sweet: 4, bitter: 1 }, [6, 14, 3],
    "Forty buckets of sap became this one bottle.", "Sweet with a woody, bitter finish.", true),
  item("grapefruit", "Grapefruit", "fruits", "citrus", ["#f08a72", "#ffc4b0", "#a84a38", "#6da04c"], { sweet: 1, sour: 3, bitter: 3 }, [6, 6, 2],
    "Pretty, pink, and not here to please you.", "Sour and bitter in the same breath.", true),

  // Level 7
  item("caviar", "Caviar", "seafood", "roe", ["#33363f", "#8a92a6", "#15161c", "#d9b45a"], { salty: 4, umami: 3 }, [7, 44, 3],
    "Small, black, shiny, and terribly expensive.", "Pairs with the humblest potato."),
  item("star_anise", "Star Anise", "spices", "star", ["#9a5632", "#cf8f62", "#5a2c14", "#e8c49a"], { sweet: 2, spicy: 2, bitter: 2 }, [7, 18, 3],
    "Eight points, one very long memory.", "Sweet, spicy, and bitter, all in balance."),

  // Level 8
  item("wagyu", "Marbled Wagyu", "meat", "steak", ["#d8606a", "#ffe2dc", "#93303c", "#fff4ee"], { sweet: 1, umami: 5 }, [8, 62, 3],
    "So tender that the knife feels rude.", "Needs very little. Yuzu keeps it awake."),
  item("yuzu", "Yuzu", "fruits", "citrus", ["#f2cf3e", "#fff2a0", "#a88a18", "#5f8f45"], { sweet: 1, sour: 4, bitter: 1 }, [8, 22, 3],
    "A winter fruit that smells like good news.", "More fragrant than lemon, and it knows."),
  item("sea_urchin", "Sea Urchin", "seafood", "urchin", ["#4b3a5e", "#e8a03c", "#2a1f38", "#ffd27d"], { salty: 2, sweet: 2, umami: 5 }, [8, 52, 3],
    "All spikes outside, all butter inside.", "Three rich flavors at once. Keep the rest simple."),
];

/** What a new restaurant has on its shelves of the ingredients above. */
export const MORE_STOCK: Record<string, number> = {
  egg: 8,
  carrot: 8,
  potato: 8,
  banana: 6,
  olive_oil: 8,
};
