/**
 * Official configuration presets.
 *
 * Each preset is a set of changes on top of the official rules, expanded into
 * a complete frozen snapshot the first time it is needed. Presets cannot be
 * edited: changing one in the Studio starts a new custom profile instead.
 */
import { baseSnapshot, freezeSnapshot } from "./configDefaults";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigurationProfile,
  type RulesetContent,
} from "./configTypes";
import { withOverrides, type ParamOverrides } from "./paramRegistry";
import { checksum } from "./safeData";

interface PresetSource {
  id: string;
  name: string;
  description: string;
  overrides: ParamOverrides;
  content?: (content: RulesetContent) => Partial<RulesetContent>;
}

export const CLASSIC_PRESET_ID = "official_classic";

const PRESETS: readonly PresetSource[] = [
  {
    id: CLASSIC_PRESET_ID,
    name: "DinnerBits Classic",
    description: "The balanced rules of Story Mode. A good starting point for your own profile.",
    overrides: {},
  },
  {
    id: "official_cozy",
    name: "Cozy Experience",
    description: "Slow evenings, patient guests, and changing seasons. Mistakes barely matter.",
    overrides: {
      time: { flow: "slow" },
      difficulty: {
        patience: 1.5,
        flavorMatching: 5,
        ingredientCost: 0.9,
        guestFrequency: 0.8,
        freshnessLoss: 0.5,
        expectations: -1,
        reputationPenalty: 0.3,
      },
      guests: { requestChance: 0.15 },
      economy: { startingCoins: 700 },
      weather: { enabled: true },
      seasons: { enabled: true },
    },
  },
  {
    id: "official_hardcore",
    name: "Hardcore Restaurant",
    description: "Little money, strict guests, and daily bills. One bad week can end the restaurant.",
    overrides: {
      difficulty: {
        patience: 0.65,
        flavorMatching: -5,
        ingredientCost: 1.35,
        guestFrequency: 1.25,
        cookingTime: 1.15,
        freshnessLoss: 1.6,
        expectations: 1,
        reputationPenalty: 2,
        dailyExpenses: 1.25,
        eventFrequency: 1.2,
        progressionSpeed: 0.75,
      },
      economy: { startingCoins: 260 },
      upkeep: { rent: 30, rentPerLevel: 12, utilities: 10, finance: true },
      restaurant: { shelfCapacity: 14 },
      visuals: { theme: "modern_bistro" },
    },
  },
  {
    id: "official_realistic",
    name: "Realistic Restaurant",
    description: "Rent, taxes, weather, seasons, a midday break, and a line at the door.",
    overrides: {
      time: { openMinute: 660, minutesPerSecond: 1.5 },
      arrivals: { mode: "rush" },
      service: { breakStart: 900, breakEnd: 1020, workload: 0.04, staffStart: 600, staffEnd: 1350 },
      limits: { queue: 4 },
      restaurant: { pantryCapacity: 300, coldCapacity: 160 },
      economy: { tipsPaid: true, startingCoins: 800 },
      market: { inflation: 0.01, inflationDays: 14, selling: true, sellRate: 0.3 },
      upkeep: {
        rent: 40,
        rentPerLevel: 10,
        utilities: 12,
        utilitiesPerDish: 1,
        maintenance: 4,
        operating: 8,
        tax: 0.12,
        finance: true,
      },
      guests: { requestChance: 0.1 },
      weather: { enabled: true },
      seasons: { enabled: true },
      quality: { textureBonus: 0.03 },
    },
  },
  {
    id: "official_casual",
    name: "Casual Cooking",
    description: "Turn-based and unhurried. Food never spoils, and every ingredient is ready to try.",
    overrides: {
      time: { flow: "turns", turnMinutes: 8 },
      freshness: { enabled: false },
      difficulty: {
        patience: 2,
        flavorMatching: 8,
        ingredientCost: 0.7,
        guestFrequency: 0.7,
        reputationPenalty: 0,
      },
      economy: { startingCoins: 1500 },
      progression: { unlockEverything: true },
    },
  },
  {
    id: "official_experimental",
    name: "Experimental Kitchen",
    description: "Bigger dishes, stronger pairings, and new flavor conflicts to discover.",
    overrides: {
      limits: { ingredientsPerDish: 8, unitsPerIngredient: 5 },
      flavor: { rounding: "half", dominanceBonus: 0.04 },
      quality: { crowdFree: 5, crowdPenalty: 0.02, textureBonus: 0.05 },
      synergy: { strength: 1.5, qualityBonus: 0.045 },
      conflicts: { crowdingCount: 8, intensityTotal: 24 },
      economy: { startingCoins: 1200 },
      progression: { unlockEverything: true, trees: true },
      visuals: { theme: "fantasy_tavern" },
    },
    content: (content) => ({
      synergies: [
        ...content.synergies,
        {
          id: "tropical_harmony",
          label: "Tropical Harmony",
          description: "A tropical combination that creates a rich and refreshing flavor.",
          ingredients: ["mango", "coconut_milk"],
          bonus: { sweet: 1, umami: 1 },
          rarity: "uncommon",
        },
        {
          id: "ocean_garden",
          label: "Ocean Garden",
          description: "Salmon, spinach, and lemon share a bright, green finish.",
          ingredients: ["salmon", "spinach", "lemon"],
          bonus: { sour: 1, umami: 1, bitter: -1 },
          rarity: "rare",
          hidden: true,
          priority: 5,
        },
      ],
      conflicts: [
        {
          id: "excessive_sweetness",
          name: "Excessive Sweetness",
          description: "Sugar without any bitterness turns flat and heavy.",
          trigger: "dish",
          match: "all",
          conditions: [
            { subject: "flavor.sweet", op: ">=", value: 4.5 },
            { subject: "flavor.bitter", op: "<=", value: 1 },
          ],
          effects: [
            { target: "dish.quality", op: "multiply", value: 0.95 },
            { target: "flavor.umami", op: "add", value: -1 },
          ],
        },
        {
          id: "tired_ingredients",
          name: "Tired Ingredients",
          description: "Strong spice cannot hide old ingredients.",
          trigger: "dish",
          match: "all",
          conditions: [
            { subject: "dish.freshness", op: "<", value: 45 },
            { subject: "flavor.spicy", op: ">=", value: 3 },
          ],
          effects: [{ target: "dish.quality", op: "add", value: -0.08 }],
        },
      ],
    }),
  },
  {
    id: "official_economy",
    name: "Economy Simulator",
    description: "Track every coin: changing prices, subsidies, resale, taxes, and full reports.",
    overrides: {
      arrivals: { mode: "rush" },
      economy: { startingCoins: 900, tipsPaid: true, overdraft: 300 },
      market: { inflation: 0.03, inflationDays: 7, selling: true, sellRate: 0.5 },
      upkeep: {
        rent: 45,
        rentPerLevel: 20,
        utilities: 14,
        utilitiesPerDish: 1.5,
        maintenance: 5,
        operating: 10,
        tax: 0.15,
        finance: true,
      },
      restaurant: { pantryCapacity: 400, coldCapacity: 200 },
      progression: { trees: true },
      visuals: { theme: "minimalist" },
    },
    content: () => ({
      rules: [
        {
          id: "special_premium",
          name: "Special guests pay a premium",
          description: "A visit from a special guest is worth more.",
          trigger: "order",
          match: "all",
          conditions: [{ subject: "customer.special", op: "==", value: 1 }],
          effects: [{ target: "order.pay", op: "multiply", value: 1.25 }],
        },
        {
          id: "sustainable_subsidy",
          name: "Sustainable subsidy",
          description: "Sustainable ingredients cost less.",
          trigger: "market",
          match: "all",
          conditions: [{ subject: "ingredient.sustainable", op: "==", value: 1 }],
          effects: [{ target: "market.price", op: "multiply", value: 0.92 }],
        },
        {
          id: "seasonal_discount",
          name: "Seasonal discount",
          description: "Ingredients in season are cheaper.",
          trigger: "market",
          match: "all",
          conditions: [{ subject: "ingredient.seasonal", op: "==", value: 1 }],
          effects: [{ target: "market.price", op: "multiply", value: 0.9 }],
        },
        {
          id: "aging_inventory",
          name: "Unsold stock loses value",
          description: "Stored ingredients are worth a little less every night.",
          trigger: "dayEnd",
          match: "all",
          conditions: [],
          effects: [{ target: "inventory.value", op: "multiply", value: 0.97 }],
        },
        {
          id: "weekly_review",
          name: "Weekly rent review",
          description: "Rent rises by 3% for every completed week.",
          trigger: "dayEnd",
          match: "all",
          conditions: [],
          effects: [{ target: "cost.rent", op: "multiply", value: 1.03, per: "week" }],
        },
      ],
    }),
  },
  {
    id: "official_endless",
    name: "Endless Creative",
    description: "Everything unlocked, almost free, and days that never have to end.",
    overrides: {
      time: { closing: "continuous" },
      freshness: { enabled: false },
      limits: { ingredientsPerDish: 10, unitsPerIngredient: 6 },
      difficulty: { patience: 3, reputationPenalty: 0, ingredientCost: 0.1 },
      restaurant: { shelfCapacity: 500, tables: 10 },
      economy: { startingCoins: 100_000 },
      progression: { unlockEverything: true, trees: true, pointsPerLevel: 3 },
      upkeep: { salaries: 0 },
      visuals: { theme: "tropical" },
    },
  },
];

