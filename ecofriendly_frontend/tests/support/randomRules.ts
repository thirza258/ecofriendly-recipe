/**
 * Random but valid rules, always the same for the same number. They reach
 * combinations of settings and content that nobody would think of writing down.
 */
import { baseSnapshot } from "../../src/game/domain/configuration/configDefaults";
import type { RulesetSnapshot } from "../../src/game/domain/configuration/configTypes";
import { contentPath, validateSnapshot } from "../../src/game/domain/configuration/configValidation";
import { CONTENT_TYPES, SKILL_FIELDS, type ContentListKey, type FieldDefinition } from "../../src/game/domain/configuration/contentSchema";
import {
  PARAM_BY_PATH,
  PARAM_ENTRIES,
  getParam,
  withParam,
  type ParamDefinition,
  type ParamValue,
} from "../../src/game/domain/configuration/paramRegistry";
import { RULE_SUBJECTS, RULE_TARGETS, operatorsFor, type RefKind } from "../../src/game/domain/configuration/ruleEngine";
import { FLAVOR_ORDER } from "../../src/game/domain/flavors";
import { mulberry32 } from "../../src/game/domain/rng";

type Entry = Record<string, unknown>;
type Content = Record<string, Entry[]>;

const LISTS: Record<RefKind, ContentListKey> = {
  ingredient: "ingredients",
  category: "categories",
  customer: "customers",
  trait: "traits",
  event: "events",
  weather: "weather",
  season: "seasons",
  upgrade: "upgrades",
  employee: "employees",
  synergy: "synergies",
};

export interface RandomRules {
  snapshot: RulesetSnapshot;
  random: () => number;
}

