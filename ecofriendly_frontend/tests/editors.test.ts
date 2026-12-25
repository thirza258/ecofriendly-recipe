import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./support/browserEnv";
import { rulesWith } from "./support/customGame";
import { STARTER_COLLECTIONS } from "../src/game/domain/content/collectionData";
import { authoredTexts } from "../src/game/domain/configuration/authoredTexts";
import { diffSnapshots, placeOf } from "../src/game/domain/configuration/configDiff";
import { addCollection } from "../src/game/domain/configuration/configFiles";
import { OFFICIAL_SNAPSHOT } from "../src/game/domain/configuration/configDefaults";
import { compileRuleset } from "../src/game/domain/configuration/configResolver";
import { validateSnapshot } from "../src/game/domain/configuration/configValidation";
import { createEntry, duplicateEntry, missingEntries, newEntryId, usesOf } from "../src/game/domain/configuration/contentEntries";
import { CONTENT_LISTS, contentType } from "../src/game/domain/configuration/contentSchema";
import {
  DIFFICULTY_LEVELS,
  applyDifficultyLevel,
  challengeRating,
  matchingLevel,
} from "../src/game/domain/configuration/difficultySummary";
import { PARAM_ENTRIES } from "../src/game/domain/configuration/paramRegistry";
import { readNumber } from "../src/game/domain/configuration/paramFormat";
import { withContent, withEntry, withSectionReset, withValue, withoutEntry } from "../src/game/domain/configuration/rulesetEdits";
import type { PlainRecord } from "../src/game/domain/configuration/safeData";
import { computeDish } from "../src/game/domain/flavorEngine";
import { TOPIC_TITLES, compareEntry, comparePreview, topicOf, type PreviewTopic } from "../src/game/domain/preview";
import { createEditHistory } from "../src/game/stores/editHistory";
import { setLanguage } from "../src/game/i18n";

beforeEach(() => setLanguage("en"));

const BASE = rulesWith();
const errors = (rules: typeof BASE) => validateSnapshot(rules).filter((issue) => issue.severity === "error");

describe("new entries", () => {
  it("get a readable, permanent, and free ID", () => {
    const { content } = BASE;
    expect(newEntryId("ingredients", "Mango Salsa!", content)).toBe("mango_salsa");
    expect(newEntryId("ingredients", "Crème Brûlée", content)).toBe("creme_brulee");
    expect(newEntryId("ingredients", "Salt", content)).toBe("salt_2");
    // Without Latin letters the ID comes from the whole name, so shared entries do not collide.
    const miso = newEntryId("ingredients", "味噌", content);
    expect(miso).toMatch(/^ingredient_[a-z0-9]{5,8}$/);
    expect(newEntryId("ingredients", "味噌", BASE.content)).toBe(miso);
    expect(newEntryId("ingredients", "味噌汁", content)).not.toBe(miso);
    expect(newEntryId("ingredients", "味噌2", content)).not.toBe("2");
    // Official IDs stay reserved after their entry was deleted.
    const without = withoutEntry(BASE, "ingredients", "salt").content;
    expect(newEntryId("ingredients", "Salt", without)).toBe("salt_2");
  });

  it("are valid right away or say what is still missing", () => {
    for (const list of CONTENT_LISTS) {
      if (contentType(list).fixed) continue;
      const rules = withEntry(BASE, list, createEntry(list, "Something New", BASE.content));
      const id = String((rules.content[list].at(-1) as unknown as PlainRecord)[contentType(list).idField]);
      for (const issue of errors(rules)) expect(issue.path, issue.message).toContain(`content/${list}/${id}`);
    }
    const ready = (["ingredients", "customers", "events", "employees"] as const).map((list) =>
      withEntry(BASE, list, createEntry(list, "Something New", BASE.content)),
    );
    expect(ready.map((rules) => errors(rules).length)).toEqual([0, 0, 0, 0]);
  });

  it("can be copied without sharing an ID", () => {
    const original = BASE.content.customers[0];
    const copy = duplicateEntry("customers", original, BASE.content);
    expect(copy).toEqual({ ...original, id: copy.id, name: copy.name });
    expect(copy.id).not.toBe(original.id);
    const tree = BASE.content.trees[0];
    const second = duplicateEntry("trees", tree, BASE.content);
    expect(second.nodes.some((node) => tree.nodes.some((other) => other.id === node.id))).toBe(false);
    expect(errors(withEntry(BASE, "trees", second))).toEqual([]);
  });

  it("know who refers to them and can be brought back", () => {
    expect(usesOf(BASE.content, "ingredients", "lemon").length).toBeGreaterThan(0);
    expect(usesOf(BASE.content, "ingredients", "nothing")).toEqual([]);
    const without = withoutEntry(BASE, "events", BASE.content.events[0].id);
    expect(missingEntries("events", without.content, BASE).map((entry) => entry.id)).toEqual([BASE.content.events[0].id]);
    expect(missingEntries("events", BASE.content, BASE)).toEqual([]);
  });
});

