/**
 * Content packages: shareable sets of definitions. They hold data only, never
 * code.
 *
 * A package is a manifest plus JSON files with fixed names. It travels as one
 * bundle file or as a folder, and both go through the readers that profiles
 * use. Files with other names are listed for the player and otherwise ignored.
 */
import { t } from "../i18n";
import type { PixelSpriteData } from "./types";
import { OFFICIAL_SNAPSHOT } from "./configuration/configDefaults";
import { migrate } from "./configuration/configMigration";
import { CLASSIC_PRESET_ID, presetById } from "./configuration/configPresets";
import { readList, readLocales, readSprite } from "./configuration/configReader";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type GameRun,
  type LocaleTable,
  type RulesetContent,
  type RulesetSnapshot,
  type ScenarioDefinition,
} from "./configuration/configTypes";
import { validateSnapshot } from "./configuration/configValidation";
import { mergeContent, type MergeNote } from "./configuration/contentMerge";
import {
  SPRITE_FORMATS,
  contentType,
  type ContentListKey,
  type SpriteFormat,
} from "./configuration/contentSchema";
import { PARAM_BY_PATH, PARAM_ENTRIES, getParam, withParam, type ParamEntry, type ParamValue } from "./configuration/paramRegistry";
import { line, listOf, shape, type Reader } from "./configuration/readers";
import {
  canonicalJson,
  cleanText,
  exportText,
  isPlainRecord,
  isSafeId,
  own,
  parseImportText,
  type PlainRecord,
} from "./configuration/safeData";
import { readScenario, scenarioRecord } from "./scenarios";

export const PACKAGE_FORMAT = "dinnerbits-package";

export const PACKAGE_LIMITS = { files: 200, scenarios: 10, links: 20, settings: 100 } as const;
export const PACKAGE_TEXT = { id: 40, name: 60, description: 600, author: 60 } as const;

/** Where each kind of content lives inside a package. */
export const PACKAGE_FILES: Readonly<Record<string, ContentListKey>> = {
  "ingredients/ingredients.json": "ingredients",
  "ingredients/categories.json": "categories",
  "ingredients/collections.json": "collections",
  "customers/customers.json": "customers",
  "customers/traits.json": "traits",
  "flavors/synergies.json": "synergies",
  "flavors/conflicts.json": "conflicts",
  "events/events.json": "events",
  "events/weather.json": "weather",
  "events/seasons.json": "seasons",
  "economy/rules.json": "rules",
  "staff/employees.json": "employees",
  "progression/achievements.json": "achievements",
  "progression/trees.json": "trees",
};
const SETTINGS_FILE = "progression/settings.json";
const SCENARIOS_FILE = "scenarios/scenarios.json";
const SPRITE_FILE = /^sprites\/([^/]+)\.json$/;
const LOCALE_FILE = /^locales\/(en|es|id|ja|zh|hi)\.json$/;

export interface PackageLink {
  id: string;
  /** The oldest version that will do. */
  version: string;
}

export interface PackageManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  minimumGameVersion: string;
  dependencies: PackageLink[];
  incompatible: string[];
}

export interface ContentPackage {
  manifest: PackageManifest;
  content: Partial<RulesetContent>;
  /** Progression settings by path, such as "progression.startingLevel". */
  settings: Record<string, ParamValue>;
  /** Drawings by ingredient ID. The ingredient may come from another package. */
  sprites: Record<string, PixelSpriteData>;
  scenarios: ScenarioDefinition[];
}

export type PackageResult =
  | { ok: true; pack: ContentPackage; issues: ConfigIssue[]; ignored: string[] }
  | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const PACKAGE_ID = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export const isPackageId = (value: unknown): value is string => typeof value === "string" && PACKAGE_ID.test(value) && isSafeId(value);
export const isVersion = (value: unknown): value is string => typeof value === "string" && VERSION.test(value);

