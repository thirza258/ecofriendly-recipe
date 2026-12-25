/**
 * Scenarios that come with the game. Like the presets they are templates:
 * playing one leaves it alone, and changing one starts a copy.
 */
import { freezeSnapshot } from "./configuration/configDefaults";
import { CLASSIC_PRESET_ID, presetById } from "./configuration/configPresets";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigurationProfile,
  type FailureType,
  type ObjectiveType,
  type RulesetContent,
  type ScenarioDefinition,
} from "./configuration/configTypes";
import { createEntry } from "./configuration/contentEntries";
import { mergeContent, onlyEntries } from "./configuration/contentMerge";
import { withOverrides, type ParamOverrides, type ThemeId } from "./configuration/paramRegistry";
import { checksum } from "./configuration/safeData";
import type { CustomerArchetype } from "./types";

type GoalSource = [type: ObjectiveType, target: number, options?: { byDay?: number; subject?: string }];

interface TemplateSource {
  id: string;
  name: string;
  description: string;
  icon: string;
  accent: string;
  theme: ThemeId;
  basedOn?: string;
  overrides?: ParamOverrides;
  /** Content added to or replacing that of the preset. */
  content?: (content: RulesetContent) => Partial<RulesetContent>;
  /** Everything else in these lists is switched off. */
  only?: Partial<Record<"ingredients" | "customers" | "events", readonly string[]>>;
  stock?: Readonly<Record<string, number>>;
  upgrades?: Readonly<Record<string, number>>;
  staff?: Readonly<Record<string, number>>;
  goals?: GoalSource[];
  winMode?: "all" | "any";
  failures?: Array<[type: FailureType, value?: number]>;
}

function guest(content: RulesetContent, id: string, name: string, fields: Partial<CustomerArchetype>): CustomerArchetype {
  return { ...createEntry("customers", name, content), id, ...fields };
}

const DESSERTS = [
  "sugar", "honey", "dark_chocolate", "butter", "mango", "passionfruit", "pineapple", "lemon", "lime",
  "coconut_milk", "cheese", "ginger", "salt", "vanilla", "cream", "strawberry", "cinnamon",
  "banana", "apple", "yogurt", "mint", "matcha", "coffee", "maple_syrup", "peanut", "lychee",
];

