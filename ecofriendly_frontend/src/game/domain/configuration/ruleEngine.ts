/**
 * Declarative rule engine.
 *
 * Rules are plain data: conditions read from a fixed list of subjects, effects
 * write to a fixed list of targets, and every result is clamped. Nothing here
 * evaluates text as code, so imported rules can only do what the two tables
 * below allow. Evaluation is a pure function of the rules and the context.
 */
import { own } from "./safeData";
import type {
  DeclarativeRule,
  RuleCondition,
  RuleEffect,
  RuleOperator,
  RuleScale,
  RuleTrigger,
} from "../types";

export type RefKind =
  | "ingredient"
  | "category"
  | "customer"
  | "trait"
  | "event"
  | "weather"
  | "season"
  | "upgrade"
  | "employee"
  | "synergy";

export interface SubjectInfo {
  label: string;
  /** "flag" is 0 or 1. "ref" compares IDs. "tag" compares free text. */
  kind: "number" | "clock" | "flag" | "ref" | "tag" | "tier";
  ref?: RefKind;
  triggers: readonly RuleTrigger[];
  min?: number;
  max?: number;
}

export interface TargetInfo {
  label: string;
  triggers: readonly RuleTrigger[];
  add?: { min: number; max: number };
  multiply?: { min: number; max: number };
  unlock?: RefKind;
  notify?: boolean;
}

const EVERY: readonly RuleTrigger[] = ["dish", "order", "market", "guest", "dayStart", "dayEnd"];
/** Not in the morning, when these values are the same every day. */
const DURING_DAY = EVERY.filter((trigger) => trigger !== "dayStart");
const POT: readonly RuleTrigger[] = ["dish", "order"];
const GUEST: readonly RuleTrigger[] = ["order", "guest"];

