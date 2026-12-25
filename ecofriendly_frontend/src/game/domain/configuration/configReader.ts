/**
 * Builds clean rulesets from plain JSON.
 *
 * Reading is driven by the parameter registry and the content schema. Only
 * listed fields are copied, always into new objects, so a file cannot add
 * hidden data. A value of the wrong type falls back to its default and is
 * reported. A number outside its range is kept, so the Studio can show the
 * player exactly what validation objects to.
 */
import { t } from "../../i18n";
import { FLAVOR_ORDER } from "../flavors";
import type { FlavorKey, FlavorSettings, PixelSpriteData, RuleCondition, RuleEffect } from "../types";
import { officialFlavorSettings } from "./configDefaults";
import type {
  ConfigIssue,
  LocaleTable,
  RulesetContent,
  RulesetSnapshot,
  StartingState,
} from "./configTypes";
import {
  ACCESSORIES,
  CONTENT_LIMITS,
  CONTENT_LISTS,
  NODE_FIELDS,
  SKILL_FIELDS,
  SPRITE_FORMATS,
  contentType,
  type ContentListKey,
  type FieldDefinition,
  type SpriteFormat,
} from "./contentSchema";
import { PARAM_ENTRIES, defaultParams, type RulesetParams } from "./paramRegistry";
import { RULE_LIMITS, RULE_OPERATORS, RULE_SCALES, RULE_SUBJECTS, RULE_TARGETS } from "./ruleEngine";
import { HEX_COLOR, cleanText, isPlainRecord, isSafeId, own, type PlainRecord } from "./safeData";

const LANGUAGE_KEYS = ["en", "es", "id", "ja", "zh", "hi"] as const;
const GRADES = ["perfect", "great", "good", "meh", "poor", "terrible"] as const;
/** Keeps arithmetic finite before validation has had its say. */
const NUMBER_CEILING = 1e9;

export type ContentEntry<L extends ContentListKey> = RulesetContent[L][number];

const finite = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(-NUMBER_CEILING, Math.min(NUMBER_CEILING, value))
    : undefined;

const uniqueStrings = (value: unknown, max: number, accept: (item: string) => string | undefined): string[] => {
  if (!Array.isArray(value)) return [];
  const result = new Set<string>();
  for (const item of value) {
    if (result.size >= max) break;
    const accepted = typeof item === "string" ? accept(item) : undefined;
    if (accepted) result.add(accepted);
  }
  return [...result];
};

const idList = (value: unknown, max: number) =>
  uniqueStrings(value, max, (item) => (isSafeId(item) ? item : undefined));

const isFlavor = (value: unknown): value is FlavorKey => FLAVOR_ORDER.includes(value as FlavorKey);

/** A sprite is a grid of palette letters plus one color per letter. */
export function readSprite(value: unknown, format: SpriteFormat): PixelSpriteData | undefined {
  const { width, height, keys } = SPRITE_FORMATS[format];
  if (!isPlainRecord(value) || !Array.isArray(value.rows) || value.rows.length !== height) return undefined;
  const rows: string[] = [];
  for (const row of value.rows) {
    if (typeof row !== "string" || row.length !== width || ![...row].every((key) => key === "." || keys.includes(key))) {
      return undefined;
    }
    rows.push(row);
  }
  const colors = isPlainRecord(value.palette) ? value.palette : {};
  const palette: Record<string, string> = {};
  for (const key of keys) {
    const color = own(colors, key);
    if (typeof color === "string" && HEX_COLOR.test(color)) palette[key] = color.toLowerCase();
    else if (rows.some((row) => row.includes(key))) return undefined;
  }
  return { rows, palette };
}

export function readConditions(value: unknown): RuleCondition[] {
  if (!Array.isArray(value)) return [];
  const result: RuleCondition[] = [];
  for (const item of value.slice(0, RULE_LIMITS.conditionsPerRule)) {
    if (!isPlainRecord(item) || typeof item.subject !== "string") continue;
    const subject = own(RULE_SUBJECTS, item.subject);
    if (!subject || typeof item.op !== "string" || own(RULE_OPERATORS, item.op) === undefined) continue;
    const numeric = subject.kind === "number" || subject.kind === "clock" || subject.kind === "flag";
    const read = numeric
      ? finite(item.value)
      : typeof item.value === "string"
        ? cleanText(item.value, 80)
        : undefined;
    if (read === undefined) continue;
    result.push({ subject: item.subject, op: item.op as RuleCondition["op"], value: read });
  }
  return result;
}

