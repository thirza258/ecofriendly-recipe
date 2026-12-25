import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import "../support/browserEnv";
import { busySnapshot, changedField } from "../support/busyRules";
import { fingerprint } from "../support/fingerprint";
import { INTERFACE_ONLY, baseOf } from "../support/knobs";
import {
  CONTENT_LISTS,
  contentType,
  idFieldOf,
  type ContentListKey,
  type FieldDefinition,
} from "../../src/game/domain/configuration/contentSchema";
import type { RulesetSnapshot } from "../../src/game/domain/configuration/configTypes";
import type { ParamOverrides } from "../../src/game/domain/configuration/paramRegistry";

const SOURCE = fileURLToPath(new URL("../../src/game", import.meta.url));

function interfaceSource(): string {
  const files = ["components", "screens", "stores", "sprites", "hooks"].flatMap((folder) =>
    (readdirSync(`${SOURCE}/${folder}`, { recursive: true }) as string[])
      .filter((name) => /\.tsx?$/.test(name))
      .map((name) => `${SOURCE}/${folder}/${name}`),
  );
  return files.map((file) => readFileSync(file, "utf8")).join("\n");
}

/** Fields that only change what the player sees or reads. */
const DISPLAY_ONLY: Partial<Record<ContentListKey, readonly string[]>> = {
  flavors: ["description", "color", "icon", "category", "visible"],
  categories: ["label", "description", "icon", "color"],
  ingredients: ["description", "note", "origin", "shape", "colors", "sprite"],
  collections: ["name", "description", "ingredients"],
  customers: ["title", "description", "sprite", "drawing", "accent", "outfit", "quote", "customDialogue"],
  traits: ["name", "description"],
  synergies: ["description", "rarity", "hidden"],
  conflicts: ["description", "trigger"],
  rules: ["name", "description"],
  events: ["description", "hint", "icon", "accent", "effect"],
  upgrades: ["name", "description", "effectText", "icon"],
  employees: ["name", "role", "description", "ability", "sprite", "drawing", "accent", "outfit"],
  achievements: ["name", "description", "icon"],
  weather: ["name", "description", "icon", "accent", "effect"],
  seasons: ["name", "description", "icon", "accent"],
  trees: ["name", "description", "icon", "accent"],
};

/** The entry each list is probed with. */
const PROBES: Record<ContentListKey, string> = {
  flavors: "sour",
  categories: "seafood",
  ingredients: "probe",
  collections: "",
  customers: "probe_guest",
  traits: "probe_trait",
  synergies: "probe_pair",
  conflicts: "probe_conflict",
  rules: "probe_rule",
  events: "probe_event",
  upgrades: "larger_pantry",
  employees: "waiter",
  achievements: "probe_goal",
  weather: "sunny",
  seasons: "spring",
  trees: "culinary",
};

/** Fields that only matter together with a particular setting. */
const FIELD_SETUPS: Record<string, ParamOverrides> = {
  "synergies.priority": { synergy: { limit: 1 } },
  // Seasons bring their own weather chances.
  "weather.weight": { seasons: { enabled: false } },
};

function withField(snapshot: RulesetSnapshot, list: ContentListKey, id: string, field: string, value: unknown) {
  const key = idFieldOf(list);
  const entries = snapshot.content[list] as unknown as Array<Record<string, unknown>>;
  return {
    params: snapshot.params,
    content: {
      ...snapshot.content,
      [list]: entries.map((entry) => (entry[key] === id ? { ...entry, [field]: value } : entry)),
    },
  } as RulesetSnapshot;
}

it("settings that only concern the interface are read by the interface", () => {
  const source = interfaceSource();
  const unread = INTERFACE_ONLY.filter(
    ({ group, key }) =>
      !new RegExp(`\\b${group}\\b`).test(source) || (group !== "visuals" && !new RegExp(`\\b${key}\\b`).test(source)),
  );
  expect(unread.map((entry) => entry.path)).toEqual([]);
});

describe("content fields", () => {
  for (const list of CONTENT_LISTS) {
    const type = contentType(list);
    const display = DISPLAY_ONLY[list] ?? [];
    const fields = Object.entries(type.fields as Record<string, FieldDefinition>).filter(
      ([name, field]) => field.kind !== "id" && !display.includes(name),
    );
    if (fields.length === 0) continue;
    it(`of ${type.plural.toLowerCase()} each change what happens in the game`, () => {
      const idle = fields.filter(([name, field]) => {
        const setup = FIELD_SETUPS[`${list}.${name}`];
        const snapshot = busySnapshot(setup);
        const id = PROBES[list];
        const key = idFieldOf(list);
        const entries = snapshot.content[list] as unknown as Array<Record<string, unknown>>;
        const entry = entries.find((candidate) => candidate[key] === id);
        expect(entry, `${list} has no ${id}`).toBeDefined();
        const value = changedField(field, entry?.[name], name);
        return fingerprint(withField(snapshot, list, id, name, value)) === baseOf(setup);
      });
      expect(idle.map(([name]) => name)).toEqual([]);
    }, 60_000);
  }
});