const TEMPLATES: readonly TemplateSource[] = [
  {
    id: "template_family",
    name: "Small Family Restaurant",
    description: "Five tables, one stove, and a street full of regulars. Win their loyalty before you grow.",
    icon: "heart",
    accent: "#f0c3a2",
    theme: "trattoria",
    overrides: {
      restaurant: { name: "The Corner Table", tables: 5, maxSeats: 7, stations: 1, maxStations: 2 },
      economy: { startingCoins: 300 },
      guests: { maxLoyalty: 8, requestChance: 0.2, loyaltyTip: 0.02 },
      upkeep: { rent: 15 },
    },
    only: {
      customers: [
        "grandma_mabel", "student_theo", "sweet_poppy", "spice_enzo", "traveler_ravi", "nurse_amara", "mail_otto", "kid_mina",
        "farmer_wendell", "librarian_ines",
      ],
    },
    goals: [["serve", 90], ["guest", 12, { subject: "grandma_mabel" }], ["satisfaction", 70]],
    failures: [["bankruptcy"], ["lostGuests", 15]],
  },
  {
    id: "template_fine_dining",
    name: "Luxury Fine Dining",
    description: "Four tables, demanding guests, and plates that cost a week's groceries. Only perfection pays.",
    icon: "star",
    accent: "#ffc857",
    theme: "modern_bistro",
    overrides: {
      restaurant: { name: "Maison Lune", tables: 4, maxSeats: 6 },
      difficulty: { expectations: 1, flavorMatching: -3, guestFrequency: 0.75, patience: 1.2 },
      economy: { startingCoins: 1200, spending: 1.8 },
      market: { price: 1.6 },
      upkeep: { rent: 90, operating: 25, finance: true },
      progression: { startingLevel: 3, startingReputation: 150 },
    },
    only: {
      customers: [
        "sweet_poppy", "spice_enzo", "traveler_ravi", "critic_vivienne", "mystery_veil", "blogger_jules", "collector_orla", "chef_auguste",
        "professor_hale", "detective_moss", "banker_sterling", "diva_bianca", "sommelier_remy", "prince_casimir",
      ],
    },
    stock: { salmon: 6, shrimp: 6, butter: 6, lemon: 8, garlic: 6, mushroom: 8, honey: 6, chili: 5, salt: 12, basil: 5, coconut_milk: 5, spinach: 6 },
    staff: { waiter: 1 },
    goals: [["perfect", 16], ["satisfaction", 72], ["earn", 9000]],
    failures: [["bankruptcy"], ["reputation", 60], ["days", 14]],
  },
  {
    id: "template_street_food",
    name: "Street Food Stall",
    description: "Evenings only. Short recipes, hot pans, and a line that never quite ends.",
    icon: "flame",
    accent: "#f28b50",
    theme: "retro_diner",
    overrides: {
      time: { openMinute: 1020, lastSeatingMinute: 1350, closeMinute: 1410 },
      arrivals: { mode: "fixed", fixedGap: 18 },
      limits: { ingredientsPerDish: 3, queue: 6, queuePatience: 40 },
      difficulty: { patience: 0.8, cookingTime: 0.55 },
      restaurant: { name: "Night Wok", tables: 6, maxSeats: 8 },
      economy: { startingCoins: 200, basePay: 9 },
      market: { bulkSmallPrice: 0.9, bulkLargePrice: 0.8 },
    },
    only: {
      ingredients: ["shrimp", "chicken", "chili", "garlic", "ginger", "soy_sauce", "lime", "lemon", "honey", "sugar", "salt", "rice", "scallion", "coconut_milk", "tomato", "sesame_oil", "spinach",
        "egg", "noodles", "peanut", "kecap_manis", "lemongrass", "sweet_corn", "tofu"],
      customers: [
        "student_theo", "sweet_poppy", "spice_enzo", "traveler_ravi", "blogger_jules", "courier_bo", "auntie_sri", "surfer_kai",
        "gamer_nari", "rocker_axel",
      ],
    },
    stock: { shrimp: 8, chili: 12, garlic: 10, soy_sauce: 10, honey: 8, sugar: 8, lemon: 10, coconut_milk: 8, tomato: 8, salt: 12, spinach: 6, ginger: 8 },
    goals: [["serve", 60, { byDay: 5 }], ["earn", 1500]],
    failures: [["lostGuests", 30], ["days", 7]],
  },
  {
    id: "template_dessert",
    name: "Dessert Shop",
    description: "Nothing but sugar, fruit, and cream. The guests know exactly how sweet is too sweet.",
    icon: "sparkle",
    accent: "#ffb3cf",
    theme: "cozy_cottage",
    overrides: {
      time: { openMinute: 660, closeMinute: 1260, lastSeatingMinute: 1200 },
      restaurant: { name: "Sugar & Thunder", tables: 6 },
      economy: { startingCoins: 350 },
      progression: { unlockEverything: true },
      quality: { textureBonus: 0.04 },
    },
    content: (content) => ({
      customers: [
        guest(content, "birthday_twins", "Pip and Dot", {
          title: "Birthday Twins",
          description: "Two spoons, one plate, and a strong opinion about chocolate.",
          sprite: "sweet",
          patience: 90,
          difficulty: "beginner",
          favorites: ["sweet"],
          disliked: ["spicy", "salty"],
          tolerance: 5,
          tipMultiplier: 1.1,
          accent: "#ff9fb8",
          quote: "Is it cake? It should be cake.",
          traits: ["generous", "impatient"],
          outfit: { color: "#ff9fb8", accessory: "crown" },
        }),
        guest(content, "night_baker", "Osric", {
          title: "Night Baker",
          description: "Bakes bread until dawn and wants something bittersweet before his shift.",
          sprite: "chef",
          patience: 100,
          difficulty: "intermediate",
          favorites: ["bitter", "sweet"],
          disliked: ["spicy"],
          tolerance: 3,
          tipMultiplier: 1.15,
          accent: "#b98a63",
          quote: "Dark chocolate. Darker. There.",
          traits: ["loyal", "specialist"],
          signature: ["dark_chocolate"],
        }),
      ],
      synergies: [
        {
          id: "spiced_chocolate",
          label: "Spiced Chocolate",
          description: "Cinnamon makes dark chocolate taste like a story.",
          ingredients: ["dark_chocolate", "cinnamon"],
          bonus: { bitter: 1, sweet: 1 },
          rarity: "uncommon",
        },
      ],
    }),
    only: { ingredients: DESSERTS, customers: ["sweet_poppy", "student_theo", "grandma_mabel", "kid_mina", "florist_yuki", "birthday_twins", "night_baker"] },
    stock: { sugar: 12, honey: 8, dark_chocolate: 6, lemon: 8, strawberry: 8, cream: 8, butter: 6, coconut_milk: 6, cinnamon: 6, salt: 6 },
    goals: [["perfect", 15], ["ingredient", 15, { subject: "strawberry" }], ["guest", 4, { subject: "birthday_twins" }]],
    failures: [["days", 10], ["bankruptcy"]],
  },
  {
    id: "template_seafood",
    name: "Seafood Restaurant",
    description: "The boats come in every morning. Cold storage is small, and fish does not wait.",
    icon: "clock",
    accent: "#7ec8d8",
    theme: "tropical",
    overrides: {
      restaurant: { name: "The Salted Net", coldCapacity: 45, pantryCapacity: 160 },
      difficulty: { freshnessLoss: 1.5 },
      economy: { startingCoins: 600 },
      progression: { unlockEverything: true },
      weather: { enabled: true },
      seasons: { enabled: true },
      upkeep: { utilities: 15 },
    },
    content: () => ({
      rules: [
        {
          id: "morning_catch",
          name: "Morning catch",
          description: "Seafood costs a quarter less until ten in the morning.",
          trigger: "market",
          match: "all",
          conditions: [
            { subject: "ingredient.category", op: "==", value: "seafood" },
            { subject: "time.minute", op: "<", value: 600 },
          ],
          effects: [{ target: "market.price", op: "multiply", value: 0.75 }],
        },
      ],
    }),
    only: {
      ingredients: [
        "fish", "shrimp", "salmon", "lobster", "nori", "kombu", "lemon", "lime", "salt", "ginger", "garlic", "chili", "honey",
        "soy_sauce", "miso", "butter", "coconut_milk", "tomato", "spinach", "scallion", "rice", "black_pepper", "aged_vinegar", "sugar",
        "crab", "squid", "tuna", "sea_urchin", "caviar", "fish_sauce", "olive_oil", "noodles", "yuzu", "grapefruit", "avocado",
      ],
    },
    stock: { fish: 10, shrimp: 10, salmon: 6, lemon: 10, salt: 12, ginger: 6, garlic: 6, chili: 8, honey: 8, coconut_milk: 6, soy_sauce: 8, spinach: 6 },
    goals: [["ingredient", 24, { subject: "fish" }], ["ingredient", 16, { subject: "salmon" }], ["stars", 4]],
    failures: [["bankruptcy"], ["waste", 60]],
  },
  {
    id: "template_vegetarian",
    name: "Vegetarian Restaurant",
    description: "No meat, no fish, and guests who ask where the spinach grew.",
    icon: "leaf",
    accent: "#8fbf7f",
    theme: "minimalist",
    overrides: {
      restaurant: { name: "Green Hour" },
      economy: { startingCoins: 450 },
      scoring: { ecoBonus: 4 },
      sustainability: { base: 90, impact: 3, local: 12 },
      progression: { trees: true },
      events: { chance: 0.6 },
    },
    content: (content) => ({
      customers: [
        guest(content, "gardener_linnea", "Linnea", {
          title: "City Gardener",
          description: "Grows beans on the roof across the street and can taste a long truck ride.",
          sprite: "traveler",
          patience: 110,
          difficulty: "intermediate",
          favorites: ["umami", "bitter"],
          disliked: ["salty"],
          tolerance: 4,
          tipMultiplier: 1.1,
          accent: "#8fbf7f",
          quote: "Whatever came out of the ground this morning.",
          traits: ["eco", "loyal"],
          outfit: { color: "#6f9f5f", accessory: "flower" },
        }),
      ],
    }),
    only: {
      ingredients: [
        "chili", "honey", "lemon", "salt", "sugar", "garlic", "soy_sauce", "tomato", "mushroom", "spinach", "ginger", "coconut_milk",
        "black_pepper", "lime", "onion", "basil", "scallion", "rice", "pineapple", "cheese", "butter", "sesame_oil", "mango", "passionfruit",
        "miso", "kombu", "dark_chocolate", "gochujang", "aged_vinegar", "brie", "truffle", "saffron", "wasabi", "tempeh", "tofu", "chickpeas", "olives",
        "egg", "carrot", "potato", "olive_oil", "pasta", "noodles", "sweet_corn", "eggplant", "avocado", "nori", "mint", "oregano",
        "lemongrass", "peanut", "apple", "strawberry", "banana", "cinnamon", "feta", "yogurt", "tamarind", "grapefruit",
      ],
    },
    stock: { mushroom: 10, spinach: 10, tomato: 10, tofu: 8, tempeh: 6, chickpeas: 8, garlic: 8, soy_sauce: 8, chili: 8, honey: 8, lemon: 10, coconut_milk: 6, salt: 12, sugar: 8 },
    goals: [["eco", 85], ["reputation", 700], ["guest", 8, { subject: "gardener_linnea" }]],
    failures: [["bankruptcy"], ["days", 14]],
  },
  {
    id: "template_extreme",
    name: "Extreme Cooking Challenge",
    description: "Three days. Hungry critics, fierce spice, and no time to think.",
    icon: "trophy",
    accent: "#e4574f",
    theme: "fantasy_tavern",
    basedOn: "official_hardcore",
    overrides: {
      restaurant: { name: "The Crucible", stations: 3, maxStations: 5 },
      difficulty: { patience: 0.65, guestFrequency: 1.5, cookingTime: 0.8, flavorMatching: -3, ingredientCost: 1 },
      economy: { startingCoins: 800 },
      progression: { unlockEverything: true },
      upkeep: { rent: 0, rentPerLevel: 0, utilities: 0 },
      conflicts: { heatLevel: 4.2, flavorLoss: 1.25 },
    },
    goals: [["serve", 55, { byDay: 3 }], ["perfect", 12, { byDay: 3 }]],
    failures: [["lostGuests", 30], ["days", 3]],
  },
  {
    id: "template_zero_waste",
    name: "Zero-Waste Restaurant",
    description: "Small shelves, short shelf life, and a compost bin that keeps score.",
    icon: "leaf",
    accent: "#a5d38b",
    theme: "japanese",
    overrides: {
      restaurant: { name: "Nothing Left", shelfCapacity: 10 },
      difficulty: { freshnessLoss: 2 },
      market: { bulkSmallPrice: 1, bulkLargePrice: 1, specialsPrice: 0.85 },
      sustainability: { base: 100, waste: 40, impact: 3, local: 10 },
      economy: { startingCoins: 500 },
    },
    content: () => ({
      rules: [
        {
          id: "fresh_plate_bonus",
          name: "Fresh plate bonus",
          description: "Very fresh dishes earn a little more.",
          trigger: "order",
          match: "all",
          conditions: [{ subject: "dish.freshness", op: ">=", value: 85 }],
          effects: [{ target: "order.pay", op: "multiply", value: 1.08 }],
        },
      ],
    }),
    stock: { fish: 4, shrimp: 4, chili: 5, honey: 5, lemon: 6, salt: 8, sugar: 6, garlic: 5, soy_sauce: 6, tomato: 5, mushroom: 5, spinach: 5, ginger: 4, coconut_milk: 4 },
    goals: [["survive", 7], ["eco", 90], ["earn", 2500]],
    failures: [["waste", 15], ["bankruptcy"]],
  },
  {
    id: "template_unlimited",
    name: "Unlimited Creative Kitchen",
    description: "Every ingredient, endless coins, and guests with all the time in the world.",
    icon: "sparkle",
    accent: "#6cc7c3",
    theme: "minimalist",
    basedOn: "official_endless",
    overrides: { restaurant: { name: "The Open Kitchen" } },
  },
  {
    id: "template_blank",
    name: "Custom Restaurant",
    description: "The rules of Story Mode and an empty list of goals. Build it your way.",
    icon: "pot",
    accent: "#ffc857",
    theme: "cozy_cottage",
  },
  {
    id: "template_impossible",
    name: "The Impossible Restaurant",
    description: "One stove, four chairs, three ingredients, and a hundred coins. They said it could not be done.",
    icon: "trophy",
    accent: "#b98bd9",
    theme: "retro_diner",
    overrides: {
      restaurant: { name: "Last Chance Diner", tables: 4, maxSeats: 6, stations: 1, maxStations: 3 },
      difficulty: { patience: 0.7 },
      economy: { startingCoins: 100 },
      upkeep: { rent: 20, finance: true },
    },
    stock: { shrimp: 6, honey: 6, chili: 6 },
    goals: [["earn", 2000], ["stars", 3], ["serve", 30], ["noClosures", 0]],
    failures: [["bankruptcy"], ["reputation", 0], ["losses", 3]],
  },
];