const packageId: Reader<string> = (value) => (isPackageId(value) ? value : undefined);
const version =
  (fallback?: string): Reader<string> =>
  (value) =>
    isVersion(value) ? value : value === undefined ? fallback : undefined;

const readManifest = shape<PackageManifest>({
  id: packageId,
  name: (value) => line(PACKAGE_TEXT.name)(value) || undefined,
  version: version(),
  description: (value) => (typeof value === "string" ? cleanText(value, PACKAGE_TEXT.description) : ""),
  author: line(PACKAGE_TEXT.author, ""),
  minimumGameVersion: version("1.0.0"),
  dependencies: listOf(shape<PackageLink>({ id: packageId, version: version("0.0.0") }), PACKAGE_LIMITS.links),
  incompatible: listOf(packageId, PACKAGE_LIMITS.links),
});

/** Negative when `a` is older than `b`. */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  return left.map((part, index) => part - right[index]).find((difference) => difference !== 0) ?? 0;
}

const warn = (issues: ConfigIssue[], message: string) => issues.push({ severity: "warning", path: "", message });

function acceptsValue({ definition }: ParamEntry, value: unknown): value is ParamValue {
  switch (definition.kind) {
    case "number":
      return typeof value === "number" && value >= definition.min && value <= definition.max;
    case "toggle":
      return typeof value === "boolean";
    case "choice":
      return typeof value === "string" && own(definition.options, value) !== undefined;
    default:
      return typeof value === "string" && value.length <= definition.maxLength;
  }
}

function readSettings(raw: unknown, issues: ConfigIssue[]): ContentPackage["settings"] {
  const settings: ContentPackage["settings"] = {};
  if (!isPlainRecord(raw)) return settings;
  for (const path of Object.keys(raw).slice(0, PACKAGE_LIMITS.settings)) {
    const entry = PARAM_BY_PATH.get(path);
    const value = raw[path];
    if (entry?.section === "progression" && acceptsValue(entry, value)) {
      settings[path] = typeof value === "string" ? cleanText(value, 200) : value;
    } else {
      warn(issues, t("The setting {path} was left out: packages can change progression settings within their normal range.", { path: cleanText(path, 60) }));
    }
  }
  return settings;
}

function readScenarios(raw: unknown, issues: ConfigIssue[]): ScenarioDefinition[] {
  const scenarios: ScenarioDefinition[] = [];
  if (!Array.isArray(raw)) return scenarios;
  for (const item of raw.slice(0, PACKAGE_LIMITS.scenarios)) {
    const result = readScenario(item);
    // Together with the package ID this has to stay a valid ID.
    if (result.ok && result.scenario.id.length < PACKAGE_TEXT.id && !scenarios.some((entry) => entry.id === result.scenario.id)) {
      scenarios.push(result.scenario);
      issues.push(...result.issues);
    } else {
      warn(issues, result.ok ? t("A scenario was left out because its ID is too long or used twice.") : result.error);
    }
  }
  return scenarios;
}

