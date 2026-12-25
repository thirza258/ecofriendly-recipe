/** Combines authored content from several sources without touching the originals. */
import type { LocaleTable, RulesetContent } from "./configTypes";
import { CONTENT_LIMITS, CONTENT_LISTS, contentType, type ContentListKey } from "./contentSchema";
import type { PlainRecord } from "./safeData";

export interface MergeNote {
  list: ContentListKey;
  id: string;
  /** "replaced" took over an existing entry, "dropped" did not fit the list. */
  kind: "added" | "replaced" | "dropped";
}

export interface MergedContent {
  content: RulesetContent;
  notes: MergeNote[];
}

function mergeLocales(base: LocaleTable, extra: LocaleTable): LocaleTable {
  const merged: LocaleTable = { ...base };
  for (const [language, table] of Object.entries(extra) as Array<[keyof LocaleTable, Record<string, string>]>) {
    const entries = { ...merged[language], ...table };
    const keys = Object.keys(entries);
    merged[language] =
      keys.length <= CONTENT_LIMITS.localeEntries
        ? entries
        : Object.fromEntries(keys.slice(-CONTENT_LIMITS.localeEntries).map((key) => [key, entries[key]]));
  }
  return merged;
}

/**
 * Add `extra` on top of `base`. An entry with a known ID replaces the earlier
 * one in place, so the order guests and events are drawn in stays the same.
 */
export function mergeContent(base: RulesetContent, extra: Partial<RulesetContent>): MergedContent {
  const notes: MergeNote[] = [];
  const content = { ...base } as unknown as Record<ContentListKey, unknown>;
  for (const list of CONTENT_LISTS) {
    const additions = extra[list] as unknown as PlainRecord[] | undefined;
    if (!additions?.length) continue;
    const type = contentType(list);
    const entries = [...(base[list] as unknown as PlainRecord[])];
    const places = new Map(entries.map((entry, index) => [String(entry[type.idField]), index]));
    for (const entry of additions) {
      const id = String(entry[type.idField]);
      const place = places.get(id);
      if (place !== undefined) {
        entries[place] = entry;
        notes.push({ list, id, kind: "replaced" });
      } else if (entries.length < type.max && !type.fixed) {
        places.set(id, entries.length);
        entries.push(entry);
        notes.push({ list, id, kind: "added" });
      } else notes.push({ list, id, kind: "dropped" });
    }
    content[list] = entries;
  }
  return {
    content: {
      ...(content as unknown as RulesetContent),
      start: extra.start ?? base.start,
      locales: extra.locales ? mergeLocales(base.locales, extra.locales) : base.locales,
    },
    notes,
  };
}

/** Switch off every entry of a list that is not named. Nothing is removed. */
export function onlyEntries<L extends "ingredients" | "customers" | "events">(
  content: RulesetContent,
  list: L,
  ids: readonly string[],
): RulesetContent {
  const keep = new Set(ids);
  const entries = content[list] as unknown as Array<{ id: string; enabled?: boolean }>;
  return {
    ...content,
    [list]: entries.map((entry) => (keep.has(entry.id) ? entry : { ...entry, enabled: false })),
  };
}
