/**
 * Storage for configured games.
 *
 * Every slot is one record holding the frozen rules together with the
 * progress, so the two can never drift apart. Nothing here reads or writes a
 * Story Mode key, and Story Mode's own save path refuses these games.
 */
import type { GameProgress, RunOutcome, ServedRecord } from "../domain/types";
import { freezeSnapshot } from "../domain/configuration/configDefaults";
import { migrate } from "../domain/configuration/configMigration";
import { readSnapshot } from "../domain/configuration/configReader";
import { compileRuleset } from "../domain/configuration/configResolver";
import { CONTENT_LIMITS } from "../domain/configuration/contentSchema";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type GameRun,
} from "../domain/configuration/configTypes";
import { validateSnapshot } from "../domain/configuration/configValidation";
import {
  amount,
  line,
  listOf,
  oneOf,
  safeId,
  shape,
  stamp,
  whole,
} from "../domain/configuration/readers";
import { checksum, exportText, isPlainRecord, parseImportText, type PlainRecord } from "../domain/configuration/safeData";
import { FLAVOR_ORDER } from "../domain/flavors";
import { readProgress } from "../domain/progressReader";
import { uid } from "../domain/rng";
import { readFailures, readObjectives } from "../domain/scenarios";
import { t } from "../i18n";
import { keysWithPrefix, readJson, readText, removeRecord, restoreText, writeJson, writeText } from "./localRecords";

const FORMAT = "dinnerbits-custom-save";
const SAVE_PREFIX = "dinnerbits.custom.save.";
const BACKUP_PREFIX = "dinnerbits.custom.backup.";
const INDEX_KEY = "dinnerbits.custom.index.v1";

export const RUN_SAVE_KEYS = { SAVE_PREFIX, BACKUP_PREFIX, INDEX_KEY } as const;
export const MAX_RUN_SLOTS = 8;

/** "latest" is the running save, "dayStart" the backup from this morning. */
export type RunVersion = "latest" | "dayStart";

export interface RunFile {
  run: GameRun;
  game: GameProgress;
  savedAt: string;
}

export interface RunSummary {
  slotId: string;
  name: string;
  kind: GameRun["kind"];
  profileName: string;
  chefName: string;
  restaurantName: string;
  day: number;
  coins: number;
  level: number;
  stars: number;
  outcome: RunOutcome;
  savedAt: string;
}

export type RunResult = { ok: true; file: RunFile } | { ok: false; error: string };

export const newSlotId = () => uid("slot").replace(/[^a-z0-9_]/gi, "");

// The rules of a run never change between saves, so they are only turned into
// text once. They are the largest part of the record.
const runText = new WeakMap<GameRun, string>();
function serializeRun(run: GameRun): string {
  let text = runText.get(run);
  if (text === undefined) {
    text = JSON.stringify(run);
    runText.set(run, text);
  }
  return text;
}

/**
 * The log of served dishes is most of a long game, and most of that is the
 * names of its fields. Dishes are stored as rows in this order, which halves
 * the save. New fields may only be added at the end.
 */
const LOG_FIELDS = [
  "id",
  "day",
  "customerId",
  "customerName",
  "archetypeId",
  "riddle",
  "target",
  "ingredients",
  "flavors",
  "score",
  "grade",
  "coins",
  "feedback",
  "timeTakenMinutes",
  "patienceRemaining",
  "patienceMax",
  "perfect",
  "quality",
  "synergies",
  "conflicts",
  "sustainable",
  "servedAtMinute",
] as const satisfies ReadonlyArray<keyof ServedRecord>;
const RANGE_FIELDS = ["min", "max", "weight"] as const;
const PART_FIELDS = ["ingredientId", "name", "quantity", "freshness"] as const;

const packRow = <T, K extends keyof T>(value: T, fields: readonly K[]): Array<T[K]> => fields.map((field) => value[field]);

/** Undo packRow. Anything that is not a row is passed on for the reader to judge. */
const unpackRow = (value: unknown, fields: readonly string[], inner?: (field: string, item: unknown) => unknown): unknown =>
  Array.isArray(value)
    ? Object.fromEntries(fields.map((field, index) => [field, inner ? inner(field, value[index]) : value[index]]))
    : value;

function packDish(record: ServedRecord): unknown[] {
  return LOG_FIELDS.map((field) => {
    if (field === "target") return FLAVOR_ORDER.map((key) => packRow(record.target[key], RANGE_FIELDS));
    if (field === "flavors") return packRow(record.flavors, FLAVOR_ORDER);
    if (field === "ingredients") return record.ingredients.map((part) => packRow(part, PART_FIELDS));
    return record[field];
  });
}