describe("edits", () => {
  it("return the same object when nothing changes", () => {
    expect(withValue(BASE, "economy.startingCoins", BASE.params.economy.startingCoins)).toBe(BASE);
    expect(withValue(BASE, "no.such.setting", 1)).toBe(BASE);
    expect(withoutEntry(BASE, "events", "nothing")).toBe(BASE);
    expect(withSectionReset(BASE, BASE, "economy")).toBe(BASE);
  });

  it("reset one section and leave the others", () => {
    let rules = withValue(BASE, "economy.startingCoins", 9);
    rules = withValue(rules, "time.openMinute", 600);
    rules = withoutEntry(rules, "events", BASE.content.events[0].id);
    const reset = withSectionReset(rules, BASE, "economy");
    expect(reset.params.economy.startingCoins).toBe(BASE.params.economy.startingCoins);
    expect(reset.params.time.openMinute).toBe(600);
    expect(reset.content.events).toHaveLength(BASE.content.events.length - 1);
    expect(withSectionReset(reset, BASE, "events").content.events).toBe(BASE.content.events);
  });

  it("name every place a problem can be in", () => {
    expect(placeOf("economy.startingCoins", BASE.content)).toMatch(/ › Starting coins$/);
    expect(placeOf("content/ingredients/lemon/cost", BASE.content)).toBe("Ingredients › Sun Lemon › Purchase price");
    expect(placeOf("content/ingredients/gone/cost", BASE.content)).toBe("Ingredients › gone › Purchase price");
    expect(placeOf("content/start/stock", BASE.content)).toBe("Starting state");
    expect(placeOf("scenario/goals/x", BASE.content)).toBe("");
    expect(PARAM_ENTRIES.every((entry) => placeOf(entry.path, BASE.content) !== "")).toBe(true);
  });

  it("show an optional field that follows a setting", () => {
    const rules = withEntry(BASE, "ingredients", { ...BASE.content.ingredients[0], decayRate: 9 });
    const [change] = diffSnapshots(BASE, rules);
    expect(change).toMatchObject({ path: expect.stringContaining("/decayRate"), after: expect.stringContaining("9") });
    expect(change.before).toBe("Same as the category");
  });
});

describe("edits that store what is already there", () => {
  it("do not count as a change", () => {
    const { ingredients, customers } = BASE.content;
    expect(withEntry(BASE, "ingredients", { ...ingredients[0], flavors: { ...ingredients[0].flavors } })).toBe(BASE);
    expect(withContent(BASE, { customers: customers.map((guest) => ({ ...guest })) })).toBe(BASE);
    // The order of a list is part of the rules, for example for seasons.
    expect(withContent(BASE, { customers: [...customers].reverse() })).not.toBe(BASE);
    expect(withEntry(BASE, "ingredients", { ...ingredients[0], cost: 99 })).not.toBe(BASE);
  });
});