export const RULE_SUBJECTS: Readonly<Record<string, SubjectInfo>> = {
  "flavor.salty": { label: "Salty", kind: "number", triggers: POT, min: 0, max: 60 },
  "flavor.sweet": { label: "Sweet", kind: "number", triggers: POT, min: 0, max: 60 },
  "flavor.sour": { label: "Sour", kind: "number", triggers: POT, min: 0, max: 60 },
  "flavor.spicy": { label: "Spicy", kind: "number", triggers: POT, min: 0, max: 60 },
  "flavor.bitter": { label: "Bitter", kind: "number", triggers: POT, min: 0, max: 60 },
  "flavor.umami": { label: "Umami", kind: "number", triggers: POT, min: 0, max: 60 },
  "dish.ingredients": { label: "Ingredients in the dish", kind: "number", triggers: POT, min: 0, max: 12 },
  "dish.units": { label: "Units in the dish", kind: "number", triggers: POT, min: 0, max: 72 },
  "dish.freshness": { label: "Average freshness", kind: "number", triggers: POT, min: 0, max: 100 },
  "dish.cost": { label: "Ingredient cost", kind: "number", triggers: POT, min: 0, max: 100_000 },
  "dish.sustainable": { label: "Sustainable ingredients", kind: "number", triggers: POT, min: 0, max: 12 },
  "dish.synergies": { label: "Pairings triggered", kind: "number", triggers: POT, min: 0, max: 50 },
  "dish.ingredient": { label: "Dish contains", kind: "ref", ref: "ingredient", triggers: POT },
  "dish.category": { label: "Dish contains category", kind: "ref", ref: "category", triggers: POT },
  "dish.tag": { label: "Dish contains tag", kind: "tag", triggers: POT },
  "order.score": { label: "Score", kind: "number", triggers: ["order"], min: 0, max: 100 },
  "order.quality": { label: "Dish quality (%)", kind: "number", triggers: ["order"], min: 0, max: 200 },
  "customer.id": { label: "Guest", kind: "ref", ref: "customer", triggers: GUEST },
  "customer.trait": { label: "Guest has trait", kind: "ref", ref: "trait", triggers: GUEST },
  "customer.category": { label: "Guest category", kind: "tag", triggers: GUEST },
  "customer.tier": { label: "Guest tier", kind: "tier", triggers: GUEST },
  "customer.special": { label: "Special guest", kind: "flag", triggers: GUEST },
  "customer.loyalty": { label: "Guest loyalty", kind: "number", triggers: GUEST, min: 0, max: 20 },
  "ingredient.id": { label: "Ingredient", kind: "ref", ref: "ingredient", triggers: ["market"] },
  "ingredient.category": { label: "Ingredient category", kind: "ref", ref: "category", triggers: ["market"] },
  "ingredient.tag": { label: "Ingredient tag", kind: "tag", triggers: ["market"] },
  "ingredient.cost": { label: "List price", kind: "number", triggers: ["market"], min: 0, max: 10_000 },
  "ingredient.rarity": { label: "Rarity (1-3)", kind: "number", triggers: ["market"], min: 1, max: 3 },
  "ingredient.sustainable": { label: "Sustainable", kind: "flag", triggers: ["market"] },
  "ingredient.local": { label: "Locally sourced", kind: "flag", triggers: ["market"] },
  "ingredient.seasonal": { label: "In season or today's special", kind: "flag", triggers: ["market"] },
  "market.units": { label: "Units bought", kind: "number", triggers: ["market"], min: 1, max: 1000 },
  "day.profit": { label: "Profit today", kind: "number", triggers: ["dayEnd"], min: -1_000_000, max: 1_000_000 },
  "day.sales": { label: "Sales today", kind: "number", triggers: ["dayEnd"], min: 0, max: 1_000_000 },
  "day.satisfaction": { label: "Satisfaction today", kind: "number", triggers: ["dayEnd"], min: 0, max: 100 },
  "time.day": { label: "Day", kind: "number", triggers: EVERY, min: 1, max: 10_000 },
  "time.minute": { label: "Time of day", kind: "clock", triggers: DURING_DAY, min: 0, max: 1440 },
  "restaurant.level": { label: "Restaurant level", kind: "number", triggers: EVERY, min: 1, max: 8 },
  "restaurant.reputation": { label: "Reputation", kind: "number", triggers: EVERY, min: 0, max: 1_000_000 },
  "restaurant.stars": { label: "Stars", kind: "number", triggers: EVERY, min: 1, max: 5 },
  "restaurant.coins": { label: "Coins", kind: "number", triggers: EVERY, min: -1_000_000, max: 100_000_000 },
  "restaurant.served": { label: "Guests served today", kind: "number", triggers: DURING_DAY, min: 0, max: 10_000 },
  "restaurant.waste": { label: "Waste today", kind: "number", triggers: EVERY, min: 0, max: 100_000 },
  "event.id": { label: "Event running", kind: "ref", ref: "event", triggers: EVERY },
  "weather.id": { label: "Weather", kind: "ref", ref: "weather", triggers: EVERY },
  "season.id": { label: "Season", kind: "ref", ref: "season", triggers: EVERY },
};

const FLAVOR_EFFECT = { triggers: ["dish"] as const, add: { min: -5, max: 5 }, multiply: { min: 0, max: 3 } };
const COST_EFFECT = { triggers: ["dayEnd"] as const, add: { min: -10_000, max: 10_000 }, multiply: { min: 0, max: 20 } };