const unpackDish = (row: unknown): unknown =>
  unpackRow(row, LOG_FIELDS, (field, item) => {
    if (field === "target") return unpackRow(item, FLAVOR_ORDER, (_, range) => unpackRow(range, RANGE_FIELDS));
    if (field === "flavors") return unpackRow(item, FLAVOR_ORDER);
    if (field === "ingredients") return Array.isArray(item) ? item.map((part) => unpackRow(part, PART_FIELDS)) : item;
    return item;
  });

function serialize(run: GameRun, game: GameProgress, savedAt: string): string {
  const stored = { ...game, servedLog: game.servedLog.map(packDish), lastSavedAt: savedAt };
  return (
    `{"format":"${FORMAT}","schemaVersion":${CONFIG_SCHEMA_VERSION},"gameVersion":"${GAME_VERSION}",` +
    `"savedAt":"${savedAt}","run":${serializeRun(run)},"game":${JSON.stringify(stored)}}`
  );
}

/** When a stored record was written. It is near the start, so nothing has to be parsed. */
const writtenAt = (text: string): string => /"savedAt":"([^"]{1,40})"/.exec(text.slice(0, 300))?.[1] ?? "";

function summarize({ run, game, savedAt }: RunFile): RunSummary {
  return {
    slotId: run.slotId,
    name: run.name,
    kind: run.kind,
    profileName: run.profileName,
    chefName: game.chefName,
    restaurantName: game.restaurantName,
    day: game.day,
    coins: game.coins,
    level: game.level,
    stars: game.stars,
    outcome: game.ext?.outcome ?? "playing",
    savedAt,
  };
}

const summaryReader = shape<RunSummary>({
  slotId: safeId,
  name: line(60, ""),
  kind: oneOf(["profile", "scenario"] as const, "profile"),
  profileName: line(60, ""),
  chefName: line(40, ""),
  restaurantName: line(60, ""),
  day: whole(1, 1e6, 1),
  coins: amount(-1e9, 1e9, 0),
  level: whole(1, 8, 1),
  stars: whole(1, 5, 1),
  outcome: oneOf(["playing", "won", "lost", "endless"] as const, "playing"),
  savedAt: stamp,
});

function readIndex(): RunSummary[] {
  return listOf(summaryReader, 100)(readJson(INDEX_KEY)) ?? [];
}