export function randomRules(number: number): RandomRules {
  const random = mulberry32(number * 7919 + 13);
  const chance = (share: number) => random() < share;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const some = <T>(list: readonly T[], most: number): T[] => {
    const count = Math.floor(random() * (most + 1));
    return [...new Set(Array.from({ length: count }, () => pick(list)))];
  };

  /** Often a limit, often close to the usual value, sometimes anything in between. */
  function amount(spec: { default: number; min: number; max: number; step: number }): number {
    const { min, max, step } = spec;
    const place = random();
    let value = place < 0.12 ? min : place < 0.24 ? max : min + random() * (max - min);
    if (place >= 0.24 && chance(0.6)) value = spec.default + (value - spec.default) * 0.15;
    value = Math.round(value / step) * step;
    return Math.min(max, Math.max(min, Number(value.toFixed(6))));
  }

  function setting(definition: ParamDefinition): ParamValue {
    if (definition.kind === "number") return amount(definition);
    if (definition.kind === "toggle") return chance(0.5);
    if (definition.kind === "choice") return pick(Object.keys(definition.options));
    return definition.default;
  }

  const base = baseSnapshot();
  const share = 0.05 + random() * 0.5;
  let params = base.params;
  for (const entry of PARAM_ENTRIES) if (chance(share)) params = withParam(params, entry, setting(entry.definition));

  const original = base.content as unknown as Content;
  const idOf = (list: ContentListKey, entry: Entry) => String(entry[CONTENT_TYPES[list].idField]);
  const anyId = (kind: RefKind) => idOf(LISTS[kind], pick(original[LISTS[kind]]));

  function condition(trigger: string) {
    const [subject, info] = pick(Object.entries(RULE_SUBJECTS).filter(([, entry]) => trigger === "rule" || entry.triggers.includes(trigger as never)));
    const value =
      info.kind === "ref" && info.ref ? anyId(info.ref)
      : info.kind === "tag" ? pick(["fresh", "Regulars", "spice"])
      : info.kind === "tier" ? pick(["beginner", "intermediate", "advanced"])
      : info.kind === "flag" ? pick([0, 1])
      : Math.round((info.min ?? 0) + random() * Math.min(60, (info.max ?? 1440) - (info.min ?? 0)));
    return { subject, op: pick(operatorsFor(info)), value };
  }

  function effect(trigger: string) {
    const [target, info] = pick(Object.entries(RULE_TARGETS).filter(([, entry]) => entry.triggers.includes(trigger as never)));
    if (info.notify) return { target, op: "notify", value: "A message" };
    if (info.unlock) return { target, op: "unlock", value: anyId(info.unlock) };
    const range = info.multiply && (!info.add || chance(0.5)) ? info.multiply : info.add ?? { min: 0, max: 0 };
    const value = Number((chance(0.2) ? pick([range.min, range.max]) : range.min + random() * (range.max - range.min)).toFixed(2));
    return { target, op: range === info.multiply ? "multiply" : "add", value, ...(chance(0.3) ? { per: pick(["day", "week", "level"]) } : {}) };
  }

  /** Neutral values are left out, because a loaded save does not keep them either. */
  const flavorsOf = (min: number, max: number, share: number, neutral?: number) =>
    Object.fromEntries(
      FLAVOR_ORDER.filter(() => chance(share))
        .map((flavor) => [flavor, Math.round(min + random() * (max - min))] as const)
        .filter(([, value]) => value !== neutral),
    );

  /** A new value for a field, or undefined for texts and pictures, which no rule depends on. */
  function fieldValue(field: FieldDefinition, trigger: string): unknown {
    switch (field.kind) {
      case "number": return amount(field);
      case "toggle": return chance(0.5);
      case "choice": return pick(field.options).value;
      case "flavors": return flavorsOf(field.min, field.max, 1);
      case "someFlavors": return flavorsOf(field.min, field.max, 0.4, field.neutral);
      case "flavorList": return some(FLAVOR_ORDER, field.max);
      case "ref": return field.allowEmpty && chance(0.3) ? "" : anyId(field.ref);
      case "refs": return field.ref === "node" ? undefined : some(Array.from({ length: 8 }, () => anyId(field.ref === "ingredientOrCategory" ? "ingredient" : (field.ref as RefKind))), Math.min(8, field.max));
      case "tags": return some(["fresh", "spice", "sea", "garden"], 3);
      case "days": return some([1, 2, 3, 4, 5, 7], 3);
      case "ranges": return Object.fromEntries(some(FLAVOR_ORDER, 3).map((flavor) => { const min = Math.floor(random() * 5); return [flavor, { min, max: Math.min(5, min + Math.floor(random() * 3)) }]; }));
      case "conditions": return Array.from({ length: Math.floor(random() * 3) }, () => condition(field.trigger === "rule" ? trigger : field.trigger));
      case "effects": return Array.from({ length: 1 + Math.floor(random() * 3) }, () => effect(field.trigger === "rule" ? trigger : field.trigger));
      case "skills": return Object.fromEntries(Object.entries(SKILL_FIELDS).filter(() => chance(0.4)).map(([key, skill]) => [key, skill.kind === "number" ? amount(skill) : 0]));
      case "weatherWeights": return Object.fromEntries(original.weather.map((entry) => [entry.id, Math.floor(random() * 5)]));
      case "eventReward": return { coins: Math.floor(random() * 80), reputation: Math.floor(random() * 10), ingredientId: chance(0.5) ? anyId("ingredient") : "", quantity: Math.floor(random() * 5), minServed: Math.floor(random() * 6) };
      default: return undefined;
    }
  }

  const content: Content = { ...original };
  for (const list of Object.keys(CONTENT_TYPES) as ContentListKey[]) {
    const fields = CONTENT_TYPES[list].fields as unknown as Record<string, FieldDefinition>;
    const change = (entry: Entry): Entry => {
      const next = { ...entry };
      const trigger = String(entry.trigger ?? "dayEnd");
      for (const [key, field] of Object.entries(fields)) {
        if (key === "trigger" || !chance(0.35)) continue;
        const value = fieldValue(field, trigger);
        if (value !== undefined) next[key] = value;
      }
      return next;
    };
    content[list] = original[list].map((entry) => (chance(0.25) ? change(entry) : entry));
  }
  const rule = (id: string, trigger: string) => ({
    id, name: id, description: "", trigger, match: pick(["all", "any"]),
    conditions: Array.from({ length: Math.floor(random() * 3) }, () => condition(trigger)),
    effects: Array.from({ length: 1 + Math.floor(random() * 3) }, () => effect(trigger)),
  });
  content.rules = [...content.rules, ...Array.from({ length: Math.floor(random() * 6) }, (_, index) => rule(`random_rule_${index}`, pick(["order", "market", "guest", "dayStart", "dayEnd"])))];
  content.conflicts = [...content.conflicts, ...Array.from({ length: Math.floor(random() * 3) }, (_, index) => rule(`random_conflict_${index}`, "dish"))];

  // Take back whatever breaks a rule of the game itself, until nothing does.
  let snapshot = { ...base, params, content } as unknown as RulesetSnapshot;
  for (let round = 0; ; round++) {
    const errors = validateSnapshot(snapshot).filter((issue) => issue.severity === "error");
    if (errors.length === 0) return { snapshot, random };
    for (const issue of errors) {
      const place = contentPath(issue.path);
      const entry = PARAM_BY_PATH.get(issue.path);
      if (place && place.list !== "start") {
        const { list, id } = place;
        const lists = snapshot.content as unknown as Content;
        const before = original[list].find((candidate) => idOf(list, candidate) === id);
        const next = lists[list].flatMap((candidate) => (idOf(list, candidate) !== id ? [candidate] : before ? [before] : []));
        snapshot = { ...snapshot, content: { ...snapshot.content, [list]: id && round < 6 ? next : original[list] } };
      } else if (entry && round < 6) {
        snapshot = { ...snapshot, params: withParam(snapshot.params, entry, getParam(base.params, entry)) };
      } else {
        snapshot = { ...snapshot, params: { ...snapshot.params, [issue.path.split(".")[0]]: base.params[issue.path.split(".")[0] as keyof typeof base.params] } };
      }
    }
    if (round > 20) throw new Error(`No valid rules for ${number}: ${errors[0].path} ${errors[0].message}`);
  }
}