export function readEffects(value: unknown): RuleEffect[] {
  if (!Array.isArray(value)) return [];
  const result: RuleEffect[] = [];
  for (const item of value.slice(0, RULE_LIMITS.effectsPerRule)) {
    if (!isPlainRecord(item) || typeof item.target !== "string") continue;
    const target = own(RULE_TARGETS, item.target);
    if (!target) continue;
    const { op } = item;
    const allowed =
      (op === "add" && target.add) ||
      (op === "multiply" && target.multiply) ||
      (op === "unlock" && target.unlock) ||
      (op === "notify" && target.notify);
    if (!allowed) continue;
    const read =
      op === "add" || op === "multiply"
        ? finite(item.value)
        : typeof item.value === "string"
          ? cleanText(item.value, op === "notify" ? 160 : 80)
          : undefined;
    if (read === undefined) continue;
    const per =
      typeof item.per === "string" && item.per !== "once" && own(RULE_SCALES, item.per) !== undefined
        ? { per: item.per as RuleEffect["per"] }
        : {};
    result.push({ target: item.target, op, value: read, ...per } as RuleEffect);
  }
  return result;
}

function readSkills(value: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!isPlainRecord(value)) return result;
  for (const key of Object.keys(SKILL_FIELDS)) {
    const read = finite(own(value, key));
    if (read) result[key] = read;
  }
  return result;
}

/** Returns undefined when the value cannot be used at all. */
function readField(field: FieldDefinition, value: unknown): unknown {
  switch (field.kind) {
    case "id":
      return isSafeId(value) && (!field.only || field.only.includes(value)) ? value : undefined;
    case "number":
      return finite(value);
    case "toggle":
      return typeof value === "boolean" ? value : undefined;
    case "choice":
      return field.options.some((option) => option.value === value) ? value : undefined;
    case "text":
      return typeof value === "string" ? cleanText(value, field.max, field.multiline) : undefined;
    case "color":
      if (value === "" && field.allowEmpty) return "";
      return typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : undefined;
    case "palette":
      return Array.isArray(value) &&
        value.length === 4 &&
        value.every((color) => typeof color === "string" && HEX_COLOR.test(color))
        ? value.map((color: string) => color.toLowerCase())
        : undefined;
    case "flavors": {
      if (!isPlainRecord(value)) return undefined;
      const result: Record<string, number> = {};
      for (const key of FLAVOR_ORDER) result[key] = finite(own(value, key)) ?? 0;
      return result;
    }
    case "someFlavors": {
      if (!isPlainRecord(value)) return undefined;
      const result: Record<string, number> = {};
      for (const key of FLAVOR_ORDER) {
        const read = finite(own(value, key));
        if (read !== undefined && read !== field.neutral) result[key] = read;
      }
      return result;
    }
    case "flavorKey":
      return isFlavor(value) ? value : undefined;
    case "flavorList":
      return Array.isArray(value)
        ? uniqueStrings(value, field.max, (item) => (isFlavor(item) ? item : undefined))
        : undefined;
    case "ref":
      if (value === "" && field.allowEmpty) return "";
      return isSafeId(value) ? value : undefined;
    case "refs":
      return Array.isArray(value) ? idList(value, field.max) : undefined;
    case "tags":
      return Array.isArray(value)
        ? uniqueStrings(value, field.max, (item) => cleanText(item, 24).toLowerCase() || undefined)
        : undefined;
    case "days":
      return Array.isArray(value)
        ? [...new Set(value.map(finite).filter((day): day is number => day !== undefined && day >= 1).map(Math.round))]
            .sort((a, b) => a - b)
            .slice(0, field.max)
        : undefined;
    case "sprite":
      return readSprite(value, field.format);
    case "reactions": {
      if (!isPlainRecord(value)) return undefined;
      const result: Record<string, string[]> = {};
      for (const grade of GRADES) {
        result[grade] = uniqueStrings(
          own(value, grade),
          CONTENT_LIMITS.linesPerReaction,
          (item) => cleanText(item, CONTENT_LIMITS.lineLength) || undefined,
        );
      }
      return result;
    }
    case "ranges": {
      if (!isPlainRecord(value)) return undefined;
      const result: Record<string, { min: number; max: number }> = {};
      for (const key of FLAVOR_ORDER) {
        const range = own(value, key);
        if (!isPlainRecord(range)) continue;
        const min = finite(range.min);
        const max = finite(range.max);
        if (min !== undefined && max !== undefined) result[key] = { min, max };
      }
      return result;
    }
    case "conditions":
      return Array.isArray(value) ? readConditions(value) : undefined;
    case "effects":
      return Array.isArray(value) ? readEffects(value) : undefined;
    case "skills":
      return isPlainRecord(value) ? readSkills(value) : undefined;
    case "weatherWeights": {
      if (!isPlainRecord(value)) return undefined;
      const result: Record<string, number> = {};
      for (const key of Object.keys(value).slice(0, 20)) {
        const read = finite(value[key]);
        if (isSafeId(key) && read !== undefined) result[key] = read;
      }
      return result;
    }
    case "outfit": {
      if (!isPlainRecord(value)) return undefined;
      const color = typeof value.color === "string" && HEX_COLOR.test(value.color) ? value.color.toLowerCase() : "";
      const accessory = ACCESSORIES.some(([key]) => key === value.accessory) ? value.accessory : "none";
      return { color, accessory };
    }
    case "eventReward":
      if (!isPlainRecord(value)) return undefined;
      return {
        coins: finite(value.coins) ?? 0,
        reputation: finite(value.reputation) ?? 0,
        ingredientId: isSafeId(value.ingredientId) ? value.ingredientId : "",
        quantity: finite(value.quantity) ?? 0,
        minServed: finite(value.minServed) ?? 0,
      };
    case "nodes":
      return Array.isArray(value)
        ? value
            .slice(0, CONTENT_LIMITS.nodesPerTree)
            .map((node) => readFields(NODE_FIELDS, node))
            .filter((node) => node !== null)
        : undefined;
  }
}