describe("typed numbers", () => {
  it("are read the way people write them", () => {
    const cases: Array<[string, number, number | null]> = [
      // text, largest allowed value, meaning
      ["1500", 100_000, 1500],
      ["1,500", 100_000, 1500],
      ["1.500", 100_000, 1500],
      ["1 500", 100_000, 1500],
      ["1\u00a0500", 100_000, 1500],
      ["1\u202f500", 100_000, 1500],
      ["1'500", 100_000, 1500],
      ["1,234,567", 1e9, 1234567],
      ["1.234.567", 1e9, 1234567],
      ["1,00,000", 1e9, 100000],
      ["1,234.5", 1e6, 1234.5],
      ["1.234,5", 1e6, 1234.5],
      // Too large to be thousands here, so the mark separates decimals.
      ["1.500", 3, 1.5],
      ["1,250", 3, 1.25],
      ["0,125", 100_000, 0.125],
      ["0.5", 5, 0.5],
      ["0,5", 5, 0.5],
      ["12,5", 100, 12.5],
      ["12.", 100, 12],
      [".5", 5, 0.5],
      ["-3", 5, -3],
      ["−3,5", 5, -3.5],
      ["+3", 5, null],
      ["１５００", 100_000, 1500],
      ["１．５", 5, 1.5],
      ["१५००", 100_000, 1500],
      ["  7 ", 10, 7],
      ["", 10, null],
      ["-", 10, null],
      [".", 10, null],
      ["abc", 10, null],
      ["1e5", 1e9, null],
      ["0x10", 100, null],
      ["1,2,3", 100, null],
      ["1.2.3", 100, null],
      ["12:30", 100, null],
    ];
    for (const [text, max, value] of cases) expect(readNumber(text, max), `${text} up to ${max}`).toBe(value);
  });
});

describe("undo steps", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("join quick changes to one setting and keep the rest apart", () => {
    const history = createEditHistory<number>();
    let stack = history.push([], 1, "slider");
    stack = history.push(stack, 2, "slider");
    expect(stack).toEqual([1]);
    stack = history.push(stack, 3, "other");
    vi.advanceTimersByTime(1000);
    stack = history.push(stack, 4, "other");
    history.split();
    stack = history.push(stack, 5, "other");
    stack = history.push(stack, 6);
    stack = history.push(stack, 7);
    expect(stack).toEqual([1, 3, 4, 5, 6, 7]);
    for (let value = 0; value < 100; value++) stack = history.push(stack, value);
    expect(stack).toHaveLength(60);
  });
});

describe("challenge rating", () => {
  it("rises with every level and knows Story Mode", () => {
    const scores = DIFFICULTY_LEVELS.map((level) => challengeRating(applyDifficultyLevel(BASE, level)).score);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    expect(challengeRating(OFFICIAL_SNAPSHOT)).toMatchObject({ score: 40, label: "Balanced" });
    for (const level of DIFFICULTY_LEVELS) expect(matchingLevel(applyDifficultyLevel(BASE, level).params)?.id).toBe(level.id);
    expect(matchingLevel(withValue(BASE, "difficulty.patience", 0.9).params)).toBeUndefined();
  });

  it("moves the right way for each dimension", () => {
    const { dimensions } = challengeRating(BASE);
    for (const { path, hardness } of dimensions) {
      expect(hardness, path).toBeCloseTo(0);
      const entry = PARAM_ENTRIES.find((item) => item.path === path);
      if (entry?.definition.kind !== "number") throw new Error(path);
      const { min, max } = entry.definition;
      const low = challengeRating(withValue(BASE, path, min)).score;
      const high = challengeRating(withValue(BASE, path, max)).score;
      expect(low, path).not.toBe(high);
      const easierWhenHigh = ["difficulty.patience", "difficulty.flavorMatching", "difficulty.progressionSpeed"].includes(path);
      expect(high > low, path).toBe(!easierWhenHigh);
    }
  });
});