export const RULE_TARGETS: Readonly<Record<string, TargetInfo>> = {
  "flavor.salty": { label: "Salty", ...FLAVOR_EFFECT },
  "flavor.sweet": { label: "Sweet", ...FLAVOR_EFFECT },
  "flavor.sour": { label: "Sour", ...FLAVOR_EFFECT },
  "flavor.spicy": { label: "Spicy", ...FLAVOR_EFFECT },
  "flavor.bitter": { label: "Bitter", ...FLAVOR_EFFECT },
  "flavor.umami": { label: "Umami", ...FLAVOR_EFFECT },
  "dish.quality": { label: "Dish quality", triggers: ["dish"], add: { min: -1, max: 1 }, multiply: { min: 0, max: 2 } },
  "order.score": { label: "Score", triggers: ["order"], add: { min: -50, max: 50 } },
  "order.pay": { label: "Payment", triggers: ["order"], add: { min: -1000, max: 1000 }, multiply: { min: 0, max: 10 } },
  "order.tip": { label: "Tip", triggers: ["order"], add: { min: -1000, max: 1000 }, multiply: { min: 0, max: 10 } },
  "order.reputation": { label: "Reputation from the order", triggers: ["order"], add: { min: -100, max: 100 }, multiply: { min: 0, max: 10 } },
  "order.loyalty": { label: "Guest loyalty", triggers: ["order"], add: { min: -10, max: 10 } },
  "guest.patience": { label: "Guest patience", triggers: ["guest"], add: { min: -300, max: 300 }, multiply: { min: 0.1, max: 10 } },
  "guest.gap": { label: "Time until the next guest", triggers: ["guest"], add: { min: -240, max: 240 }, multiply: { min: 0.1, max: 10 } },
  "market.price": { label: "Market price", triggers: ["market"], add: { min: -10_000, max: 10_000 }, multiply: { min: 0.05, max: 20 } },
  "cost.rent": { label: "Rent", ...COST_EFFECT },
  "cost.utilities": { label: "Utilities", ...COST_EFFECT },
  "cost.operating": { label: "Operating costs", ...COST_EFFECT },
  "cost.salaries": { label: "Salaries", ...COST_EFFECT },
  "inventory.value": { label: "Value of stored ingredients", triggers: ["dayEnd"], multiply: { min: 0, max: 2 } },
  "game.coins": { label: "Coins", triggers: ["dayStart", "dayEnd"], add: { min: -10_000, max: 10_000 } },
  "game.reputation": { label: "Reputation", triggers: ["dayStart", "dayEnd"], add: { min: -1000, max: 1000 } },
  "unlock.ingredient": { label: "Unlock ingredient", triggers: ["order", "dayStart", "dayEnd"], unlock: "ingredient" },
  "unlock.customer": { label: "Unlock guest", triggers: ["order", "dayStart", "dayEnd"], unlock: "customer" },
  notify: { label: "Show a message", triggers: ["order", "dayStart", "dayEnd"], notify: true },
};

export const RULE_TRIGGERS: Readonly<Record<RuleTrigger, string>> = {
  dish: "When a dish is mixed",
  order: "When a dish is served",
  market: "When a price is quoted",
  guest: "When a guest arrives",
  dayStart: "Every morning",
  dayEnd: "Every evening",
};

export const RULE_OPERATORS: Readonly<Record<RuleOperator, string>> = {
  ">=": "at least",
  "<=": "at most",
  ">": "more than",
  "<": "less than",
  "==": "is",
  "!=": "is not",
  every: "every (days)",
};

export const RULE_SCALES: Readonly<Record<RuleScale, string>> = {
  once: "Once",
  day: "For each completed day",
  week: "For each completed week",
  level: "For each level above the first",
  loyalty: "For each loyalty point",
};

/** Hard limits. Validation reports them and evaluation enforces them. */
export const RULE_LIMITS = {
  conditionsPerRule: 8,
  effectsPerRule: 8,
  rulesPerEvaluation: 200,
  scaleSteps: 365,
} as const;

export type RuleContextValue = number | string | readonly string[] | undefined;
/** Current values by subject name. Lists match when any member does. */
export type RuleContext = Readonly<Record<string, RuleContextValue>>;

export function operatorsFor(subject: SubjectInfo | undefined): RuleOperator[] {
  if (!subject) return ["=="];
  if (subject.kind === "number" || subject.kind === "clock") {
    return subject.label === "Day" ? [">=", "<=", ">", "<", "==", "!=", "every"] : [">=", "<=", ">", "<", "==", "!="];
  }
  return ["==", "!="];
}

/** IDs have to match exactly. Free text, such as a tag, matches in upper and lower case. */
function isPresent(actual: RuleContextValue, wanted: string, subject: string): boolean {
  const items = Array.isArray(actual) ? (actual as readonly string[]) : [actual];
  if (items.includes(wanted)) return true;
  if (own(RULE_SUBJECTS, subject)?.kind !== "tag") return false;
  const folded = wanted.toLowerCase();
  return items.some((item) => typeof item === "string" && item.toLowerCase() === folded);
}

export function conditionHolds(condition: RuleCondition, context: RuleContext): boolean {
  const actual = context[condition.subject];
  const { op, value } = condition;
  if (typeof value === "string") {
    const present = isPresent(actual, value, condition.subject);
    return op === "!=" ? !present : op === "==" && present;
  }
  // A number that is not available in this context never satisfies a condition.
  if (typeof actual !== "number" || !Number.isFinite(actual) || !Number.isFinite(value)) return false;
  switch (op) {
    case ">=":
      return actual >= value;
    case "<=":
      return actual <= value;
    case ">":
      return actual > value;
    case "<":
      return actual < value;
    case "==":
      return actual === value;
    case "!=":
      return actual !== value;
    case "every":
      return value >= 1 && Math.floor(actual) % Math.floor(value) === 0;
  }
}