/** Neutral starting value of a field, for new entries and unreadable data. */
export function defaultFieldValue(field: FieldDefinition): unknown {
  switch (field.kind) {
    case "number":
    case "toggle":
    case "choice":
    case "text":
    case "color":
    case "flavorKey":
      return field.default;
    case "palette":
      return ["#8fbf7f", "#b9dba9", "#5f8f55", "#d8f0c8"];
    case "flavors":
      return Object.fromEntries(FLAVOR_ORDER.map((key) => [key, 0]));
    case "someFlavors":
    case "ranges":
    case "skills":
    case "weatherWeights":
      return {};
    case "reactions":
      return Object.fromEntries(GRADES.map((grade) => [grade, []]));
    case "outfit":
      return { color: "", accessory: "none" };
    case "eventReward":
      return { coins: 0, reputation: 0, ingredientId: "", quantity: 0, minServed: 0 };
    case "id":
    case "ref":
      return "";
    case "sprite":
      return undefined;
    default:
      return [];
  }
}

function readFields(
  fields: Readonly<Record<string, FieldDefinition>>,
  raw: unknown,
  onIssue?: (field: string, message: string) => void,
): PlainRecord | null {
  if (!isPlainRecord(raw)) return null;
  const entry: PlainRecord = {};
  for (const [name, field] of Object.entries(fields)) {
    const value = own(raw, name);
    if (value === undefined && field.optional) continue;
    const read = value === undefined ? undefined : readField(field, value);
    if (read !== undefined) {
      entry[name] = read;
      continue;
    }
    if (field.kind === "id") return null;
    if (field.optional) {
      onIssue?.(name, t("This value could not be read and was left out."));
      continue;
    }
    onIssue?.(
      name,
      value === undefined
        ? t("This value was missing and now uses its default.")
        : t("This value could not be read and now uses its default."),
    );
    const fallback = defaultFieldValue(field);
    if (fallback !== undefined) entry[name] = fallback;
  }
  return entry;
}

/** Read one authored entry. Null when it has no usable ID. */
export function readEntry<L extends ContentListKey>(
  list: L,
  raw: unknown,
  issues: ConfigIssue[] = [],
): ContentEntry<L> | null {
  const type = contentType(list);
  const pending: Array<[string, string]> = [];
  const entry = readFields(type.fields, raw, (field, message) => pending.push([field, message]));
  if (!entry) return null;
  for (const [field, message] of pending) {
    issues.push({
      severity: "warning",
      path: `content/${list}/${String(entry[type.idField])}/${field}`,
      message,
    });
  }
  return entry as unknown as ContentEntry<L>;
}

/** `spare` allows more entries than the list may hold, for content a saved game no longer offers. */
export function readList<L extends ContentListKey>(
  list: L,
  raw: unknown,
  issues: ConfigIssue[] = [],
  spare = 0,
): Array<ContentEntry<L>> {
  const type = contentType(list);
  const max = type.max + spare;
  const path = `content/${list}`;
  if (!Array.isArray(raw)) {
    issues.push({ severity: "warning", path, message: t("{name}: the list was missing and is now empty.", { name: t(type.plural) }) });
    return [];
  }
  if (raw.length > max) {
    issues.push({
      severity: "warning",
      path,
      message: t("{name}: only the first {count} entries were kept.", { name: t(type.plural), count: max }),
    });
  }
  const seen = new Set<string>();
  const result: Array<ContentEntry<L>> = [];
  let unreadable = 0;
  for (const item of raw.slice(0, max)) {
    const entry = readEntry(list, item, issues);
    const id = entry ? String((entry as unknown as PlainRecord)[type.idField]) : "";
    if (!entry || seen.has(id)) {
      unreadable += 1;
      continue;
    }
    seen.add(id);
    result.push(entry);
  }
  if (unreadable > 0) {
    issues.push({
      severity: "warning",
      path,
      message: t("{name}: {count} entries had a missing, invalid, or repeated ID and were left out.", {
        name: t(type.plural),
        count: unreadable,
      }),
    });
  }
  return result;
}