describe("previews", () => {
  const before = compileRuleset(BASE);

  it("exist for every topic and show no difference without a change", () => {
    for (const topic of Object.keys(TOPIC_TITLES) as PreviewTopic[]) {
      const rows = comparePreview(topic, before, before);
      expect(rows.length, topic).toBeGreaterThan(0);
      expect(rows.every((row) => row.before === row.after), topic).toBe(true);
    }
  });

  it("show the effects the design document asks for", () => {
    const cases: Array<[path: string, value: number, topic: PreviewTopic]> = [
      ["difficulty.patience", 0.5, "patience"],
      ["difficulty.cookingTime", 2, "cooking"],
      ["difficulty.freshnessLoss", 3, "contribution"],
      ["scoring.qualityWeight", 60, "scoring"],
      ["events.chance", 0.9, "events"],
    ];
    for (const [path, value, topic] of cases) {
      const changed = withValue(BASE, path, value);
      expect(changed, path).not.toBe(BASE);
      expect(topicOf(path), path).toBe(topic);
      expect(comparePreview(topic, before, compileRuleset(changed)).some((row) => row.before !== row.after), path).toBe(true);
    }
    expect(topicOf("visuals.theme")).toBeNull();
  });

  it("compare single entries", () => {
    const salt = BASE.content.ingredients.find((entry) => entry.id === "salt");
    if (!salt) throw new Error("no salt");
    const after = compileRuleset(withEntry(BASE, "ingredients", { ...salt, cost: salt.cost * 3, flavors: { ...salt.flavors, salty: 1 } }));
    expect(compareEntry("ingredients", "salt", before, after).filter((row) => row.before !== row.after).length).toBeGreaterThan(0);
  });

  it("say what a real game would do", () => {
    const text = (after: typeof before, topic: PreviewTopic, label: RegExp) =>
      comparePreview(topic, before, after).find((row) => label.test(row.label))?.after;
    const wait = (params: Parameters<typeof rulesWith>[0]) => {
      const onlyMabel = rulesWith(params, (content) => {
        content.customers = content.customers.filter((guest) => guest.id === "grandma_mabel");
      });
      return text(compileRuleset(onlyMabel), "patience", /Mabel/);
    };
    expect(wait({})).toBe("2 min");
    expect(wait({ service: { patienceDrain: 2 } })).toBe("60 s");
    expect(wait({ time: { flow: "accelerated" } })).toBe("60 s");
    expect(wait({ service: { patienceDrain: 0 } })).toBe("as long as you like");

    // The offered speeds stop at 5x, whatever the limit says.
    const speed = (maxSpeed: number) => text(compileRuleset(rulesWith({ time: { maxSpeed } })), "clock", /top speed/);
    expect(speed(7)).toBe(speed(5));

    const event = (change: Partial<(typeof BASE.content.events)[number]>) =>
      compileRuleset(
        rulesWith({ events: { chance: 0 } }, (content) => {
          content.events = [{ ...structuredClone(content.events[0]), id: "fair", title: "Fair", days: undefined, ...change }];
        }),
      );
    const starts = (rules: typeof before) => compareEntry("events", "fair", rules, rules).find((row) => /120/.test(row.label))?.after;
    expect(starts(event({ days: [3], durationDays: 10 }))).toBe("about 1 times");
    expect(starts(event({ conditions: [{ subject: "time.day", op: "every", value: 2 }] }))).toBe("about 0 times");
  });

  it("name the strongest flavors of an ingredient", () => {
    const main = (rules: typeof before, id: string) =>
      compareEntry("ingredients", id, rules, rules).slice(0, 2).map((row) => [row.label, row.after]);
    const [first] = BASE.content.ingredients;
    const blend = compileRuleset(withEntry(BASE, "ingredients", { ...first, flavors: { salty: 1, sweet: 2, sour: 0, spicy: 4, bitter: 0, umami: 2 } }));
    expect(main(blend, first.id)).toEqual([["Primary flavor", "Spicy"], ["Secondary flavor", "Sweet"]]);
    const plain = compileRuleset(withEntry(BASE, "ingredients", { ...first, flavors: { salty: 0, sweet: 0, sour: 0, spicy: 0, bitter: 3, umami: 0 } }));
    expect(main(plain, first.id)).toEqual([["Primary flavor", "Bitter"], ["Secondary flavor", "None"]]);
  });
});

describe("starter collections", () => {
  it.each(STARTER_COLLECTIONS.map((entry) => [entry.collection.id, entry] as const))("%s can be added to any profile", (_id, { collection, added }) => {
    const file = {
      collection,
      ingredients: [...BASE.content.ingredients.filter((entry) => collection.ingredients.includes(entry.id)), ...added],
      categories: [],
    };
    expect(file.ingredients.map((entry) => entry.id).sort()).toEqual([...collection.ingredients].sort());
    const merged = addCollection(BASE.content, file);
    const rules = { params: BASE.params, content: merged.content };
    expect(merged).toMatchObject({ added: added.length, kept: [] });
    expect(validateSnapshot(rules)).toEqual([]);
    const compiled = compileRuleset(rules);
    for (const { id } of added) {
      expect(computeDish([{ ingredientId: id, quantity: 2, freshness: 100 }], compiled).isValid, id).toBe(true);
    }
  });
});

describe("texts to translate", () => {
  it("are only the ones the player wrote", () => {
    expect(authoredTexts(BASE)).toEqual([]);
    const rules = withEntry(BASE, "events", { ...createEntry("events", "Moon Party", BASE.content), description: "Dancing on the roof." });
    expect(authoredTexts(rules).sort()).toEqual(["Dancing on the roof.", "Moon Party"]);
  });
});