/** An empty condition list always holds. */
export function conditionsHold(
  conditions: readonly RuleCondition[] | undefined,
  context: RuleContext,
  match: "all" | "any" = "all",
): boolean {
  if (!conditions || conditions.length === 0) return true;
  const list = conditions.slice(0, RULE_LIMITS.conditionsPerRule);
  return match === "any"
    ? list.some((condition) => conditionHolds(condition, context))
    : list.every((condition) => conditionHolds(condition, context));
}

function scaleCount(scale: RuleScale | undefined, context: RuleContext): number {
  const read = (subject: string) => {
    const value = context[subject];
    return typeof value === "number" ? value : 0;
  };
  let count = 1;
  if (scale === "day") count = read("time.day") - 1;
  else if (scale === "week") count = Math.floor((read("time.day") - 1) / 7);
  else if (scale === "level") count = read("restaurant.level") - 1;
  else if (scale === "loyalty") count = read("customer.loyalty");
  return Math.max(0, Math.min(RULE_LIMITS.scaleSteps, count));
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return value > 0 ? max : min;
  return Math.max(min, Math.min(max, value));
}

export interface EffectTally {
  add: Record<string, number>;
  multiply: Record<string, number>;
  unlocks: Array<{ kind: RefKind; id: string }>;
  notices: string[];
  /** IDs of the rules whose conditions held, in evaluation order. */
  fired: string[];
}

export function emptyTally(): EffectTally {
  return { add: {}, multiply: {}, unlocks: [], notices: [], fired: [] };
}

function addEffect(tally: EffectTally, effect: RuleEffect, context: RuleContext) {
  const info = own(RULE_TARGETS, effect.target);
  if (!info) return;
  if (effect.op === "notify") {
    if (info.notify && typeof effect.value === "string" && tally.notices.length < 5) {
      tally.notices.push(effect.value);
    }
    return;
  }
  if (effect.op === "unlock") {
    if (info.unlock && typeof effect.value === "string") {
      tally.unlocks.push({ kind: info.unlock, id: effect.value });
    }
    return;
  }
  if (typeof effect.value !== "number" || !Number.isFinite(effect.value)) return;
  const count = scaleCount(effect.per, context);
  if (effect.op === "add" && info.add) {
    const total = (tally.add[effect.target] ?? 0) + effect.value * count;
    tally.add[effect.target] = clampNumber(total, info.add.min, info.add.max);
  } else if (effect.op === "multiply" && info.multiply) {
    const total = (tally.multiply[effect.target] ?? 1) * Math.pow(Math.max(0, effect.value), count);
    tally.multiply[effect.target] = clampNumber(total, info.multiply.min, info.multiply.max);
  }
}

/** Combined effect of every matching rule. Their order does not matter. */
export function runRules(
  rules: readonly DeclarativeRule[],
  trigger: RuleTrigger,
  context: RuleContext,
): EffectTally {
  const tally = emptyTally();
  let evaluated = 0;
  for (const rule of rules) {
    if (rule.enabled === false || rule.trigger !== trigger) continue;
    if (++evaluated > RULE_LIMITS.rulesPerEvaluation) break;
    if (!conditionsHold(rule.conditions, context, rule.match)) continue;
    tally.fired.push(rule.id);
    for (const effect of rule.effects.slice(0, RULE_LIMITS.effectsPerRule)) {
      addEffect(tally, effect, context);
    }
  }
  return tally;
}

/** base × multiplier + addition, with both already clamped by the target. */
export function applyTally(tally: EffectTally, target: string, base: number): number {
  return base * (tally.multiply[target] ?? 1) + (tally.add[target] ?? 0);
}

/** Stable order: higher priority first, authored order otherwise. */
export function byPriority<T extends { priority?: number }>(items: readonly T[]): T[] {
  if (!items.some((item) => item.priority)) return [...items];
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (b.item.priority ?? 0) - (a.item.priority ?? 0) || a.index - b.index)
    .map(({ item }) => item);
}
