/**
 * Compares two rulesets value by value, in words a player can read.
 *
 * Both sides are plain snapshots. Groups and lists that are the same object on
 * both sides are skipped, so comparing an edited profile with its original is
 * cheap enough to run while typing.
 */
import { t } from "../../i18n";
import { FLAVOR_ORDER } from "../flavors";
import type { RuleCondition, RuleEffect } from "../types";
import { defaultFieldValue } from "./configReader";
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import {
  CONTENT_LISTS,
  REF_LISTS,
  SKILL_FIELDS,
  contentType,
  type ContentListKey,
  type FieldDefinition,
} from "./contentSchema";
import { clockText, formatParam, formatUnit } from "./paramFormat";
import { PARAM_BY_PATH, PARAM_ENTRIES, getParam, type ParamUnit, type ParamValue, type SectionId } from "./paramRegistry";
import { RULE_OPERATORS, RULE_SCALES, RULE_SUBJECTS, RULE_TARGETS } from "./ruleEngine";
import { canonicalJson, own, type PlainRecord } from "./safeData";

export interface DiffEntry {
  /** Parameter path or "content/<list>/<id>/<field>", the same as issues use. */
  path: string;
  change: "changed" | "added" | "removed";
  section: SectionId;
  /** The gameplay system a player would notice this in. */
  system: string;
  label: string;
  before: string;
  after: string;
  /** Signed numeric change, or an empty string for everything else. */
  difference: string;
}

/** Studio section that edits each content list. */
export const LIST_SECTIONS: Record<ContentListKey | "start" | "locales", SectionId> = {
  flavors: "flavor",
  categories: "ingredients",
  ingredients: "ingredients",
  collections: "ingredients",
  customers: "customers",
  traits: "customers",
  synergies: "flavor",
  conflicts: "flavor",
  events: "events",
  upgrades: "restaurant",
  employees: "restaurant",
  achievements: "progression",
  weather: "environment",
  seasons: "environment",
  trees: "progression",
  rules: "economy",
  start: "restaurant",
  locales: "advanced",
};

const LIST_SYSTEMS: Record<ContentListKey, string> = {
  flavors: "Flavor math",
  categories: "Pantry",
  ingredients: "Pantry",
  collections: "Pantry",
  customers: "Guests",
  traits: "Guests",
  synergies: "Pairings",
  conflicts: "Flavor conflicts",
  events: "Daily events",
  upgrades: "Upgrades",
  employees: "Staff",
  achievements: "Achievements",
  weather: "Weather",
  seasons: "Seasons",
  trees: "Skill paths",
  rules: "Custom rules",
};

const EMPTY = "–";

export function signedChange(before: number, after: number, unit: ParamUnit): string {
  const delta = after - before;
  if (delta === 0) return "";
  const sign = delta > 0 ? "+" : "−";
  const size = Math.abs(delta);
  // A clock difference is a duration, and a factor reads best as a plain number.
  if (unit === "clock") return `${sign}${t("{count} min", { count: size })}`;
  if (unit === "factor") return `${sign}${Number(size.toFixed(3))}`;
  return sign + formatUnit(size, unit);
}

export function conditionText(condition: RuleCondition, content?: RulesetContent): string {
  const info = own(RULE_SUBJECTS, condition.subject);
  const label = t(info?.label ?? condition.subject);
  const { op, value } = condition;
  if (info?.kind === "flag") {
    const positive = (value === 1) === (op === "==");
    return positive ? label : t("not: {name}", { name: label });
  }
  const shown =
    typeof value === "number"
      ? info?.kind === "clock"
        ? clockText(value)
        : String(value)
      : info?.ref && content
        ? entryName(content, info.ref, value)
        : value;
  return `${label} ${t(RULE_OPERATORS[op])} ${shown}`;
}

