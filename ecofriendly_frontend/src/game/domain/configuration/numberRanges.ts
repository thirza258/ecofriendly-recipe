/**
 * Rules for previews: the same, with every number inside its range.
 *
 * The editors keep a number that is out of range, so the player can see and
 * fix it. Until then nothing may calculate with it, because a file could ask
 * for a billion cooking stations.
 */
import type { ContentEntry } from "./configReader";
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import {
  CONTENT_LISTS,
  NODE_FIELDS,
  SKILL_FIELDS,
  contentType,
  type ContentListKey,
  type FieldDefinition,
} from "./contentSchema";
import { PARAM_BY_PATH } from "./paramRegistry";
import { own, type PlainRecord } from "./safeData";

interface Range {
  min: number;
  max: number;
  step?: number;
}

function fit(value: unknown, { min, max, step = 0.01 }: Range): unknown {
  if (typeof value !== "number") return value;
  const inside = Number.isNaN(value) ? min : Math.max(min, Math.min(max, value));
  return Number.isInteger(step) ? Math.round(inside) : inside;
}

/** A copy with the changed values, or the same object when none changed. */
function mapValues<T extends object>(record: T, change: (value: unknown, key: string) => unknown): T {
  let copy: PlainRecord | null = null;
  for (const [key, value] of Object.entries(record)) {
    const next = change(value, key);
    if (next !== value) (copy ??= { ...record } as PlainRecord)[key] = next;
  }
  return (copy ?? record) as T;
}

function mapItems<T>(items: readonly T[], change: (item: T) => T): readonly T[] {
  const next = items.map(change);
  return next.some((item, index) => item !== items[index]) ? next : items;
}

function fitField(field: FieldDefinition | undefined, value: unknown): unknown {
  if (!field || typeof value !== "object" || value === null) {
    return field?.kind === "number" ? fit(value, field) : value;
  }
  switch (field.kind) {
    case "flavors":
    case "someFlavors":
      return mapValues(value, (amount) => fit(amount, field));
    case "ranges":
      return mapValues(value, (range) => mapValues(range as object, (bound) => fit(bound, { min: 0, max: 5 })));
    case "skills":
      return mapValues(value, (amount, key) => fitField(own<FieldDefinition>(SKILL_FIELDS, key), amount));
    case "weatherWeights":
      return mapValues(value, (weight) => fit(weight, { min: 0, max: 100 }));
    case "nodes":
      return mapItems(value as PlainRecord[], (node) => fitEntry(NODE_FIELDS, node));
    default:
      return value;
  }
}

const fitEntry = (fields: Readonly<Record<string, FieldDefinition>>, entry: PlainRecord): PlainRecord =>
  mapValues(entry, (value, key) => fitField(own(fields, key), value));

/** One entry of a list with every number inside its range, for content that is stored outside the rules. */
export const entryWithinRanges = <L extends ContentListKey>(list: L, entry: ContentEntry<L>): ContentEntry<L> =>
  fitEntry(contentType(list).fields, entry as unknown as PlainRecord) as unknown as ContentEntry<L>;

const fitted = new WeakMap<RulesetSnapshot, RulesetSnapshot>();

export function withinRanges(snapshot: RulesetSnapshot): RulesetSnapshot {
  const known = fitted.get(snapshot);
  if (known) return known;
  const params = mapValues(snapshot.params, (group, name) =>
    mapValues(group as object, (value, key) => {
      const definition = PARAM_BY_PATH.get(`${name}.${key}`)?.definition;
      return definition?.kind === "number" ? fit(value, definition) : value;
    }),
  );
  const lists: ReadonlySet<string> = new Set(CONTENT_LISTS);
  const content = mapValues(snapshot.content, (value, key) => {
    if (lists.has(key)) {
      const { fields } = contentType(key as (typeof CONTENT_LISTS)[number]);
      return mapItems(value as PlainRecord[], (entry) => fitEntry(fields, entry));
    }
    if (key !== "start") return value;
    const start = value as RulesetContent["start"];
    const level = (amount: unknown) => fit(amount, { min: 0, max: 10, step: 1 });
    return mapValues(start, (part, name) =>
      name === "stock"
        ? mapItems(part as PlainRecord[], (item) =>
            mapValues(item, (amount) => fit(amount, { min: 0, max: 500, step: 1 })),
          )
        : mapValues(part as object, level),
    );
  });
  const result = params === snapshot.params && content === snapshot.content ? snapshot : { params, content };
  fitted.set(snapshot, result);
  return result;
}
