/**
 * Composable readers for JSON that did not come from this version of the game:
 * imported files, older saves, hand-edited storage.
 *
 * A reader returns a clean copy of what it accepts, or undefined. Copies are
 * built field by field from a fixed shape, so unknown or inherited properties
 * never get through.
 */
import { cleanText, emptyLookup, isPlainRecord, isSafeId, own } from "./safeData";

export type Reader<T> = (value: unknown) => T | undefined;

interface OptionalReader<T> extends Reader<T> {
  optional: true;
}

export const amount =
  (min: number, max: number, fallback?: number): Reader<number> =>
  (value) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(min, Math.min(max, value))
      : fallback;

export const whole =
  (min: number, max: number, fallback?: number): Reader<number> =>
  (value) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(min, Math.min(max, Math.round(value)))
      : fallback;

export const flag =
  (fallback?: boolean): Reader<boolean> =>
  (value) =>
    typeof value === "boolean" ? value : fallback;

export const line =
  (max: number, fallback?: string): Reader<string> =>
  (value) =>
    typeof value === "string" ? cleanText(value, max, true) : fallback;

/** Text written by the game itself, such as timestamps. Never shown raw. */
export const stamp: Reader<string> = (value) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value.slice(0, 40)
    : new Date(0).toISOString();

export const safeId: Reader<string> = (value) => (isSafeId(value) ? value : undefined);

export const oneOf =
  <T extends string | number>(options: readonly T[], fallback?: T): Reader<T> =>
  (value) =>
    options.includes(value as T) ? (value as T) : fallback;

/** An ID that must exist, or an empty string where that is allowed. */
export const known =
  (table: Readonly<Record<string, unknown>>): Reader<string> =>
  (value) =>
    typeof value === "string" && own(table, value) !== undefined ? value : undefined;

export const nullable =
  <T>(reader: Reader<T>): Reader<T | null> =>
  (value) =>
    value === null || value === undefined ? null : (reader(value) ?? null);

/** Mark a field that may be missing. The key is then left out of the copy. */
export function optional<T>(reader: Reader<T>): OptionalReader<T> {
  return Object.assign((value: unknown) => reader(value), { optional: true as const });
}

/** Unreadable items are dropped. `keep` decides which end survives the limit. */
export const listOf =
  <T>(item: Reader<T>, max: number, keep: "first" | "last" = "first"): Reader<T[]> =>
  (value) => {
    if (!Array.isArray(value)) return [];
    const items = keep === "first" ? value.slice(0, max) : value.slice(-max);
    return items.map(item).filter((entry): entry is Awaited<T> => entry !== undefined) as T[];
  };

export const lookupOf =
  <T>(item: Reader<T>, max: number, validKey: (key: string) => boolean = isSafeId): Reader<Record<string, T>> =>
  (value) => {
    const result: Record<string, T> = {};
    if (!isPlainRecord(value)) return result;
    let count = 0;
    for (const key of Object.keys(value)) {
      if (!validKey(key) || key === "__proto__") continue;
      const entry = item(value[key]);
      if (entry === undefined) continue;
      result[key] = entry;
      if (++count >= max) break;
    }
    return result;
  };

type ShapeOf<T> = { [K in keyof T]-?: Reader<Exclude<T[K], undefined>> | Reader<T[K]> };

/** Read an object. Missing required fields without a fallback reject the whole object. */
export const shape =
  <T extends object>(fields: ShapeOf<T>): Reader<T> =>
  (value) => {
    if (!isPlainRecord(value)) return undefined;
    const result: Record<string, unknown> = emptyLookup();
    for (const key of Object.keys(fields) as Array<keyof T & string>) {
      const reader = fields[key] as Reader<unknown>;
      const entry = reader(own(value, key));
      if (entry !== undefined) result[key] = entry;
      else if (!("optional" in reader)) return undefined;
    }
    return { ...result } as T;
  };