export function effectText(effect: RuleEffect, content?: RulesetContent): string {
  const info = own(RULE_TARGETS, effect.target);
  const label = t(info?.label ?? effect.target);
  if (effect.op === "notify") return `${label}: ${effect.value}`;
  if (effect.op === "unlock") {
    return `${label}: ${info?.unlock && content ? entryName(content, info.unlock, String(effect.value)) : effect.value}`;
  }
  const value = Number(effect.value);
  const amount = effect.op === "multiply" ? `×${value}` : `${value >= 0 ? "+" : "−"}${Math.abs(value)}`;
  const scale = effect.per && effect.per !== "once" ? ` (${t(RULE_SCALES[effect.per])})` : "";
  return `${label} ${amount}${scale}`;
}

type RefName = keyof typeof REF_LISTS;

/** Name of an authored entry, untranslated. */
export function titleOf(entry: PlainRecord): string {
  return String(entry.name ?? entry.label ?? entry.title ?? entry.id ?? entry.key ?? "");
}

/** Where a path leads, in words: "Ingredients › Garden Mint › Category". Empty for unknown paths. */
export function placeOf(path: string, content: RulesetContent): string {
  const setting = PARAM_BY_PATH.get(path);
  if (setting) return `${t(setting.groupTitle)} › ${t(setting.definition.label)}`;
  const [root, list, id = "", field = ""] = path.split("/");
  if (root !== "content") return "";
  if (list === "start") return t("Starting state");
  if (!CONTENT_LISTS.includes(list as ContentListKey)) return "";
  const type = contentType(list as ContentListKey);
  const entry = (content[type.list] as unknown as PlainRecord[]).find((item) => item[type.idField] === id);
  const label = own(type.fields as Record<string, FieldDefinition>, field)?.label;
  return [t(type.plural), entry ? t(titleOf(entry)) : id, label ? t(label) : ""].filter(Boolean).join(" › ");
}

/** Display name of an entry, or its ID when it is unknown. */
export function entryName(content: RulesetContent, kind: RefName, id: string): string {
  const list = REF_LISTS[kind];
  const key = contentType(list).idField;
  const entry = (content[list] as unknown as PlainRecord[]).find((item) => item[key] === id);
  return entry ? t(titleOf(entry)) : id;
}

function listNames(content: RulesetContent, kind: string, ids: readonly string[]): string {
  if (ids.length === 0) return EMPTY;
  return ids
    .map((id) => {
      if (kind === "ingredientOrCategory") {
        return content.categories.some((entry) => entry.key === id)
          ? entryName(content, "category", id)
          : entryName(content, "ingredient", id);
      }
      return own(REF_LISTS as Record<string, ContentListKey>, kind) ? entryName(content, kind as RefName, id) : id;
    })
    .join(", ");
}