/** Read an imported or stored package. Everything returned is a clean copy. */
export function readPackage(raw: unknown): PackageResult {
  const migrated = migrate(raw);
  if (!migrated.ok) return { ok: false, error: t(migrated.error) };
  const { data } = migrated;
  const manifest = readManifest(data.manifest);
  if (!manifest) {
    return {
      ok: false,
      error: t("The manifest needs an ID in lowercase letters, a name, and a version such as 1.0.0."),
    };
  }
  const files = isPlainRecord(data.files) ? data.files : {};
  const paths = Object.keys(files);
  if (paths.length > PACKAGE_LIMITS.files) {
    return { ok: false, error: t("A package can hold at most {count} files.", { count: PACKAGE_LIMITS.files }) };
  }
  const issues: ConfigIssue[] = [];
  const ignored: string[] = [];
  const pack: ContentPackage = { manifest, content: {}, settings: {}, sprites: {}, scenarios: [] };
  const lists = pack.content as Record<string, unknown>;
  const locales: PlainRecord = {};
  for (const path of paths) {
    const value = files[path];
    const list = own(PACKAGE_FILES, path);
    const sprite = SPRITE_FILE.exec(path)?.[1];
    const language = LOCALE_FILE.exec(path)?.[1];
    if (list) {
      const entries = readList(list, value, issues);
      if (entries.length > 0) lists[list] = entries;
    } else if (path === SETTINGS_FILE) pack.settings = readSettings(value, issues);
    else if (path === SCENARIOS_FILE) pack.scenarios = readScenarios(value, issues);
    else if (language) locales[language] = value;
    else if (sprite) {
      const drawing = isSafeId(sprite) ? (readSprite(value, "icon") ?? readSprite(value, "person")) : undefined;
      if (drawing) pack.sprites[sprite] = drawing;
      else warn(issues, t("{file} is not a drawing DinnerBits can read and was left out.", { file: cleanText(path, 80) }));
    } else ignored.push(cleanText(path, 80));
  }
  const tables = readLocales(locales);
  if (Object.keys(tables).length > 0) pack.content.locales = tables;
  if (contentsOf(pack).length === 0) return { ok: false, error: t("This package has no content that DinnerBits understands.") };
  return { ok: true, pack, issues, ignored };
}

export function parsePackageFile(text: string): PackageResult {
  const parsed = parseImportText(text);
  if (!parsed.ok) return { ok: false, error: t(parsed.error) };
  if (parsed.value.format !== PACKAGE_FORMAT) {
    return { ok: false, error: t("This file is not a DinnerBits content package.") };
  }
  return readPackage(parsed.value);
}

export interface FolderFile {
  /** Path including the chosen folder, with forward slashes. */
  path: string;
  text: string;
}

/** Read a package from the text files of a folder. The folder with manifest.json is its root. */
export function parsePackageFolder(entries: readonly FolderFile[], skipped: readonly string[] = []): PackageResult {
  const manifests = entries.filter(({ path }) => /(^|\/)manifest\.json$/.test(path));
  const [first] = manifests.sort((a, b) => a.path.split("/").length - b.path.split("/").length);
  if (!first) return { ok: false, error: t("This folder has no manifest.json.") };
  const root = first.path.slice(0, -"manifest.json".length);
  let manifest: unknown;
  const files: Array<[string, unknown]> = [];
  for (const { path, text } of entries) {
    if (!path.startsWith(root)) continue;
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return { ok: false, error: t("{file} is not valid JSON.", { file: cleanText(path, 80) }) };
    }
    if (path === first.path) manifest = value;
    else files.push([path.slice(root.length), value]);
  }
  // Through the same door as a bundle, so the same limits apply.
  const result = parsePackageFile(
    JSON.stringify({
      format: PACKAGE_FORMAT,
      schemaVersion: isPlainRecord(manifest) ? (manifest.schemaVersion ?? CONFIG_SCHEMA_VERSION) : CONFIG_SCHEMA_VERSION,
      manifest,
      files: Object.fromEntries(files),
    }),
  );
  const others = skipped.filter((path) => path.startsWith(root)).map((path) => cleanText(path.slice(root.length), 80));
  return result.ok ? { ...result, ignored: [...result.ignored, ...others] } : result;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export function packageRecord({ manifest, content, settings, sprites, scenarios }: ContentPackage): PlainRecord {
  const files: PlainRecord = {};
  for (const [path, list] of Object.entries(PACKAGE_FILES)) {
    if (content[list]?.length) files[path] = content[list];
  }
  if (Object.keys(settings).length > 0) files[SETTINGS_FILE] = settings;
  if (scenarios.length > 0) files[SCENARIOS_FILE] = scenarios.map(scenarioRecord);
  for (const [id, drawing] of Object.entries(sprites)) files[`sprites/${id}.json`] = drawing;
  for (const [language, table] of Object.entries(content.locales ?? {})) files[`locales/${language}.json`] = table;
  return { format: PACKAGE_FORMAT, schemaVersion: CONFIG_SCHEMA_VERSION, gameVersion: GAME_VERSION, manifest, files };
}

