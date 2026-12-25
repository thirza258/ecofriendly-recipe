import { OFFICIAL_SNAPSHOT } from "./configDefaults";
import type { RulesetContent, RulesetSnapshot } from "./configTypes";
import { CONTENT_LISTS, NODE_FIELDS, contentType, type FieldDefinition } from "./contentSchema";
import type { PlainRecord } from "./safeData";

function collect(fields: Readonly<Record<string, FieldDefinition>>, entry: PlainRecord, found: Set<string>) {
  for (const [name, field] of Object.entries(fields)) {
    const value = entry[name];
    if (field.kind === "text" && typeof value === "string" && value.trim() !== "") found.add(value);
    if (field.kind === "nodes" && Array.isArray(value)) {
      for (const node of value) collect(NODE_FIELDS, node as PlainRecord, found);
    }
    if (field.kind === "reactions" && typeof value === "object" && value !== null) {
      for (const lines of Object.values(value)) for (const line of lines as string[]) found.add(line);
    }
    if (field.kind === "effects" && Array.isArray(value)) {
      for (const effect of value as Array<{ op: string; value: unknown }>) {
        if (effect.op === "notify" && typeof effect.value === "string" && effect.value) found.add(effect.value);
      }
    }
  }
}

/** Every text a player can read in the content of a game. */
export function contentTexts(content: RulesetContent): Set<string> {
  const found = new Set<string>();
  for (const list of CONTENT_LISTS) {
    const { fields } = contentType(list);
    for (const entry of content[list] as unknown as PlainRecord[]) collect(fields, entry, found);
  }
  return found;
}

let official: Set<string> | null = null;

/** Text the player wrote. Official text already comes with translations. */
export function authoredTexts(rules: RulesetSnapshot): string[] {
  official ??= contentTexts(OFFICIAL_SNAPSHOT.content);
  const known = official;
  return [...contentTexts(rules.content)].filter((text) => !known.has(text));
}
