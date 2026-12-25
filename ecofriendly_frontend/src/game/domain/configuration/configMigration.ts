/**
 * Versioned migrations for stored and imported configuration data.
 *
 * Data written by an older version of the game is upgraded one schema version
 * at a time before it is read. Data from a newer version is refused: guessing
 * at unknown rules could silently change how a profile plays.
 */
import { CONFIG_SCHEMA_VERSION } from "./configTypes";
import { isPlainRecord, type PlainRecord } from "./safeData";

export type Migration = (data: PlainRecord) => PlainRecord;

/**
 * Keyed by the version a step upgrades from. When CONFIG_SCHEMA_VERSION goes
 * from 1 to 2, add `1: (data) => ...` here and a test with a version 1 file.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type MigrationResult =
  | { ok: true; data: PlainRecord; migratedFrom: number | null }
  | { ok: false; error: string };

export function migrate(
  raw: unknown,
  steps: Readonly<Record<number, Migration>> = MIGRATIONS,
  current: number = CONFIG_SCHEMA_VERSION,
): MigrationResult {
  if (!isPlainRecord(raw)) return { ok: false, error: "This file does not contain DinnerBits data." };
  const version = raw.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: "This file has no valid schema version." };
  }
  if (version > current) {
    return { ok: false, error: "This file was made with a newer version of DinnerBits." };
  }
  let data = raw;
  for (let step = version; step < current; step++) {
    const upgrade = steps[step];
    if (!upgrade) {
      return { ok: false, error: `Files with schema version ${version} are no longer supported.` };
    }
    data = { ...upgrade(data), schemaVersion: step + 1 };
  }
  return { ok: true, data, migratedFrom: version === current ? null : version };
}