export const exportPackage = (pack: ContentPackage): string => exportText(packageRecord(pack));

/** Entries that were only switched off say nothing about the content itself. */
const comparable = (entry: unknown) => canonicalJson({ ...(entry as PlainRecord), enabled: true });

/** Everything a set of rules adds to the official game, as a package. */
export function packageFromRules(
  { params, content }: RulesetSnapshot,
  manifest: PackageManifest,
  scenarios: readonly ScenarioDefinition[] = [],
): ContentPackage {
  const pack: ContentPackage = { manifest, content: {}, settings: {}, sprites: {}, scenarios: [...scenarios] };
  // Compared with what a new profile starts from.
  const base = presetById(CLASSIC_PRESET_ID)?.ruleset ?? OFFICIAL_SNAPSHOT;
  for (const list of Object.values(PACKAGE_FILES)) {
    const { idField } = contentType(list);
    const entries = content[list] as unknown as PlainRecord[];
    const official = new Map(
      (base.content[list] as unknown as PlainRecord[]).map((entry) => [entry[idField], comparable(entry)]),
    );
    const fresh = entries.filter((entry) => official.get(entry[idField]) !== comparable(entry));
    if (fresh.length > 0) (pack.content as Record<string, unknown>)[list] = fresh;
  }
  if (Object.keys(content.locales).length > 0) pack.content.locales = content.locales;
  for (const entry of PARAM_ENTRIES) {
    const value = getParam(params, entry);
    if (entry.section === "progression" && value !== getParam(base.params, entry)) pack.settings[entry.path] = value;
  }
  return pack;
}

// ---------------------------------------------------------------------------
// Using packages
// ---------------------------------------------------------------------------

export interface PackageNote extends MergeNote {
  packageId: string;
  /** The package that defined the entry before, or null for the profile itself. */
  over: string | null;
}

export interface AppliedPackages {
  snapshot: RulesetSnapshot;
  used: GameRun["packages"];
  notes: PackageNote[];
}

/** Hand drawings to their owners. Items and people use different sizes, so an ID they share is no problem. */
function withSprites(content: RulesetContent, sprites: ContentPackage["sprites"]): RulesetContent {
  if (Object.keys(sprites).length === 0) return content;
  const drawingOf = (id: string, format: SpriteFormat) => {
    const drawing = own(sprites, id);
    return drawing?.rows.length === SPRITE_FORMATS[format].height ? drawing : undefined;
  };
  const drawPerson = <T extends { id: string }>(entry: T): T => {
    const drawing = drawingOf(entry.id, "person");
    return drawing ? { ...entry, drawing } : entry;
  };
  return {
    ...content,
    ingredients: content.ingredients.map((entry) => {
      const sprite = drawingOf(entry.id, "icon");
      return sprite ? { ...entry, sprite } : entry;
    }),
    customers: content.customers.map(drawPerson),
    employees: content.employees.map(drawPerson),
  };
}

/** Add packages to a set of rules, in load order. Later packages win. */
export function applyPackages(snapshot: RulesetSnapshot, packages: readonly ContentPackage[]): AppliedPackages {
  let { params, content } = snapshot;
  const notes: PackageNote[] = [];
  const owners = new Map<string, string>();
  for (const pack of packages) {
    const { id } = pack.manifest;
    const merged = mergeContent(content, pack.content);
    for (const note of merged.notes) {
      const key = `${note.list}/${note.id}`;
      notes.push({ ...note, packageId: id, over: owners.get(key) ?? null });
      if (note.kind !== "dropped") owners.set(key, id);
    }
    content = withSprites(merged.content, pack.sprites);
    for (const [path, value] of Object.entries(pack.settings)) {
      const entry = PARAM_BY_PATH.get(path);
      if (entry) params = withParam(params, entry, value);
    }
  }
  return {
    snapshot: packages.length > 0 ? { params, content } : snapshot,
    used: packages.map(({ manifest: { id, name, version } }) => ({ id, name, version })),
    notes,
  };
}