/** Saved games, newest first. The records themselves are the source of truth. */
export function listRuns(): RunSummary[] {
  const slots = keysWithPrefix(SAVE_PREFIX).map((key) => key.slice(SAVE_PREFIX.length));
  const index = new Map(readIndex().map((entry) => [entry.slotId, entry]));
  const runs: RunSummary[] = [];
  for (const slotId of slots) {
    const known = index.get(slotId);
    if (known && known.savedAt === writtenAt(readText(SAVE_PREFIX + slotId) ?? "")) {
      runs.push(known);
      continue;
    }
    const loaded = loadRun(slotId);
    runs.push(
      loaded.ok
        ? summarize(loaded.file)
        : // A damaged record stays listed, so its backup can still be tried.
          (known ?? {
            slotId,
            name: t("Damaged save"),
            kind: "profile",
            profileName: "",
            chefName: "",
            restaurantName: "",
            day: 1,
            coins: 0,
            level: 1,
            stars: 1,
            outcome: "playing",
            savedAt: new Date(0).toISOString(),
          }),
    );
  }
  return runs.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function hasFreeRunSlot(): boolean {
  return keysWithPrefix(SAVE_PREFIX).length < MAX_RUN_SLOTS;
}

export function hasBackup(slotId: string): boolean {
  return readText(BACKUP_PREFIX + slotId) !== null;
}

/**
 * The stored record of each slot as this tab last read or wrote it. A record
 * with another time was written by a second tab. The day is null when the
 * record could not be read.
 */
const lastSeen = new Map<string, { savedAt: string; day: number | null }>();

export function saveRun(
  run: GameRun,
  game: GameProgress,
): { ok: true; savedAt: string; error?: undefined } | { ok: false; error: string; savedAt?: undefined } {
  if (!game.ext) return { ok: false, error: t("This is not a custom game.") };
  const key = SAVE_PREFIX + run.slotId;
  const backupKey = BACKUP_PREFIX + run.slotId;
  const previous = readText(key);
  const seen = lastSeen.get(run.slotId);
  if (previous !== null && seen && writtenAt(previous) !== seen.savedAt) {
    return {
      ok: false,
      error: t("This game has a newer save from another tab. To protect it, nothing was saved here. Continue there, or open the game again."),
    };
  }
  if (previous === null && !hasFreeRunSlot()) {
    return {
      ok: false,
      error: t("All {count} custom save slots are in use. Delete one first.", { count: MAX_RUN_SLOTS }),
    };
  }
  // Keep the last record of another day as a recovery point. Usually that is the
  // day before. After going back to the backup it is the save that was left.
  if (previous !== null && seen && seen.day !== null && seen.day !== game.day) writeText(backupKey, previous);
  const savedAt = new Date().toISOString();
  const text = serialize(run, game, savedAt);
  let written = writeText(key, text);
  if (!written.ok) {
    // The live save matters more than its backup.
    const backup = readText(backupKey);
    removeRecord(backupKey);
    written = writeText(key, text);
    if (!written.ok) restoreText(backupKey, backup);
  }
  if (!written.ok) return written;
  lastSeen.set(run.slotId, { savedAt, day: game.day });
  const summary = summarize({ run, game, savedAt });
  writeJson(INDEX_KEY, [summary, ...readIndex().filter((entry) => entry.slotId !== run.slotId)]);
  return { ok: true, savedAt };
}

const runReader = shape<Omit<GameRun, "snapshot">>({
  slotId: safeId,
  name: line(60, "Custom game"),
  kind: oneOf(["profile", "scenario"] as const, "profile"),
  profileId: line(80, ""),
  profileName: line(60, ""),
  checksum: line(40, ""),
  seedMode: oneOf(["random", "fixed", "daily"] as const, "random"),
  objectives: readObjectives,
  winMode: oneOf(["all", "any"] as const, "all"),
  failures: readFailures,
  packages: listOf(
    shape<GameRun["packages"][number]>({ id: safeId, name: line(60, ""), version: line(20, "") }),
    40,
  ),
  createdAt: stamp,
});

function readFile(raw: PlainRecord, trusted: boolean): RunResult {
  const migrated = migrate(raw);
  if (!migrated.ok) return { ok: false, error: t(migrated.error) };
  const { data } = migrated;
  const meta = runReader(data.run);
  const issues: ConfigIssue[] = [];
  const snapshot = isPlainRecord(data.run)
    ? readSnapshot(data.run.snapshot, issues, CONTENT_LIMITS.retiredEntries)
    : null;
  if (!meta || !snapshot) return { ok: false, error: t("This save file is damaged or incomplete.") };
  // A record this browser wrote was valid when the game started. A file from
  // elsewhere has to prove it before the engine runs on its rules.
  if (!trusted) {
    const error = validateSnapshot(snapshot).find((issue) => issue.severity === "error");
    if (error) {
      return { ok: false, error: t("The rules in this save are not valid: {problem}", { problem: error.message }) };
    }
  }
  const run: GameRun = { ...meta, snapshot: freezeSnapshot(snapshot) };
  run.checksum = checksum(snapshot);
  const stored = data.game;
  if (isPlainRecord(stored) && Array.isArray(stored.servedLog)) stored.servedLog = stored.servedLog.slice(-250).map(unpackDish);
  const game = readProgress(stored, compileRuleset(run.snapshot));
  if (!game) return { ok: false, error: t("This save file is damaged or incomplete.") };
  return { ok: true, file: { run, game, savedAt: stamp(data.savedAt) as string } };
}

export function loadRun(slotId: string, version: RunVersion = "latest"): RunResult {
  const latest = readJson(SAVE_PREFIX + slotId);
  const day = isPlainRecord(latest) && isPlainRecord(latest.game) ? latest.game.day : null;
  lastSeen.set(slotId, {
    savedAt: writtenAt(readText(SAVE_PREFIX + slotId) ?? ""),
    day: typeof day === "number" ? day : null,
  });
  const raw = version === "latest" ? latest : readJson(BACKUP_PREFIX + slotId);
  if (!isPlainRecord(raw)) {
    return {
      ok: false,
      error: hasBackup(slotId)
        ? t("This save cannot be read. Try its backup from this morning.")
        : t("This save file is damaged or incomplete."),
    };
  }
  const result = readFile(raw, true);
  // The slot decides where the game is saved, whatever the record says.
  if (result.ok) result.file.run.slotId = slotId;
  return result;
}

export function deleteRun(slotId: string): void {
  removeRecord(SAVE_PREFIX + slotId);
  removeRecord(BACKUP_PREFIX + slotId);
  lastSeen.delete(slotId);
  writeJson(INDEX_KEY, readIndex().filter((entry) => entry.slotId !== slotId));
}

export function exportRun(run: GameRun, game: GameProgress): string {
  return exportText(JSON.parse(serialize(run, game, new Date().toISOString())));
}

/**
 * Read an exported custom game into a new slot. Returns null when the text is
 * something else, so the caller can try the Story Mode format.
 */
export function importRun(raw: string): RunResult | null {
  if (!raw.includes(FORMAT)) return null;
  const parsed = parseImportText(raw);
  if (!parsed.ok) return { ok: false, error: t(parsed.error) };
  if (parsed.value.format !== FORMAT) return null;
  const result = readFile(parsed.value, false);
  if (!result.ok) return result;
  if (!hasFreeRunSlot()) {
    return {
      ok: false,
      error: t("All {count} custom save slots are in use. Delete one first.", { count: MAX_RUN_SLOTS }),
    };
  }
  result.file.run.slotId = newSlotId();
  return result;
}