/** One field in words. `content` is used to look up the names of references. */
export function fieldText(field: FieldDefinition, value: unknown, content: RulesetContent): string {
  if (value === undefined && field.inherited) return t(field.inherited);
  if (value === undefined || value === "") return EMPTY;
  switch (field.kind) {
    case "number":
      return formatUnit(value as number, field.unit);
    case "toggle":
      return value ? t("On") : t("Off");
    case "choice":
      return t(field.options.find((option) => option.value === value)?.label ?? String(value));
    case "flavors":
    case "someFlavors": {
      const amounts = value as Record<string, number>;
      const neutral = field.kind === "flavors" ? 0 : field.neutral;
      const parts = FLAVOR_ORDER.filter((key) => (amounts[key] ?? neutral) !== neutral).map(
        (key) => `${t(content.flavors.find((entry) => entry.key === key)?.label ?? key)} ${amounts[key]}`,
      );
      return parts.length > 0 ? parts.join(", ") : EMPTY;
    }
    case "flavorKey":
      return t(content.flavors.find((entry) => entry.key === value)?.label ?? String(value));
    case "flavorList":
      return (value as string[]).length > 0
        ? (value as string[])
            .map((key) => t(content.flavors.find((entry) => entry.key === key)?.label ?? key))
            .join(", ")
        : EMPTY;
    case "ref":
      return entryName(content, field.ref, String(value));
    case "refs":
      return listNames(content, field.ref, value as string[]);
    case "tags":
    case "days":
      return (value as unknown[]).length > 0 ? (value as unknown[]).join(", ") : EMPTY;
    case "ranges": {
      const ranges = value as Record<string, { min: number; max: number }>;
      const parts = FLAVOR_ORDER.filter((key) => ranges[key]).map((key) => `${t(key)} ${ranges[key].min}–${ranges[key].max}`);
      return parts.length > 0 ? parts.join(", ") : EMPTY;
    }
    case "conditions": {
      const conditions = value as RuleCondition[];
      return conditions.length > 0
        ? conditions.map((entry) => conditionText(entry, content)).join("; ")
        : t("Always");
    }
    case "effects": {
      const effects = value as RuleEffect[];
      return effects.length > 0 ? effects.map((entry) => effectText(entry, content)).join("; ") : EMPTY;
    }
    case "skills": {
      const skills = value as Record<string, number>;
      const parts = Object.entries(SKILL_FIELDS)
        .filter(([key]) => skills[key])
        .map(([key, info]) => `${t(info.label)} ${info.kind === "number" ? formatUnit(skills[key], info.unit) : ""}`);
      return parts.length > 0 ? parts.join(", ") : EMPTY;
    }
    case "weatherWeights": {
      const weights = Object.entries(value as Record<string, number>);
      return weights.length > 0
        ? weights.map(([id, weight]) => `${entryName(content, "weather", id)} ${weight}`).join(", ")
        : EMPTY;
    }
    case "nodes":
      return t("{count} skills", { count: (value as unknown[]).length });
    case "palette":
      return (value as string[]).join(" ");
    case "outfit": {
      const outfit = value as { color: string; accessory: string };
      return [outfit.color, outfit.accessory === "none" ? "" : t(outfit.accessory)].filter(Boolean).join(", ") || EMPTY;
    }
    case "eventReward": {
      const reward = value as { coins: number; reputation: number };
      return t("{coins} coins, {reputation} reputation", { coins: reward.coins, reputation: reward.reputation });
    }
    case "sprite":
      return t("Custom drawing");
    case "reactions":
      return t("{count} lines", {
        count: Object.values(value as Record<string, unknown[]>).reduce((sum, lines) => sum + lines.length, 0),
      });
    default:
      return String(value);
  }
}

const NESTED = new Set<FieldDefinition["kind"]>(["reactions", "sprite", "nodes", "palette"]);

/** A field left out and one set to its neutral value play the same, unless it follows another setting. */
const neutralOf = (field: FieldDefinition): unknown =>
  field.optional && !field.inherited ? defaultFieldValue(field) : undefined;

function sameValue(field: FieldDefinition, a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const neutral = neutralOf(field);
  return canonicalJson(a ?? neutral ?? null) === canonicalJson(b ?? neutral ?? null);
}

function diffList(list: ContentListKey, before: RulesetSnapshot, after: RulesetSnapshot, entries: DiffEntry[]) {
  if (before.content[list] === after.content[list]) return;
  const type = contentType(list);
  const key = type.idField;
  const base = {
    section: LIST_SECTIONS[list],
    system: LIST_SYSTEMS[list],
    difference: "",
  };
  const index = (snapshot: RulesetSnapshot) =>
    new Map((snapshot.content[list] as unknown as PlainRecord[]).map((entry) => [String(entry[key]), entry]));
  const old = index(before);
  const now = index(after);
  const word = t(type.singular);
  for (const [id, entry] of now) {
    const previous = old.get(id);
    const name = t(titleOf(entry));
    if (!previous) {
      entries.push({ ...base, path: `content/${list}/${id}`, change: "added", label: `${word}: ${name}`, before: EMPTY, after: t("New") });
      continue;
    }
    if (previous === entry) continue;
    for (const [fieldName, field] of Object.entries(type.fields)) {
      if (field.kind === "id" || sameValue(field, previous[fieldName], entry[fieldName])) continue;
      const a = previous[fieldName] ?? neutralOf(field);
      const b = entry[fieldName] ?? neutralOf(field);
      const first = fieldText(field, a, before.content);
      const second = fieldText(field, b, after.content);
      entries.push({
        ...base,
        path: `content/${list}/${id}/${fieldName}`,
        change: "changed",
        label: `${name}: ${t(field.label)}`,
        before: first,
        // Some differences, such as one pixel, look the same in words.
        after: first === second && NESTED.has(field.kind) ? t("Changed") : second,
        difference:
          field.kind === "number" && typeof a === "number" && typeof b === "number" ? signedChange(a, b, field.unit) : "",
      });
    }
  }
  for (const [id, entry] of old) {
    if (!now.has(id)) {
      entries.push({
        ...base,
        path: `content/${list}/${id}`,
        change: "removed",
        label: `${word}: ${t(titleOf(entry))}`,
        before: t("Present"),
        after: t("Removed"),
      });
    }
  }
}

