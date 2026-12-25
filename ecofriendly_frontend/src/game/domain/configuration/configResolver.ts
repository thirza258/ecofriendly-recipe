/**
 * Turns a plain ruleset snapshot into the compiled Ruleset the engine reads.
 *
 * This is the only place gameplay systems get their settings from. Engine
 * functions take `rules` as a required argument, so the compiler points at any
 * caller that forgets it. They also start with `rules ??= OFFICIAL_RULES`,
 * which keeps untyped callers, such as the original test suite, on the
 * official game.
 */
import { getLanguage, localizeReactionPool, localizeRecord, t } from "../../i18n";
import { ACHIEVEMENT_DATA } from "../content/achievementData";
import { LEVELS } from "../content/baseRules";
import { STAR_GUESTS } from "../content/storyData";
import { FLAVOR_DATA, FLAVOR_ORDER } from "../flavors";
import type { CustomerArchetype, FlavorKey } from "../types";
import { measureAchievement } from "./achievementMetrics";
import { OFFICIAL_SNAPSHOT } from "./configDefaults";
import type { ResolvedFlavor, Ruleset, RulesetSnapshot } from "./configTypes";
import { byPriority } from "./ruleEngine";
import { indexBy, own } from "./safeData";

const OFFICIAL_GOALS = new Map(ACHIEVEMENT_DATA.map((entry) => [entry.id, entry]));

const isEnabled = (entry: { enabled?: boolean }) => entry.enabled !== false;