export interface InstalledPackage {
  pack: ContentPackage;
  enabled: boolean;
}

/**
 * Why enabled packages cannot be used, by package ID. Packages load in the
 * order of the list, so everything a package needs has to come before it.
 */
export function packageProblems(installed: readonly InstalledPackage[]): Map<string, string[]> {
  const problems = new Map<string, string[]>();
  const byId = new Map(installed.map((entry, index) => [entry.pack.manifest.id, { ...entry, index }]));
  installed.forEach(({ pack: { manifest }, enabled }, index) => {
    if (!enabled) return;
    const found: string[] = [];
    if (compareVersions(manifest.minimumGameVersion, GAME_VERSION) > 0) {
      found.push(t("Needs DinnerBits {version} or newer.", { version: manifest.minimumGameVersion }));
    }
    for (const link of manifest.dependencies) {
      const other = byId.get(link.id);
      if (!other) {
        found.push(t("Needs the package {id} {version}, which is not installed.", { id: link.id, version: link.version }));
        continue;
      }
      const { name, version: present } = other.pack.manifest;
      if (!other.enabled) found.push(t("Needs {name}, which is switched off.", { name }));
      else if (compareVersions(present, link.version) < 0) {
        found.push(t("Needs {name} {version} or newer, but {present} is installed.", { name, version: link.version, present }));
      } else if (other.index > index) found.push(t("Must be loaded after {name}.", { name }));
      else if (problems.has(link.id)) found.push(t("Needs {name}, which cannot be used right now.", { name }));
    }
    for (const other of installed) {
      if (other.pack.manifest.id === manifest.id || !other.enabled) continue;
      if (manifest.incompatible.includes(other.pack.manifest.id) || other.pack.manifest.incompatible.includes(manifest.id)) {
        found.push(t("Does not work together with {name}.", { name: other.pack.manifest.name }));
      }
    }
    if (found.length > 0) problems.set(manifest.id, found);
  });
  return problems;
}

/** Enabled packages without problems, in load order. */
export function usablePackages(installed: readonly InstalledPackage[]): ContentPackage[] {
  const problems = packageProblems(installed);
  return installed.filter(({ enabled, pack }) => enabled && !problems.has(pack.manifest.id)).map(({ pack }) => pack);
}

/** Put every package behind the ones it needs. Otherwise the order stays as it is. */
export function sortPackages(installed: readonly InstalledPackage[]): InstalledPackage[] {
  const ids = new Set(installed.map((entry) => entry.pack.manifest.id));
  const placed = new Set<string>();
  const waiting = [...installed];
  const sorted: InstalledPackage[] = [];
  while (waiting.length > 0) {
    const ready = waiting.findIndex(({ pack }) => pack.manifest.dependencies.every(({ id }) => placed.has(id) || !ids.has(id)));
    // Packages that need each other can never be satisfied; keep them in order.
    const [next] = waiting.splice(Math.max(0, ready), 1);
    placed.add(next.pack.manifest.id);
    sorted.push(next);
  }
  return sorted;
}

/** Switch a package on together with everything it needs, or switch it off alone. */
export function withPackageEnabled(installed: readonly InstalledPackage[], id: string, enabled: boolean): InstalledPackage[] {
  const wanted = new Set([id]);
  if (enabled) {
    const byId = new Map(installed.map(({ pack }) => [pack.manifest.id, pack.manifest]));
    for (const needed of wanted) byId.get(needed)?.dependencies.forEach((link) => wanted.add(link.id));
  }
  const next = installed.map((entry) => (wanted.has(entry.pack.manifest.id) ? { ...entry, enabled } : entry));
  return enabled ? sortPackages(next) : next;
}

