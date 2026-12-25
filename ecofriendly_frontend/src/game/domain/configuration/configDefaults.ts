/**
 * The official ruleset, assembled from the raw content tables.
 *
 * It is built from raw data rather than the localized lists the interface
 * uses; those translate on read, which would freeze whichever language was
 * active into saves and checksums.
 */
import type { FlavorSettings } from "../types";
import { ACHIEVEMENT_DATA } from "../content/achievementData";
import { CUSTOMER_DATA } from "../content/customerData";
import { EVENT_DATA, EVENT_ROLLS } from "../content/eventData";
import {
  CATEGORY_DATA,
  CATEGORY_DECAY,
  COLD_CATEGORIES,
  INGREDIENT_DATA,
  INITIAL_INGREDIENT_IDS,
  INITIAL_STOCK_QTY,
} from "../content/ingredientData";
import { SYNERGY_DATA } from "../content/synergyData";
import { EMPLOYEE_DATA, EMPLOYEE_SKILLS, UPGRADE_DATA } from "../content/upgradeData";
import { SEASON_DATA, TRAIT_DATA, TREE_DATA, WEATHER_DATA } from "../content/worldData";
import { FLAVOR_DATA, FLAVOR_ORDER } from "../flavors";
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import { defaultParams } from "./paramRegistry";

export function officialFlavorSettings(): FlavorSettings[] {
  return FLAVOR_ORDER.map((key) => {
    const flavor = FLAVOR_DATA[key];
    return {
      key,
      label: flavor.label,
      description: flavor.description,
      color: flavor.color,
      icon: key,
      category: "",
      min: 0,
      max: 5,
      base: 0,
      enabled: true,
      importance: 1,
      visible: true,
    };
  });
}

function buildContent(): RulesetContent {
  return {
    flavors: officialFlavorSettings(),
    categories: CATEGORY_DATA.map((category) => ({
      ...category,
      decay: CATEGORY_DECAY[category.key],
      storage: COLD_CATEGORIES.includes(category.key) ? "cold" : "pantry",
    })),
    ingredients: structuredClone(INGREDIENT_DATA),
    collections: [],
    customers: structuredClone(CUSTOMER_DATA),
    traits: structuredClone(TRAIT_DATA),
    synergies: structuredClone(SYNERGY_DATA),
    conflicts: [],
    events: EVENT_DATA.map((event) => ({ ...event, ...structuredClone(EVENT_ROLLS[event.id] ?? {}) })),
    upgrades: structuredClone(UPGRADE_DATA),
    employees: EMPLOYEE_DATA.map((employee) => ({
      ...employee,
      skills: { ...EMPLOYEE_SKILLS[employee.id] },
    })),
    achievements: structuredClone(ACHIEVEMENT_DATA),
    weather: structuredClone(WEATHER_DATA),
    seasons: structuredClone(SEASON_DATA),
    trees: structuredClone(TREE_DATA),
    rules: [],
    start: {
      stock: INITIAL_INGREDIENT_IDS.map((id) => ({
        ingredientId: id,
        quantity: INITIAL_STOCK_QTY[id] ?? 8,
      })),
      upgrades: {},
      staff: {},
    },
    locales: {},
  };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** What Story Mode and Challenges run on. Frozen: nothing can edit it. */
export const OFFICIAL_SNAPSHOT: RulesetSnapshot = deepFreeze({
  params: defaultParams(),
  content: buildContent(),
});

/** A fresh, editable copy of the official rules for new profiles. */
export function baseSnapshot(): RulesetSnapshot {
  return { params: defaultParams(), content: buildContent() };
}

export function freezeSnapshot(snapshot: RulesetSnapshot): RulesetSnapshot {
  return deepFreeze(snapshot);
}