/** Presets change only with the game, so they share one fixed date. */
const RELEASED = "2026-12-01T00:00:00.000Z";

const built = new Map<string, ConfigurationProfile>();

function build(source: PresetSource): ConfigurationProfile {
  const base = baseSnapshot();
  const ruleset = freezeSnapshot({
    params: withOverrides(base.params, source.overrides),
    content: { ...base.content, ...source.content?.(base.content) },
  });
  return Object.freeze({
    id: source.id,
    name: source.name,
    description: source.description,
    kind: "official",
    author: "DinnerBits",
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    createdAt: RELEASED,
    updatedAt: RELEASED,
    parentId: null,
    checksum: checksum(ruleset),
    ruleset,
  } satisfies ConfigurationProfile);
}

export const PRESET_IDS: readonly string[] = PRESETS.map((preset) => preset.id);

export function presetById(id: string): ConfigurationProfile | null {
  const known = built.get(id);
  if (known) return known;
  const source = PRESETS.find((preset) => preset.id === id);
  if (!source) return null;
  const profile = build(source);
  built.set(id, profile);
  return profile;
}

export function officialPresets(): ConfigurationProfile[] {
  return PRESET_IDS.map((id) => presetById(id) as ConfigurationProfile);
}

export const isPresetId = (id: string) => PRESET_IDS.includes(id);