export function readParams(raw: unknown, issues: ConfigIssue[] = []): RulesetParams {
  const params = defaultParams();
  const source = isPlainRecord(raw) ? raw : {};
  const missing: string[] = [];
  for (const { path, group, key, definition } of PARAM_ENTRIES) {
    const values = own(source, group);
    const value = isPlainRecord(values) ? own(values, key) : undefined;
    if (value === undefined) {
      missing.push(path);
      continue;
    }
    let read: unknown;
    if (definition.kind === "number") read = finite(value);
    else if (definition.kind === "toggle") read = typeof value === "boolean" ? value : undefined;
    else if (definition.kind === "choice") {
      read = typeof value === "string" && own(definition.options, value) !== undefined ? value : undefined;
    } else if (typeof value === "string") read = cleanText(value, definition.maxLength);
    if (read === undefined) {
      issues.push({
        severity: "warning",
        path,
        message: t("{name}: the value could not be read and now uses its default.", { name: t(definition.label) }),
      });
      continue;
    }
    (params as unknown as Record<string, PlainRecord>)[group][key] = read;
  }
  if (missing.length > 0) {
    issues.push({
      severity: "warning",
      path: missing[0],
      message:
        missing.length === 1
          ? t("A required parameter was missing and now uses its default.")
          : t("{count} required parameters were missing and now use their defaults.", { count: missing.length }),
    });
  }
  return params;
}

export function readStart(raw: unknown): StartingState {
  const start: StartingState = { stock: [], upgrades: {}, staff: {} };
  if (!isPlainRecord(raw)) return start;
  if (Array.isArray(raw.stock)) {
    const seen = new Set<string>();
    for (const item of raw.stock.slice(0, 400)) {
      if (!isPlainRecord(item) || !isSafeId(item.ingredientId) || seen.has(item.ingredientId)) continue;
      const quantity = finite(item.quantity);
      if (quantity === undefined) continue;
      seen.add(item.ingredientId);
      start.stock.push({ ingredientId: item.ingredientId, quantity });
    }
  }
  for (const key of ["upgrades", "staff"] as const) {
    const values = raw[key];
    if (!isPlainRecord(values)) continue;
    for (const id of Object.keys(values).slice(0, 60)) {
      const level = finite(values[id]);
      if (isSafeId(id) && level) start[key][id] = level;
    }
  }
  return start;
}

export function readLocales(raw: unknown): LocaleTable {
  const locales: LocaleTable = {};
  if (!isPlainRecord(raw)) return locales;
  for (const language of LANGUAGE_KEYS) {
    const table = own(raw, language);
    if (!isPlainRecord(table)) continue;
    const entries: Record<string, string> = {};
    let count = 0;
    for (const source of Object.keys(table)) {
      const value = table[source];
      if (source === "__proto__" || typeof value !== "string" || source.length > CONTENT_LIMITS.localeText) continue;
      const translated = cleanText(value, CONTENT_LIMITS.localeText, true);
      if (!translated) continue;
      entries[source] = translated;
      if (++count >= CONTENT_LIMITS.localeEntries) break;
    }
    if (count > 0) locales[language] = entries;
  }
  return locales;
}

/** Scores are built on the six flavors, so a missing one returns with its official settings. */
function withEveryFlavor(flavors: FlavorSettings[], issues: ConfigIssue[]): FlavorSettings[] {
  const missing = officialFlavorSettings().filter(({ key }) => !flavors.some((entry) => entry.key === key));
  for (const { key } of missing) {
    issues.push({
      severity: "warning",
      path: `content/flavors/${key}`,
      message: t("This value was missing and now uses its default."),
    });
  }
  return missing.length === 0 ? flavors : [...flavors, ...missing];
}

export function readContent(raw: unknown, issues: ConfigIssue[] = [], spare = 0): RulesetContent {
  const source = isPlainRecord(raw) ? raw : {};
  const content = {} as Record<ContentListKey, unknown>;
  for (const list of CONTENT_LISTS) content[list] = readList(list, own(source, list), issues, spare);
  content.flavors = withEveryFlavor(content.flavors as FlavorSettings[], issues);
  return {
    ...(content as unknown as Omit<RulesetContent, "start" | "locales">),
    start: readStart(own(source, "start")),
    locales: readLocales(own(source, "locales")),
  };
}

/** A clean ruleset, or null when the data has neither parameters nor content. */
export function readSnapshot(raw: unknown, issues: ConfigIssue[] = [], spare = 0): RulesetSnapshot | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.params) || !isPlainRecord(raw.content)) return null;
  return { params: readParams(raw.params, issues), content: readContent(raw.content, issues, spare) };
}