/** Templates change only with the game, so they share one fixed date. */
const RELEASED = "2026-12-01T00:00:00.000Z";

function build(source: TemplateSource): ScenarioDefinition {
  const base = (presetById(source.basedOn ?? CLASSIC_PRESET_ID) as ConfigurationProfile).ruleset;
  let { content } = source.content ? mergeContent(base.content, source.content(base.content)) : { content: base.content };
  for (const list of ["ingredients", "customers", "events"] as const) {
    const ids = source.only?.[list];
    if (ids) content = onlyEntries(content, list, ids);
  }
  // Pairings and events that lost an ingredient or a guest rest as well.
  const off = (entries: ReadonlyArray<{ id: string; enabled?: boolean }>) =>
    new Set(entries.filter((entry) => entry.enabled === false).map((entry) => entry.id));
  const noIngredient = off(content.ingredients);
  const noGuest = off(content.customers);
  content = {
    ...content,
    synergies: content.synergies.map((entry) =>
      entry.ingredients.some((id) => noIngredient.has(id)) ? { ...entry, enabled: false } : entry,
    ),
    events: content.events.map((entry) =>
      entry.forceArchetype && noGuest.has(entry.forceArchetype) ? { ...entry, enabled: false } : entry,
    ),
    start: {
      stock: source.stock
        ? Object.entries(source.stock).map(([ingredientId, quantity]) => ({ ingredientId, quantity }))
        : content.start.stock,
      upgrades: { ...content.start.upgrades, ...source.upgrades },
      staff: { ...content.start.staff, ...source.staff },
    },
  };
  const params = withOverrides(withOverrides(base.params, { visuals: { theme: source.theme } }), source.overrides ?? {});
  const ruleset = freezeSnapshot(structuredClone({ params, content }));
  return Object.freeze({
    id: source.id,
    name: source.name,
    description: source.description,
    author: "DinnerBits",
    version: "1.0.0",
    thumbnail: { theme: source.theme, accent: source.accent, icon: source.icon },
    parentId: null,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    createdAt: RELEASED,
    updatedAt: RELEASED,
    checksum: checksum(ruleset),
    ruleset,
    objectives: (source.goals ?? []).map(([type, target, options], index) => ({
      id: `goal_${index + 1}`,
      type,
      target,
      byDay: options?.byDay ?? 0,
      subject: options?.subject ?? "",
    })),
    winMode: source.winMode ?? "all",
    failures: (source.failures ?? []).map(([type, value = 0], index) => ({ id: `failure_${index + 1}`, type, value })),
    seedMode: "random",
    seed: 1,
    eventSeed: 0,
  } satisfies ScenarioDefinition);
}

const built = new Map<string, ScenarioDefinition>();

export const TEMPLATE_IDS: readonly string[] = TEMPLATES.map((template) => template.id);
export const BLANK_TEMPLATE_ID = "template_blank";
export const isTemplateId = (id: string) => TEMPLATE_IDS.includes(id);

export function templateById(id: string): ScenarioDefinition | null {
  const known = built.get(id);
  if (known) return known;
  const source = TEMPLATES.find((template) => template.id === id);
  if (!source) return null;
  const scenario = build(source);
  built.set(id, scenario);
  return scenario;
}

export const scenarioTemplates = (): ScenarioDefinition[] => TEMPLATE_IDS.map((id) => templateById(id) as ScenarioDefinition);