function diffStart(before: RulesetSnapshot, after: RulesetSnapshot, entries: DiffEntry[]) {
  const a = before.content.start;
  const b = after.content.start;
  if (a === b) return;
  const push = (field: string, name: string, first: number, second: number) => {
    if (first === second) return;
    entries.push({
      path: `content/start/${field}`,
      change: first === 0 ? "added" : second === 0 ? "removed" : "changed",
      section: LIST_SECTIONS.start,
      system: "Starting state",
      label: `${t("At the start")}: ${name}`,
      before: first === 0 ? EMPTY : String(first),
      after: second === 0 ? EMPTY : String(second),
      difference: signedChange(first, second, "count"),
    });
  };
  const stock = (list: typeof a.stock) => new Map(list.map((entry) => [entry.ingredientId, entry.quantity]));
  const firstStock = stock(a.stock);
  const secondStock = stock(b.stock);
  for (const id of new Set([...firstStock.keys(), ...secondStock.keys()])) {
    push("stock", entryName(after.content, "ingredient", id), firstStock.get(id) ?? 0, secondStock.get(id) ?? 0);
  }
  for (const [field, kind] of [["upgrades", "upgrade"], ["staff", "employee"]] as const) {
    for (const id of new Set([...Object.keys(a[field]), ...Object.keys(b[field])])) {
      push(field, entryName(after.content, kind, id), a[field][id] ?? 0, b[field][id] ?? 0);
    }
  }
}

/** Everything that differs, in the order the Studio lists it. */
export function diffSnapshots(before: RulesetSnapshot, after: RulesetSnapshot): DiffEntry[] {
  const entries: DiffEntry[] = [];
  for (const entry of PARAM_ENTRIES) {
    if (before.params[entry.group] === after.params[entry.group]) continue;
    const a: ParamValue = getParam(before.params, entry);
    const b: ParamValue = getParam(after.params, entry);
    if (a === b) continue;
    const { definition } = entry;
    entries.push({
      path: entry.path,
      change: "changed",
      section: entry.section,
      system: entry.system,
      label: `${t(entry.groupTitle)}: ${t(definition.label)}`,
      before: formatParam(definition, a),
      after: formatParam(definition, b),
      difference: definition.kind === "number" ? signedChange(a as number, b as number, definition.unit) : "",
    });
  }
  for (const list of CONTENT_LISTS) diffList(list, before, after, entries);
  diffStart(before, after, entries);
  if (before.content.locales !== after.content.locales) {
    const count = (snapshot: RulesetSnapshot) =>
      Object.values(snapshot.content.locales).reduce((sum, table) => sum + Object.keys(table ?? {}).length, 0);
    if (canonicalJson(before.content.locales) !== canonicalJson(after.content.locales)) {
      entries.push({
        path: "content/locales",
        change: "changed",
        section: LIST_SECTIONS.locales,
        system: "Translations",
        label: t("Translations"),
        before: t("{count} entries", { count: count(before) }),
        after: t("{count} entries", { count: count(after) }),
        difference: "",
      });
    }
  }
  return entries;
}

/** True when both rulesets play the same. */
export function sameRules(a: RulesetSnapshot, b: RulesetSnapshot): boolean {
  return a === b || canonicalJson(a) === canonicalJson(b);
}
