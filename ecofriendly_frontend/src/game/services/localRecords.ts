/**
 * Small wrapper around localStorage for everything except Story Mode.
 *
 * `setItem` replaces a value completely or not at all, so a write that fails
 * because storage is full leaves the previous version intact. Callers get a
 * result instead of an exception and decide what to tell the player.
 */
import { t } from "../i18n";

export type WriteResult = { ok: true } | { ok: false; error: string };

export function readText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readJson(key: string): unknown {
  const text = readText(key);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Story Mode shares this storage. Its two records together stay below this
 * size, and custom content always leaves enough room for them.
 */
const STORY_ROOM = 640_000;
const STORY_KEYS = ["dinnerbits.save.auto.v1", "dinnerbits.save.backup.v1"];
const PROBE_KEY = "dinnerbits.probe";

function leavesStoryRoom(sample: string): boolean {
  const used = STORY_KEYS.reduce((sum, key) => sum + (readText(key)?.length ?? 0), 0);
  const missing = STORY_ROOM - used;
  if (missing <= 0 || sample === "") return true;
  // Browsers do not say how much room is left, so try it. Real text is used
  // instead of blanks, because some of them store text compressed.
  try {
    localStorage.setItem(PROBE_KEY, sample.repeat(Math.ceil(missing / sample.length)).slice(0, missing));
    return true;
  } catch {
    return false;
  } finally {
    removeRecord(PROBE_KEY);
  }
}

/** Put back a record that was stored a moment ago. */
export function restoreText(key: string, text: string | null): void {
  if (text === null) {
    removeRecord(key);
    return;
  }
  try {
    localStorage.setItem(key, text);
  } catch {
    // It fitted before, so this only happens when another tab took the room.
  }
}

function tryToWrite(key: string, text: string): boolean {
  const previous = readText(key);
  try {
    localStorage.setItem(key, text);
    if (text.length <= (previous?.length ?? 0) || leavesStoryRoom(text)) return true;
    restoreText(key, previous);
  } catch {
    // Storage is full or switched off. The previous record is untouched.
  }
  return false;
}

/** Earlier versions of profiles, one list per profile with the newest first. */
export const VERSIONS_PREFIX = "dinnerbits.config.history.";

/**
 * Earlier versions of profiles are the first thing to give up when storage is
 * full, because games and profiles in use matter more. They go one at a time,
 * from the profile that has the most of them, until every list is down to
 * `keep`. If that does not help, all of them are put back.
 */
function makeRoom(isEnough: () => boolean, keep: number): boolean {
  const lists = keysWithPrefix(VERSIONS_PREFIX).flatMap((key) => {
    const versions = readJson(key);
    return Array.isArray(versions) ? [{ key, text: readText(key), versions: versions as Array<{ savedAt?: unknown }> }] : [];
  });
  const oldest = ({ versions }: (typeof lists)[number]) => String(versions[versions.length - 1]?.savedAt ?? "");
  for (;;) {
    lists.sort((a, b) => b.versions.length - a.versions.length || oldest(a).localeCompare(oldest(b)));
    const longest = lists[0];
    if (!longest || longest.versions.length <= keep) break;
    longest.versions.pop();
    if (longest.versions.length === 0) removeRecord(longest.key);
    else restoreText(longest.key, JSON.stringify(longest.versions));
    if (isEnough()) return true;
  }
  for (const { key, text } of lists) restoreText(key, text);
  return false;
}

const storageFull = (): WriteResult => ({
  ok: false,
  error: t("Browser storage is full. Export or delete old saves and profiles, then try again."),
});

/** With `keep`, only profiles that have more earlier versions than that give some up. */
export function writeText(key: string, text: string, keep = 0): WriteResult {
  const write = () => tryToWrite(key, text);
  return write() || makeRoom(write, keep) ? { ok: true } : storageFull();
}

/** Change records that belong together: all of them, or none if there is no room. `null` removes one. */
export function writeTogether(changes: Readonly<Record<string, string | null>>): WriteResult {
  const write = () => {
    const before = Object.keys(changes).map((key) => [key, readText(key)] as const);
    try {
      // What goes away makes room. The others are replaced in one step each,
      // because another tab may look at any moment.
      for (const [key, text] of Object.entries(changes)) if (text === null) localStorage.removeItem(key);
      for (const [key, text] of Object.entries(changes)) if (text !== null) localStorage.setItem(key, text);
      return true;
    } catch {
      for (const [key] of before) removeRecord(key);
      for (const [key, text] of before) restoreText(key, text);
      return false;
    }
  };
  return write() || makeRoom(write, 0) ? { ok: true } : storageFull();
}

export function writeJson(key: string, value: unknown, keep?: number): WriteResult {
  return writeText(key, JSON.stringify(value), keep);
}

export function removeRecord(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is unavailable, so there is nothing to remove.
  }
}

export function keysWithPrefix(prefix: string): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys;
}
