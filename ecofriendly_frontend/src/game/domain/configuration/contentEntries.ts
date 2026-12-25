/** Making, copying, and restoring authored entries. */
import { t } from "../../i18n";
import { INGREDIENT_SHAPES, contentType, type ContentListKey } from "./contentSchema";
import { OFFICIAL_SNAPSHOT } from "./configDefaults";
import { defaultFieldValue, type ContentEntry } from "./configReader";
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import { hashString } from "../rng";
import { isSafeId, type PlainRecord } from "./safeData";

const recordsOf = (content: RulesetContent, list: ContentListKey) => content[list] as unknown as PlainRecord[];

/** Field that holds an entry's display name. */
export function nameFieldOf(list: ContentListKey): "name" | "label" | "title" {
  const { fields } = contentType(list);
  return "name" in fields ? "name" : "label" in fields ? "label" : "title";
}

const letters = (text: string) => (text.match(/\p{L}/gu) ?? []).length;

/**
 * A readable, permanent ID made from the name, such as "mango_salsa". A name
 * in another script gets a code computed from it instead, such as
 * "ingredient_1k2m3n", so entries that two players share do not collide.
 * Official IDs stay reserved even when their entry was deleted from a profile,
 * so an ID never comes to mean something else.
 */
export function newEntryId(list: ContentListKey, name: string, content: RulesetContent): string {
  const { idField, idPrefix } = contentType(list);
  const taken = new Set(
    [...recordsOf(content, list), ...recordsOf(OFFICIAL_SNAPSHOT.content, list)].map((entry) => String(entry[idField])),
  );
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  const readable = isSafeId(slug) && letters(slug) * 2 >= letters(name.slice(0, 40));
  const stem = readable ? slug : `${idPrefix}_${hashString(name.normalize("NFKC").toLowerCase()).toString(36)}`;
  if (!taken.has(stem) && stem !== idPrefix) return stem;
  for (let number = 2; ; number++) {
    const candidate = `${stem}_${number}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** An entry with neutral values that passes validation, except for choices only the player can make. */
export function createEntry<L extends ContentListKey>(list: L, name: string, content: RulesetContent): ContentEntry<L> {
  const type = contentType(list);
  const entry: PlainRecord = {};
  for (const [key, field] of Object.entries(type.fields)) {
    if (field.optional && key !== "enabled") continue;
    const value = defaultFieldValue(field);
    if (value !== undefined) entry[key] = value;
  }
  entry[type.idField] = newEntryId(list, name, content);
  entry[nameFieldOf(list)] = name;
  if (list === "ingredients") {
    entry.category = content.categories[0]?.key ?? "";
    entry.shape = INGREDIENT_SHAPES[0];
  }
  if (list === "customers") {
    entry.title = t("New guest");
    entry.favorites = ["umami"];
  }
  if (list === "employees") entry.role = t("New role");
  return entry as unknown as ContentEntry<L>;
}

export function duplicateEntry<L extends ContentListKey>(
  list: L,
  entry: ContentEntry<L>,
  content: RulesetContent,
): ContentEntry<L> {
  const type = contentType(list);
  const nameField = nameFieldOf(list);
  const source = entry as unknown as PlainRecord;
  const limit = type.fields[nameField];
  const name = t("{name} copy", { name: t(String(source[nameField])) }).slice(0, limit.kind === "text" ? limit.max : 40);
  const copy: PlainRecord = { ...source, [nameField]: name };
  copy[type.idField] = newEntryId(list, name, content);
  if (list === "trees") {
    // Skill IDs are unique across all paths.
    const prefix = String(copy.id);
    const nodes = source.nodes as Array<{ id: string; requires: string[] }>;
    copy.nodes = nodes.map((node) => ({
      ...node,
      id: `${prefix}_${node.id}`.slice(0, 80),
      requires: node.requires.map((id) => `${prefix}_${id}`.slice(0, 80)),
    }));
  }
  return copy as unknown as ContentEntry<L>;
}

/** Entries of the starting preset that this profile no longer has. */
export function missingEntries(list: ContentListKey, content: RulesetContent, original: RulesetSnapshot): PlainRecord[] {
  if (content[list] === original.content[list]) return [];
  const { idField } = contentType(list);
  const present = new Set(recordsOf(content, list).map((entry) => entry[idField]));
  return recordsOf(original.content, list).filter((entry) => !present.has(entry[idField]));
}

/** Other entries and settings that mention this one, to warn before deleting it. */
export function usesOf(content: RulesetContent, list: ContentListKey, id: string): string[] {
  const found: string[] = [];
  const mentions = (value: unknown): boolean =>
    value === id || (typeof value === "object" && value !== null && Object.values(value).some(mentions));
  for (const other of Object.keys(content) as Array<keyof RulesetContent>) {
    if (other === "locales" || other === "start") continue;
    const type = contentType(other);
    const nameField = nameFieldOf(other);
    for (const entry of recordsOf(content, other)) {
      if (other === list && entry[type.idField] === id) continue;
      const linked = Object.entries(type.fields).some(
        ([key, field]) =>
          ["ref", "refs", "conditions", "effects", "eventReward", "weatherWeights"].includes(field.kind) &&
          (mentions(entry[key]) || (field.kind === "weatherWeights" && Object.keys((entry[key] as object | undefined) ?? {}).includes(id))),
      );
      if (linked) found.push(t(String(entry[nameField])));
    }
  }
  const { start } = content;
  if (list === "ingredients" && start.stock.some((entry) => entry.ingredientId === id)) found.push(t("Starting stock"));
  if (list === "upgrades" && start.upgrades[id]) found.push(t("Starting upgrades"));
  if (list === "employees" && start.staff[id]) found.push(t("Starting staff"));
  return found;
}
