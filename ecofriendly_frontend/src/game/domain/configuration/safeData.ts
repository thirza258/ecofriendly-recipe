/**
 * Helpers for handling data that came from outside the game.
 *
 * Imported JSON is never spread, assigned, or indexed blindly. Values are read
 * one own property at a time and copied into fresh objects, which rules out
 * prototype pollution and hidden extra fields.
 */

export type PlainRecord = Record<string, unknown>;

export function isPlainRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Read an own property only, so "constructor" and friends never resolve. */
export function own<T>(record: Readonly<Record<string, T>> | null | undefined, key: string): T | undefined {
  return record != null && Object.prototype.hasOwnProperty.call(record, key)
    ? record[key]
    : undefined;
}

/** A lookup table without a prototype. */
export function emptyLookup<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

export function indexBy<T>(items: readonly T[], key: (item: T) => string): Record<string, T> {
  const lookup = emptyLookup<T>();
  for (const item of items) lookup[key(item)] = item;
  return lookup;
}

/** Every name a plain object already answers to, such as "constructor" or "toString". */
const RESERVED_IDS = new Set(
  [...Object.getOwnPropertyNames(Object.prototype), "prototype"].map((name) => name.toLowerCase()),
);
const ID_PATTERN = /^[a-z0-9][a-z0-9_:.-]{0,79}$/i;

export function isSafeId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value) && !RESERVED_IDS.has(value.toLowerCase());
}

/** Control characters, and the invisible marks used to disguise or reorder text. */
// eslint-disable-next-line no-control-regex
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
/** Joiners shape Hindi letters and combined emoji, so they stay between two visible characters. */
const JOINERS = /[\u200c\u200d]+/g;
const LOOSE_END = /[\s\u200c\u200d]+$/;

/**
 * Clean user-written text for display. React escapes markup when rendering, so
 * the job here is removing hidden characters and bounding the length. Clean
 * text stays the same when it is cleaned again.
 */
export function cleanText(value: string, maxLength: number, multiline = false): string {
  const visible = value
    .replace(HIDDEN_CHARACTERS, "")
    .replace(JOINERS, (run, at: number, text: string) =>
      /\S/.test(text[at - 1] ?? " ") && /\S/.test(text[at + run.length] ?? " ") ? run[0] : "",
    );
  const spaced = multiline ? visible.replace(/\n{3,}/g, "\n\n") : visible.replace(/\s+/g, " ");
  return [...spaced.trim()].slice(0, maxLength).join("").replace(LOOSE_END, "");
}

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** JSON with sorted keys, so equal data always produces equal text. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item ?? null)).join(",")}]`;
  if (isPlainRecord(value)) {
    const parts: string[] = [];
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) parts.push(`${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    }
    return `{${parts.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * 64-bit FNV-1a style checksum of the canonical JSON. It detects damaged or
 * edited files; it is not a signature and proves nothing about the author.
 */
export function checksum(value: unknown): string {
  const text = canonicalJson(value);
  let a = 0x811c9dc5;
  let b = 0xcbf29ce4;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ (code + i), 0x01000197);
  }
  return `${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}`;
}

/** Size of a string in UTF-8 bytes, without allocating a copy. */
export function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export const IMPORT_LIMITS = {
  /** Largest file any import accepts, checked before parsing. About as much as a browser can store. */
  bytes: 5_000_000,
  /** Deepest nesting accepted after parsing. */
  depth: 12,
  /** Most values accepted in one file. The official rules have about 3,000. */
  nodes: 400_000,
} as const;

/** Reject files that are too deep or too large to handle comfortably. */
export function withinComplexityLimits(value: unknown): boolean {
  let nodes = 0;
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop() as { value: unknown; depth: number };
    if (++nodes > IMPORT_LIMITS.nodes || current.depth > IMPORT_LIMITS.depth) return false;
    if (typeof current.value === "object" && current.value !== null) {
      for (const child of Object.values(current.value)) {
        stack.push({ value: child, depth: current.depth + 1 });
      }
    }
  }
  return true;
}

/** Largest text that is still written with line breaks. */
const READABLE_LENGTH = 400_000;

/** Text of an exported file: easy to read while it is small, compact when it is not. */
export function exportText(value: unknown): string {
  const compact = JSON.stringify(value);
  return compact.length > READABLE_LENGTH ? compact : JSON.stringify(value, null, 1);
}

export type ParseResult = { ok: true; value: PlainRecord } | { ok: false; error: string };

export function parseImportText(raw: string): ParseResult {
  if (byteLength(raw) > IMPORT_LIMITS.bytes) {
    return { ok: false, error: "This file is larger than the 5 MB limit." };
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Could not read that file as JSON." };
  }
  if (!isPlainRecord(value)) return { ok: false, error: "This file does not contain DinnerBits data." };
  if (!withinComplexityLimits(value)) {
    return { ok: false, error: "This file is too complex to import safely." };
  }
  return { ok: true, value };
}