function compile(snapshot: RulesetSnapshot): Ruleset {
  const { params, content } = snapshot;
  const { progression } = params;

  const text = (source: string): string => {
    const table = own(content.locales, getLanguage());
    return own(table, source) ?? t(source);
  };

  // Entries are copied before being wrapped: a proxy may not change what it
  // returns for a frozen record, and saved snapshots and presets are frozen.
  const wrap = <T extends object>(entry: T, fields: readonly string[]): T =>
    localizeRecord({ ...entry }, fields, text);

  const flavors = {} as Record<FlavorKey, ResolvedFlavor>;
  for (const key of FLAVOR_ORDER) {
    const official = FLAVOR_DATA[key];
    const settings = content.flavors.find((entry) => entry.key === key);
    const label = settings?.label ?? official.label;
    const renamed = label !== official.label;
    flavors[key] = wrap(
      {
        key,
        label,
        description: settings?.description ?? official.description,
        color: settings?.color ?? official.color,
        icon: settings?.icon ?? key,
        category: settings?.category ?? "",
        min: settings?.min ?? 0,
        max: settings?.max ?? 5,
        base: settings?.base ?? 0,
        enabled: settings?.enabled ?? true,
        importance: settings?.importance ?? 1,
        visible: settings?.visible ?? true,
        renamed,
        short: renamed ? label.slice(0, 3).toUpperCase() : official.short,
        dark: official.dark,
        noun: renamed ? label.toLowerCase() : official.noun,
        tip: official.tip,
      },
      ["label", "description", "noun", "tip", "category"],
    );
  }

  const categories = content.categories.map((entry) => wrap(entry, ["label", "description"]));
  const ingredients = content.ingredients.map((entry) =>
    wrap(entry, ["name", "description", "note", "origin", "texture"]),
  );
  const customers = content.customers.map((entry) => localizeCustomer(entry, text));
  // Star guests belong to the story scenes. They can be looked up, but no list offers them.
  const stars = STAR_GUESTS.map((entry) => localizeCustomer(entry, text));
  const synergies = content.synergies.map((entry) => wrap(entry, ["label", "description"]));
  const upgrades = content.upgrades.map((entry) =>
    wrap(entry, ["name", "description", "effectText"]),
  );
  const employees = content.employees.map((entry) =>
    wrap(entry, ["name", "role", "description", "ability"]),
  );
  const weather = content.weather.map((entry) => wrap(entry, ["name", "description"]));
  const seasons = content.seasons.map((entry) => wrap(entry, ["name", "description"]));
  const trees = content.trees.map((tree) =>
    wrap(
      { ...tree, nodes: tree.nodes.map((node) => wrap(node, ["name", "description"])) },
      ["name", "description"],
    ),
  );

  const critics = new Set(
    content.customers
      .filter((entry) => entry.id === "critic_vivienne" || entry.traits?.includes("critic"))
      .map((entry) => entry.id),
  );
  const achievements = progression.achievements
    ? content.achievements.filter(isEnabled).map((entry) => {
        const official = OFFICIAL_GOALS.get(entry.id);
        return wrap(
          {
            ...entry,
            adjusted: official?.target !== entry.target || official?.metric !== entry.metric,
            check: (game: Parameters<typeof measureAchievement>[1]) =>
              measureAchievement(entry.metric, game, critics) >= entry.target,
          },
          ["name", "description"],
        );
      })
    : [];

  const thresholds = [
    0,
    progression.level2,
    progression.level3,
    progression.level4,
    progression.level5,
    progression.level6,
    progression.level7,
    progression.level8,
  ];

  return {
    official: snapshot === OFFICIAL_SNAPSHOT,
    snapshot,
    text,
    params,
    flavors,
    flavorOrder: FLAVOR_ORDER.filter((key) => flavors[key].enabled),
    visibleFlavors: FLAVOR_ORDER.filter((key) => flavors[key].enabled && flavors[key].visible),
    categories,
    categoryByKey: indexBy(categories, (entry) => entry.key),
    ingredients: ingredients.filter(isEnabled),
    ingredientById: indexBy(ingredients, (entry) => entry.id),
    collections: content.collections,
    customers: customers.filter(isEnabled),
    customerById: indexBy([...stars, ...customers], (entry) => entry.id),
    guestCategories: Object.fromEntries(content.customers.map((entry) => [entry.id, entry.category ?? ""])),
    traitById: indexBy(
      content.traits.filter(isEnabled).map((entry) => wrap(entry, ["name", "description"])),
      (entry) => entry.id,
    ),
    synergies: params.synergy.enabled ? byPriority(synergies.filter(isEnabled)) : [],
    conflicts: content.conflicts.filter(isEnabled),
    events: content.events.filter(isEnabled),
    eventById: indexBy(content.events, (entry) => entry.id),
    upgrades: upgrades.filter(isEnabled),
    upgradeById: indexBy(upgrades, (entry) => entry.id),
    employees: employees.filter(isEnabled),
    employeeById: indexBy(employees, (entry) => entry.id),
    achievements,
    achievementById: indexBy(achievements, (entry) => entry.id),
    weather: weather.filter(isEnabled),
    weatherById: indexBy(weather, (entry) => entry.id),
    seasons: inCalendarOrder(seasons.filter(isEnabled)),
    seasonById: indexBy(seasons, (entry) => entry.id),
    trees: trees.filter(isEnabled),
    nodeById: indexBy(
      trees.flatMap((tree) => tree.nodes.map((node) => Object.assign(node, { treeId: tree.id }))),
      (node) => node.id,
    ),
    rules: content.rules.filter(isEnabled),
    levels: LEVELS.map((entry, index) => ({ ...entry, reputation: thresholds[index] })),
    starThresholds: [0, progression.star2, progression.star3, progression.star4, progression.star5],
  };
}

/** Seasons by their place in the year. Equal places keep the order of the list. */
export const inCalendarOrder = <T extends { order?: number }>(seasons: readonly T[]): T[] =>
  [...seasons].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export function localizeCustomer(
  customer: CustomerArchetype,
  translate: (text: string) => string = t,
): CustomerArchetype {
  const reactions = localizeReactionPool({ ...customer.reactions }, translate);
  return localizeRecord(
    { ...customer, reactions },
    ["name", "title", "description", "quote", "category"],
    translate,
  );
}

const compiled = new WeakMap<RulesetSnapshot, Ruleset>();

/** Compile a snapshot, or return the result from the last time it was seen. */
export function compileRuleset(snapshot: RulesetSnapshot): Ruleset {
  let rules = compiled.get(snapshot);
  if (!rules) {
    rules = compile(snapshot);
    compiled.set(snapshot, rules);
  }
  return rules;
}

/** Story Mode, Challenges, and the default Creative Kitchen. */
export const OFFICIAL_RULES: Ruleset = compileRuleset(OFFICIAL_SNAPSHOT);
