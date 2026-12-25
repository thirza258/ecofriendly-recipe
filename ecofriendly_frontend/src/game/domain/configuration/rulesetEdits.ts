/** Edits to a ruleset. Each returns the same object when nothing changes. */
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import type { ContentEntry } from "./configReader";
import { LIST_SECTIONS } from "./configDiff";
import { idFieldOf, type ContentListKey } from "./contentSchema";
import { PARAM_BY_PATH, PARAM_ENTRIES, getParam, withParam, type ParamValue, type SectionId } from "./paramRegistry";
import { canonicalJson, type PlainRecord } from "./safeData";

export function withValue(rules: RulesetSnapshot, path: string, value: ParamValue): RulesetSnapshot {
  const entry = PARAM_BY_PATH.get(path);
  if (!entry || getParam(rules.params, entry) === value) return rules;
  return { ...rules, params: withParam(rules.params, entry, value) };
}

/** Same content, even when it is another object. */
export const sameData = (a: unknown, b: unknown): boolean => a === b || canonicalJson(a ?? null) === canonicalJson(b ?? null);

export function withContent(rules: RulesetSnapshot, content: Partial<RulesetContent>): RulesetSnapshot {
  const changed = (Object.keys(content) as Array<keyof RulesetContent>).some((key) => !sameData(content[key], rules.content[key]));
  return changed ? { ...rules, content: { ...rules.content, ...content } } : rules;
}

/** Replace the entry with the same ID in place, or add it at the end. */
export function withEntry<L extends ContentListKey>(
  rules: RulesetSnapshot,
  list: L,
  entry: ContentEntry<L>,
): RulesetSnapshot {
  const key = idFieldOf(list);
  const entries = rules.content[list] as unknown as PlainRecord[];
  const index = entries.findIndex((item) => item[key] === (entry as unknown as PlainRecord)[key]);
  if (index >= 0 && sameData(entries[index], entry)) return rules;
  const next: unknown[] = [...entries];
  if (index < 0) next.push(entry);
  else next[index] = entry;
  return { ...rules, content: { ...rules.content, [list]: next } };
}

export function withoutEntry(rules: RulesetSnapshot, list: ContentListKey, id: string): RulesetSnapshot {
  const key = idFieldOf(list);
  const entries = rules.content[list] as unknown as PlainRecord[];
  const next = entries.filter((item) => item[key] !== id);
  return next.length === entries.length ? rules : { ...rules, content: { ...rules.content, [list]: next } };
}

/** Every setting and list a Studio section edits, back to the original. */
export function withSectionReset(
  rules: RulesetSnapshot,
  original: RulesetSnapshot,
  section: SectionId,
): RulesetSnapshot {
  let { params } = rules;
  for (const entry of PARAM_ENTRIES) {
    const value = getParam(original.params, entry);
    if (entry.section === section && getParam(params, entry) !== value) params = withParam(params, entry, value);
  }
  const changed: Partial<Record<keyof RulesetContent, unknown>> = {};
  for (const [name, owner] of Object.entries(LIST_SECTIONS)) {
    const key = name as keyof RulesetContent;
    if (owner === section && rules.content[key] !== original.content[key]) changed[key] = original.content[key];
  }
  const content = Object.keys(changed).length > 0 ? { ...rules.content, ...(changed as Partial<RulesetContent>) } : rules.content;
  return params === rules.params && content === rules.content ? rules : { params, content };
}