/** Entries that two packages define differently. The later one is used. */
export function packageConflicts(packages: readonly ContentPackage[]): string[] {
  const names = new Map(packages.map(({ manifest }) => [manifest.id, manifest.name]));
  const { notes, snapshot } = applyPackages(OFFICIAL_SNAPSHOT, packages);
  return notes
    .filter((note) => note.over !== null)
    .map((note) =>
      t("{list} “{entry}” is defined by {first} and {second}. The version from {second} is used.", {
        list: t(contentType(note.list).singular),
        entry: nameIn(snapshot.content, note),
        first: names.get(note.over ?? "") ?? "",
        second: names.get(note.packageId) ?? "",
      }),
    );
}

function nameIn(content: RulesetContent, { list, id }: Pick<MergeNote, "list" | "id">): string {
  const { idField } = contentType(list);
  const entry = (content[list] as unknown as PlainRecord[]).find((item) => item[idField] === id);
  return entry ? entryTitle(list, entry) : id;
}

const entryTitle = (list: ContentListKey, entry: PlainRecord): string =>
  t(String(entry.name ?? entry.label ?? entry.title ?? entry[contentType(list).idField]));

export interface PackageContents {
  label: string;
  names: string[];
  /** Names of official entries that this package changes. */
  replaces: string[];
}

/** What is inside, for the preview before a package is installed. */
export function contentsOf({ content, settings, sprites, scenarios }: ContentPackage): PackageContents[] {
  const parts: PackageContents[] = [];
  for (const list of Object.values(PACKAGE_FILES)) {
    const entries = content[list] as unknown as PlainRecord[] | undefined;
    if (!entries?.length) continue;
    const { idField, plural } = contentType(list);
    const official = new Set((OFFICIAL_SNAPSHOT.content[list] as unknown as PlainRecord[]).map((entry) => entry[idField]));
    parts.push({
      label: t(plural),
      names: entries.map((entry) => entryTitle(list, entry)),
      replaces: entries.filter((entry) => official.has(entry[idField])).map((entry) => entryTitle(list, entry)),
    });
  }
  const more = (label: string, names: string[]) => {
    if (names.length > 0) parts.push({ label: t(label), names, replaces: [] });
  };
  more("Progression settings", Object.keys(settings).map((path) => t(PARAM_BY_PATH.get(path)?.definition.label ?? path)));
  more("Scenarios", scenarios.map((scenario) => scenario.name));
  const known = [content, OFFICIAL_SNAPSHOT.content].flatMap((source) => [
    ...(source.ingredients ?? []),
    ...(source.customers ?? []),
    ...(source.employees ?? []),
  ]);
  more("Drawings", Object.keys(sprites).map((id) => t(known.find((entry) => entry.id === id)?.name ?? id)));
  more("Translations", Object.entries(content.locales ?? ({} as LocaleTable)).map(([language, table]) => `${language} (${Object.keys(table).length})`));
  return parts;
}

/**
 * Check a package as it would be used: on top of the official game and the
 * other packages it needs.
 */
export function checkPackage(pack: ContentPackage, installed: readonly InstalledPackage[]): ConfigIssue[] {
  const { id } = pack.manifest;
  const others = installed.filter((entry) => entry.pack.manifest.id !== id);
  const together = withPackageEnabled([...others.map((entry) => ({ ...entry, enabled: false })), { pack, enabled: true }], id, true);
  const needed = together.filter((entry) => entry.enabled).map((entry) => entry.pack);
  return validateSnapshot(applyPackages(OFFICIAL_SNAPSHOT, needed).snapshot);
}

// ---------------------------------------------------------------------------
// Scenarios inside packages
// ---------------------------------------------------------------------------

/** Scenario IDs of packages carry the package ID, so they never meet the player's own. */
export const packagedScenarioId = (packageId: string, scenarioId: string) => `${packageId}:${scenarioId}`;
export const isPackagedId = (id: string) => id.includes(":");

/** Scenarios of a package under their combined ID. */
export const scenariosOf = ({ manifest, scenarios }: ContentPackage): ScenarioDefinition[] =>
  scenarios.map((scenario) => ({ ...scenario, id: packagedScenarioId(manifest.id, scenario.id) }));
