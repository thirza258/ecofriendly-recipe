/** File format of configuration profiles and ingredient collections. */
import { t } from "../../i18n";
import type { CategoryDefinition, Ingredient } from "../types";
import { migrate } from "./configMigration";
import { readList, readSnapshot } from "./configReader";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type ConfigurationProfile,
  type IngredientCollection,
  type ProfileKind,
  type ProfileMeta,
  type RulesetContent,
} from "./configTypes";
import { line, nullable, oneOf, safeId, shape, stamp, whole } from "./readers";
import { newEntryId } from "./contentEntries";
import { canonicalJson, checksum, exportText, isPlainRecord, parseImportText, type PlainRecord } from "./safeData";

export const PROFILE_FORMAT = "dinnerbits-profile";
export const COLLECTION_FORMAT = "dinnerbits-collection";

export const PROFILE_TEXT = { name: 60, description: 400, author: 60 } as const;

const metaReader = shape<ProfileMeta>({
  id: safeId,
  name: line(PROFILE_TEXT.name, ""),
  description: line(PROFILE_TEXT.description, ""),
  kind: oneOf<ProfileKind>(["official", "custom", "community"], "custom"),
  author: line(PROFILE_TEXT.author, ""),
  schemaVersion: whole(1, CONFIG_SCHEMA_VERSION, CONFIG_SCHEMA_VERSION),
  gameVersion: line(20, GAME_VERSION),
  createdAt: stamp,
  updatedAt: stamp,
  parentId: nullable(safeId),
  checksum: line(40, ""),
});

export type ProfileResult =
  | { ok: true; profile: ConfigurationProfile; issues: ConfigIssue[] }
  | { ok: false; error: string };

/** Read a stored or imported profile record. Never returns an official one. */
export function readProfile(raw: unknown): ProfileResult {
  const damaged = { ok: false, error: t("This profile is damaged or incomplete.") } as const;
  const migrated = migrate(raw);
  if (!migrated.ok) return { ok: false, error: t(migrated.error) };
  const meta = metaReader(migrated.data);
  if (!meta) return damaged;
  const issues: ConfigIssue[] = [];
  const ruleset = readSnapshot(migrated.data.ruleset, issues);
  if (!ruleset) return damaged;
  // Reading tidies texts, for example spaces at the end. Only the rules as they
  // are written in the file tell whether somebody changed them.
  const untouched = meta.checksum === "" || meta.checksum === checksum(migrated.data.ruleset);
  if (!untouched && migrated.migratedFrom === null && issues.length === 0) {
    issues.push({
      severity: "warning",
      path: "",
      message: t("The rules were edited outside DinnerBits after this profile was saved."),
    });
  }
  return {
    ok: true,
    issues,
    profile: {
      ...meta,
      name: meta.name || t("Unnamed profile"),
      // Only presets built into the game are official.
      kind: meta.kind === "official" ? "community" : meta.kind,
      schemaVersion: CONFIG_SCHEMA_VERSION,
      checksum: checksum(ruleset),
      ruleset,
    },
  };
}

export function profileRecord(profile: ConfigurationProfile): PlainRecord {
  return { format: PROFILE_FORMAT, ...profile };
}

export function exportProfile(profile: ConfigurationProfile): string {
  return exportText(profileRecord(profile));
}

export function parseProfileFile(text: string): ProfileResult {
  const parsed = parseImportText(text);
  if (!parsed.ok) return { ok: false, error: t(parsed.error) };
  if (parsed.value.format !== PROFILE_FORMAT) {
    return { ok: false, error: t("This file is not a DinnerBits configuration profile.") };
  }
  return readProfile(parsed.value);
}

// ---------------------------------------------------------------------------
// Ingredient collections
// ---------------------------------------------------------------------------

export interface CollectionFile {
  collection: IngredientCollection;
  ingredients: Ingredient[];
  categories: CategoryDefinition[];
}

/** A collection together with everything needed to use it in another profile. */
export function collectionFile(content: RulesetContent, collection: IngredientCollection): CollectionFile {
  const wanted = new Set(collection.ingredients);
  const ingredients = content.ingredients.filter((entry) => wanted.has(entry.id));
  const categories = new Set(ingredients.map((entry) => entry.category));
  return {
    collection,
    ingredients,
    categories: content.categories.filter((entry) => categories.has(entry.key)),
  };
}

export function exportCollection(file: CollectionFile): string {
  return exportText({
    format: COLLECTION_FORMAT,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    ...file,
  });
}

export function parseCollectionFile(
  text: string,
): { ok: true; file: CollectionFile; issues: ConfigIssue[] } | { ok: false; error: string } {
  const parsed = parseImportText(text);
  if (!parsed.ok) return { ok: false, error: t(parsed.error) };
  if (parsed.value.format !== COLLECTION_FORMAT) {
    return { ok: false, error: t("This file is not a DinnerBits ingredient collection.") };
  }
  const migrated = migrate(parsed.value);
  if (!migrated.ok) return { ok: false, error: t(migrated.error) };
  const issues: ConfigIssue[] = [];
  const { data } = migrated;
  const [collection] = readList("collections", isPlainRecord(data.collection) ? [data.collection] : [], issues);
  const ingredients = readList("ingredients", data.ingredients, issues);
  const categories = readList("categories", data.categories, issues);
  if (!collection || ingredients.length === 0) {
    return { ok: false, error: t("This collection contains no ingredients.") };
  }
  const present = new Set(ingredients.map((entry) => entry.id));
  return {
    ok: true,
    issues,
    file: {
      collection: { ...collection, ingredients: collection.ingredients.filter((id) => present.has(id)) },
      ingredients,
      categories,
    },
  };
}

export interface CollectionMerge {
  content: RulesetContent;
  added: number;
  /** Names of ingredients the profile already defines differently. */
  kept: string[];
}

/** Add a collection to a profile. Existing definitions are never replaced. */
export function addCollection(content: RulesetContent, file: CollectionFile): CollectionMerge {
  const known = new Map(content.ingredients.map((entry) => [entry.id, entry]));
  const kept: string[] = [];
  const fresh: Ingredient[] = [];
  for (const entry of file.ingredients) {
    const mine = known.get(entry.id);
    if (!mine) fresh.push(entry);
    else if (canonicalJson(mine) !== canonicalJson(entry)) kept.push(mine.name);
  }
  const categories = new Set(content.categories.map((entry) => entry.key));
  const newCategories = file.categories.filter((entry) => !categories.has(entry.key));
  let { collection } = file;
  const mine = content.collections.find((entry) => entry.id === collection.id);
  const unchanged = mine !== undefined && canonicalJson(mine) === canonicalJson(collection);
  if (mine && !unchanged) {
    // Another version, or somebody else's collection of the same name. Keep both.
    const names = new Set(content.collections.map((entry) => entry.name));
    let { name } = collection;
    for (let number = 2; names.has(name); number++) name = `${collection.name.slice(0, 34)} (${number})`;
    collection = { ...collection, id: newEntryId("collections", collection.name, content), name };
  }
  const collections = unchanged ? content.collections : [...content.collections, collection];
  return {
    content: {
      ...content,
      collections,
      ingredients: fresh.length > 0 ? [...content.ingredients, ...fresh] : content.ingredients,
      categories: newCategories.length > 0 ? [...content.categories, ...newCategories] : content.categories,
    },
    added: fresh.length,
    kept,
  };
}
