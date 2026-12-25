import { beforeEach, describe, expect, it } from "vitest";
import { storage } from "./support/browserEnv";
import { rulesWith } from "./support/customGame";
import { readFileSync } from "node:fs";
import {
  OFFICIAL_SNAPSHOT,
  baseSnapshot,
} from "../src/game/domain/configuration/configDefaults";
import { diffSnapshots, sameRules } from "../src/game/domain/configuration/configDiff";
import {
  addCollection,
  collectionFile,
  exportCollection,
  exportProfile,
  parseCollectionFile,
  parseProfileFile,
} from "../src/game/domain/configuration/configFiles";
import { migrate } from "../src/game/domain/configuration/configMigration";
import {
  CLASSIC_PRESET_ID,
  officialPresets,
  presetById,
} from "../src/game/domain/configuration/configPresets";
import { readSnapshot } from "../src/game/domain/configuration/configReader";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type ConfigurationProfile,
  type RulesetSnapshot,
} from "../src/game/domain/configuration/configTypes";
import { CONTENT_LISTS, contentType } from "../src/game/domain/configuration/contentSchema";
import { hasErrors, validateSnapshot } from "../src/game/domain/configuration/configValidation";
import {
  PARAM_BY_PATH,
  PARAM_ENTRIES,
  SECTIONS,
  defaultParams,
  getParam,
  withParam,
  type ParamOverrides,
} from "../src/game/domain/configuration/paramRegistry";
import { withinRanges } from "../src/game/domain/configuration/numberRanges";
import {
  IMPORT_LIMITS,
  canonicalJson,
  checksum,
  cleanText,
  exportText,
  isSafeId,
  parseImportText,
} from "../src/game/domain/configuration/safeData";
import { FLAVOR_ORDER } from "../src/game/domain/flavors";
import { TOPIC_TITLES, comparePreview, type PreviewTopic } from "../src/game/domain/preview";
import {
  CONFIG_KEYS,
  MAX_PROFILES,
  listProfiles,
  loadProfile,
  profileHistory,
  saveProfile,
} from "../src/game/services/configService";
import { hasUnsavedChanges, useConfigStore } from "../src/game/stores/configStore";
import { useGameStore } from "../src/game/stores/gameStore";
import { loadExtendedTexts, setLanguage, t } from "../src/game/i18n";

const clone = <T>(value: T): T => structuredClone(value);

const errorsAt = (snapshot: RulesetSnapshot) =>
  validateSnapshot(snapshot).filter((issue) => issue.severity === "error").map((issue) => issue.path);
const warningsAt = (snapshot: RulesetSnapshot) =>
  validateSnapshot(snapshot).filter((issue) => issue.severity === "warning").map((issue) => issue.path);

beforeEach(() => {
  storage.clear();
  storage.quota = Infinity;
  useConfigStore.getState().refresh();
  useConfigStore.getState().open(CLASSIC_PRESET_ID);
});

describe("configuration defaults", () => {
  it("keeps the game version in step with the package", () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(GAME_VERSION).toBe(manifest.version);
  });

  it("matches the documented defaults of the simulation", () => {
    const { time, restaurant, flavor, scoring, limits } = defaultParams();
    expect(time).toMatchObject({ openMinute: 480, closeMinute: 1320, minutesPerSecond: 2, maxSpeed: 3, autosaveSeconds: 30 });
    expect(restaurant).toMatchObject({ tables: 8, seatsPerTable: 1, maxSeats: 10, stations: 2, maxStations: 4 });
    expect([flavor.quantity1, flavor.quantity2, flavor.quantity3]).toEqual([0.7, 1, 1.25]);
    expect([scoring.perfect, scoring.great, scoring.good, scoring.meh, scoring.poor]).toEqual([95, 80, 65, 45, 25]);
    expect(limits.ingredientsPerDish).toBe(6);
  });

  it("declares every parameter completely and inside its own range", () => {
    const sections = new Set(SECTIONS.map((section) => section.id));
    for (const { path, section, definition } of PARAM_ENTRIES) {
      expect(sections.has(section), path).toBe(true);
      expect(definition.label.length, path).toBeGreaterThan(0);
      expect(definition.help.length, path).toBeGreaterThan(0);
      if (definition.kind === "number") {
        expect(definition.default, path).toBeGreaterThanOrEqual(definition.min);
        expect(definition.default, path).toBeLessThanOrEqual(definition.max);
      } else if (definition.kind === "choice") {
        expect(Object.keys(definition.options), path).toContain(definition.default);
      }
    }
    expect(PARAM_BY_PATH.size).toBe(PARAM_ENTRIES.length);
  });

  it("freezes the official rules", () => {
    expect(Object.isFrozen(OFFICIAL_SNAPSHOT.params.time)).toBe(true);
    expect(() => {
      (OFFICIAL_SNAPSHOT.content.ingredients[0] as { cost: number }).cost = 1;
    }).toThrow();
    expect(OFFICIAL_RULES.official).toBe(true);
    expect(compileRuleset(baseSnapshot()).official).toBe(false);
  });
});

describe("official presets", () => {
  it("are valid, distinct, and immutable", () => {
    const presets = officialPresets();
    expect(presets).toHaveLength(8);
    expect(new Set(presets.map((preset) => preset.id)).size).toBe(8);
    for (const preset of presets) {
      expect(validateSnapshot(preset.ruleset), preset.id).toEqual([]);
      expect(preset.kind).toBe("official");
      expect(preset.checksum).toBe(checksum(preset.ruleset));
      expect(Object.isFrozen(preset.ruleset.params.time)).toBe(true);
      if (preset.id !== CLASSIC_PRESET_ID) {
        expect(sameRules(preset.ruleset, presets[0].ruleset), preset.id).toBe(false);
      }
    }
  });

  it("keeps the classic preset at the official parameters", () => {
    expect(presetById(CLASSIC_PRESET_ID)?.ruleset.params).toEqual(OFFICIAL_SNAPSHOT.params);
  });
});

describe("configuration validation", () => {
  it("accepts the official rules without a single remark", () => {
    expect(validateSnapshot(OFFICIAL_SNAPSHOT)).toEqual([]);
  });

  it("reports numbers outside their range and of the wrong type", () => {
    expect(errorsAt(rulesWith({ limits: { activeGuests: 999 } }))).toContain("limits.activeGuests");
    expect(errorsAt(rulesWith({ economy: { startingCoins: -5 } }))).toContain("economy.startingCoins");
    expect(errorsAt(rulesWith({ limits: { ingredientsPerDish: 2.5 } }))).toContain("limits.ingredientsPerDish");
    expect(errorsAt(rulesWith({ time: { closeMinute: Number.NaN } }))).toContain("time.closeMinute");
    expect(errorsAt(rulesWith({ time: { flow: "sideways" as never } }))).toContain("time.flow");
  });

  it("puts a technical ceiling on every number", () => {
    for (const entry of PARAM_ENTRIES) {
      const { definition, path } = entry;
      if (definition.kind !== "number") continue;
      const base = baseSnapshot();
      const over = { ...base, params: withParam(base.params, entry, definition.max * 10 + 1000) };
      expect(errorsAt(over), path).toContain(path);
    }
  });

  it.each<[string, ParamOverrides, string]>([
    ["opening after closing", { time: { openMinute: 1300, closeMinute: 600 } }, "time.openMinute"],
    ["last seating after closing", { time: { lastSeatingMinute: 1400 } }, "time.lastSeatingMinute"],
    ["a first guest after the last seating", { time: { openMinute: 1125, lastSeatingMinute: 1230, firstArrivalDelay: 200 } }, "time.firstArrivalDelay"],
    ["a break that covers the day", { service: { breakStart: 0, breakEnd: 1440 } }, "service.breakStart"],
    ["arrival gaps in the wrong order", { arrivals: { gapMin: 90, gapMax: 20 } }, "arrivals.gapMin"],
    ["more seats than the room holds", { restaurant: { tables: 12, maxSeats: 6 } }, "restaurant.maxSeats"],
    ["more stations than allowed", { restaurant: { stations: 6 } }, "restaurant.stations"],
    ["grades in the wrong order", { scoring: { great: 97 } }, "scoring.great"],
    ["cravings in the wrong order", { targets: { minimum: 5, maximum: 2 } }, "targets.minimum"],
    ["quality limits in the wrong order", { quality: { minimum: 1, maximum: 0.6 } }, "quality.minimum"],
    ["levels in the wrong order", { progression: { level4: 9000 } }, "progression.level4"],
    ["stars in the wrong order", { progression: { star3: 5 } }, "progression.star2"],
    ["a floor that seats thousands", { arrivals: { mode: "fixed", fixedGap: 1, minimumGap: 1 }, difficulty: { guestFrequency: 4 } }, ""],
    ["dishes worth a fortune", { economy: { revenue: 10, spending: 10, basePay: 1000 } }, "economy.revenue"],
  ])("rejects %s", (_name, overrides, path) => {
    const issues = validateSnapshot(rulesWith(overrides));
    if (path === "") expect(issues.length).toBeGreaterThan(0);
    else expect(issues.map((issue) => issue.path)).toContain(path);
    if (path !== "" && path !== "economy.revenue") expect(hasErrors(issues)).toBe(true);
  });

  it("finds references to content that does not exist or is switched off", () => {
    const missing = rulesWith({}, (content) => {
      content.synergies.push({ id: "ghost", label: "Ghost", description: "", ingredients: ["fish", "nothing"], bonus: { sweet: 1 } });
      content.start.stock.push({ ingredientId: "unicorn", quantity: 3 });
      content.start.upgrades = { teleporter: 1 };
    });
    expect(errorsAt(missing)).toEqual(
      expect.arrayContaining(["content/synergies/ghost/ingredients", "content/start/stock", "content/start/upgrades"]),
    );
    const disabled = rulesWith({}, (content) => {
      content.ingredients = content.ingredients.map((entry) => (entry.id === "lemon" ? { ...entry, enabled: false } : entry));
    });
    expect(warningsAt(disabled)).toContain("content/synergies/sea_breeze/ingredients");
    expect(errorsAt(disabled)).toEqual([]);
  });

  it("finds guests that contradict themselves", () => {
    const broken = rulesWith({}, (content) => {
      content.customers[0] = { ...content.customers[0], favorites: ["sweet"], disliked: ["sweet"], patience: 5000 };
    });
    const id = broken.content.customers[0].id;
    expect(errorsAt(broken)).toEqual(
      expect.arrayContaining([`content/customers/${id}/disliked`, `content/customers/${id}/patience`]),
    );
  });

  it("requires something to cook, someone to cook for, and a way to start", () => {
    const empty = rulesWith({}, (content) => {
      content.ingredients = content.ingredients.map((entry) => ({ ...entry, enabled: false }));
      content.customers = content.customers.map((entry) => ({ ...entry, enabled: false }));
    });
    expect(errorsAt(empty)).toEqual(expect.arrayContaining(["content/ingredients", "content/customers"]));
    const broke = rulesWith({ economy: { startingCoins: 0 } }, (content) => {
      content.start.stock = [];
    });
    expect(errorsAt(broke)).toContain("economy.startingCoins");
  });

  it("warns when a flavor is switched off and stops when too few are left", () => {
    const one = rulesWith({}, (content) => {
      content.flavors = content.flavors.map((entry) => (entry.key === "bitter" ? { ...entry, enabled: false } : entry));
    });
    expect(warningsAt(one)).toContain("content/flavors/bitter/enabled");
    expect(errorsAt(one)).toEqual([]);
    const none = rulesWith({}, (content) => {
      content.flavors = content.flavors.map((entry) => ({ ...entry, enabled: entry.key === "salty" }));
    });
    expect(errorsAt(none)).toContain("content/flavors");
  });

  it("checks rules, skill paths, and drafts", () => {
    const rule = rulesWith({}, (content) => {
      content.rules.push({
        id: "broken",
        name: "Broken",
        description: "",
        trigger: "market",
        match: "all",
        conditions: [{ subject: "order.score", op: ">=", value: 50 }],
        effects: [{ target: "order.pay", op: "multiply", value: 500 }],
      });
      content.trees[0] = {
        ...content.trees[0],
        nodes: content.trees[0].nodes.map((node, index, all) => ({ ...node, requires: [all[(index + 1) % all.length].id] })),
      };
    });
    expect(errorsAt(rule)).toEqual(
      expect.arrayContaining([
        "content/rules/broken/conditions",
        "content/rules/broken/effects",
        `content/trees/${rule.content.trees[0].id}/nodes`,
      ]),
    );
    const draft = rulesWith({}, (content) => {
      content.rules.push({ id: "idea", name: "", description: "", enabled: false, trigger: "dayEnd", match: "all", conditions: [], effects: [] });
    });
    expect(validateSnapshot(draft)).toEqual([]);
  });

  it("never lets a long list of warnings hide an error", () => {
    const noisy = rulesWith({ economy: { startingCoins: -5 } }, (content) => {
      content.ingredients[0].enabled = false;
      for (let index = 0; index < 300; index++) {
        content.rules.push({ id: `idle_${index}`, name: `Idle ${index}`, description: "", trigger: "dayEnd", match: "all", conditions: [], effects: [] });
      }
      content.customers[0].name = "";
    });
    expect(warningsAt(noisy).length).toBeGreaterThan(100);
    expect(errorsAt(noisy)).toEqual(
      expect.arrayContaining(["economy.startingCoins", `content/customers/${noisy.content.customers[0].id}/name`]),
    );
  });

  it("checks the numbers of switched-off entries, because a game can start with them", () => {
    const hidden = rulesWith({}, (content) => {
      content.employees[0] = { ...content.employees[0], enabled: false, baseSalary: -1e6 };
      content.start.staff = { [content.employees[0].id]: 1 };
    });
    expect(errorsAt(hidden)).toContain(`content/employees/${hidden.content.employees[0].id}/baseSalary`);
  });

  it("previews rules with impossible numbers without calculating with them", () => {
    const official = baseSnapshot();
    expect(withinRanges(official)).toBe(official);
    const wild = rulesWith(
      { restaurant: { stations: 1e9, maxStations: 1e9 }, limits: { unitsPerIngredient: 1e9, ingredientsPerDish: 1e9 }, scoring: { loyaltyStep: 0 } },
      (content) => {
        content.ingredients[0].flavors.salty = 1e9;
        content.employees[0] = { ...content.employees[0], maxLevel: 1e9, skills: { reward: 1e9 } };
        content.trees[0].nodes[0].skills = { dishScore: -1e9 };
        content.start.stock = [{ ingredientId: "salt", quantity: 1e9 }];
        content.start.staff = { [content.employees[0].id]: 1e9 };
      },
    );
    const calm = withinRanges(wild);
    expect(withinRanges(wild)).toBe(calm);
    for (const { path, definition } of PARAM_ENTRIES) {
      if (definition.kind !== "number") continue;
      const value = getParam(calm.params, PARAM_BY_PATH.get(path)!) as number;
      expect(value, path).toBeGreaterThanOrEqual(definition.min);
      expect(value, path).toBeLessThanOrEqual(definition.max);
    }
    // Whatever errors are left are about how settings fit together, not about their size.
    expect(errorsAt(calm).filter((path) => path.startsWith("content/"))).toEqual([]);
    expect(wild.params.restaurant.stations).toBe(1e9);
    const before = compileRuleset(official);
    const after = compileRuleset(calm);
    for (const topic of Object.keys(TOPIC_TITLES) as PreviewTopic[]) {
      const rows = comparePreview(topic, before, after);
      expect(rows.length, topic).toBeLessThan(60);
      expect(JSON.stringify(rows), topic).not.toContain("NaN");
    }
  });
});

describe("configuration files", () => {
  const profile = (ruleset: RulesetSnapshot): ConfigurationProfile => ({
    id: "profile_test",
    name: "Test Kitchen",
    description: "For tests.",
    kind: "custom",
    author: "Tester",
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    parentId: CLASSIC_PRESET_ID,
    checksum: checksum(ruleset),
    ruleset,
  });

  it("survives a round trip without losing anything", () => {
    for (const preset of officialPresets()) {
      const read = parseProfileFile(exportProfile(profile(preset.ruleset)));
      expect(read.ok, preset.id).toBe(true);
      if (!read.ok) return;
      expect(read.issues, preset.id).toEqual([]);
      expect(canonicalJson(read.profile.ruleset), preset.id).toBe(canonicalJson(preset.ruleset));
      expect(read.profile.checksum).toBe(preset.checksum);
    }
  });

  it("notices edits made outside the game", () => {
    const file = JSON.parse(exportProfile(profile(baseSnapshot())));
    file.ruleset.params.economy.startingCoins = 900;
    const read = parseProfileFile(JSON.stringify(file));
    expect(read.ok && read.issues.length).toBe(1);
    expect(read.ok && read.profile.ruleset.params.economy.startingCoins).toBe(900);
  });

  it("does not mistake tidied texts for such edits", () => {
    // Typed in the editor as it is: a space at the end, a combined emoji, and Hindi with a joiner.
    const written = ["Spicy ", "👩‍🍳 Chef's pick", "क्‍या"];
    const snapshot = rulesWith({}, (content) => written.forEach((name, index) => (content.ingredients[index].name = name)));
    const read = parseProfileFile(exportProfile(profile(snapshot)));
    if (!read.ok) throw new Error(read.error);
    expect(read.issues).toEqual([]);
    expect(read.profile.ruleset.content.ingredients.slice(0, 3).map((entry) => entry.name)).toEqual(["Spicy", ...written.slice(1)]);
    expect(read.profile.checksum).toBe(checksum(read.profile.ruleset));
  });

  it("cleans a text once and for all", () => {
    const cases: Array<[string, number, string]> = [
      ["  a \n b\t", 20, "a b"],
      ["a\u200b\u202eb\u0000", 20, "ab"],
      ["\u200d\u200dHidden\u200d", 20, "Hidden"],
      ["a\u200d b", 20, "a b"],
      ["a\u200d\u200d\u200cb", 20, "a\u200db"],
      // Cutting never leaves half an emoji or a joiner at the end.
      ["👩‍🍳👩‍🍳", 2, "👩"],
      ["ab cd", 3, "ab"],
    ];
    for (const [text, length, clean] of cases) {
      expect(cleanText(text, length), JSON.stringify(text)).toBe(clean);
      expect(cleanText(clean, length), JSON.stringify(clean)).toBe(clean);
    }
  });

  it("always holds the six flavors and nothing else in their place", () => {
    const file = JSON.parse(exportProfile(profile(baseSnapshot())));
    file.ruleset.content.flavors[1].key = "sweeet";
    file.ruleset.content.flavors.splice(4, 1);
    file.ruleset.content.upgrades.push({ ...file.ruleset.content.upgrades[0], id: "jacuzzi" });
    const read = parseProfileFile(JSON.stringify(file));
    if (!read.ok) throw new Error(read.error);
    const { flavors, upgrades } = read.profile.ruleset.content;
    expect(flavors.map((flavor) => flavor.key).sort()).toEqual([...FLAVOR_ORDER].sort());
    expect(upgrades.some((upgrade) => (upgrade.id as string) === "jacuzzi")).toBe(false);
    expect(read.issues.length).toBeGreaterThan(2);
    expect(errorsAt(read.profile.ruleset)).toEqual([]);
    expect(() => compileRuleset(read.profile.ruleset)).not.toThrow();
  });

  it("never accepts an imported profile as official", () => {
    const read = parseProfileFile(exportProfile({ ...profile(baseSnapshot()), kind: "official" }));
    expect(read.ok && read.profile.kind).toBe("community");
  });

  it("fills in what is missing and says so", () => {
    const file = JSON.parse(exportProfile(profile(baseSnapshot())));
    delete file.ruleset.params.market;
    file.ruleset.params.time.openMinute = "early";
    const read = parseProfileFile(JSON.stringify(file));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.profile.ruleset.params.market).toEqual(defaultParams().market);
    expect(read.profile.ruleset.params.time.openMinute).toBe(480);
    expect(read.issues.map((issue: ConfigIssue) => issue.path)).toEqual(
      expect.arrayContaining(["market.price", "time.openMinute"]),
    );
  });

  it("rejects files that are not profiles", () => {
    const cases = ["", "{", "[]", "null", "42", '{"format":"dinnerbits-save"}', '{"format":"dinnerbits-profile"}'];
    for (const text of cases) expect(parseProfileFile(text).ok, text).toBe(false);
  });

  it("rejects unsupported schema versions", () => {
    const file = JSON.parse(exportProfile(profile(baseSnapshot())));
    for (const version of [CONFIG_SCHEMA_VERSION + 1, 0, -1, 1.5, "1", null]) {
      expect(parseProfileFile(JSON.stringify({ ...file, schemaVersion: version })).ok, String(version)).toBe(false);
    }
  });

  it("rejects oversized and deeply nested files before reading them", () => {
    expect(parseImportText(`{"a":"${"x".repeat(IMPORT_LIMITS.bytes)}"}`).ok).toBe(false);
    expect(parseImportText(`{"a":${"[".repeat(40)}${"]".repeat(40)}}`).ok).toBe(false);
    expect(parseImportText(`{"a":[${"0,".repeat(IMPORT_LIMITS.nodes)}0]}`).ok).toBe(false);
  });

  it("refuses every ID that a plain object already answers to", () => {
    for (const name of [...Object.getOwnPropertyNames(Object.prototype), "prototype"]) {
      expect(isSafeId(name), name).toBe(false);
      expect(isSafeId(name.toUpperCase()), name).toBe(false);
    }
    expect(isSafeId("salt")).toBe(true);
  });

  it("writes large files compactly and small ones for reading", () => {
    expect(exportText({ a: [1] })).toBe('{\n "a": [\n  1\n ]\n}');
    const large = { a: "x".repeat(500_000), b: 1 };
    expect(exportText(large)).toBe(JSON.stringify(large));
  });

  it("ignores prototype tricks, unknown fields, and unsafe text", () => {
    const file = exportProfile(profile(baseSnapshot())).replace(
      '"params"',
      '"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}, "script": "alert(1)", "params"',
    );
    const data = JSON.parse(file);
    data.name = "Evil\u202e\u0000<img src=x onerror=alert(1)>";
    data.ruleset.content.ingredients.push(
      { ...data.ruleset.content.ingredients[0], id: "__proto__" },
      { ...data.ruleset.content.ingredients[0], id: "constructor" },
      { ...data.ruleset.content.ingredients[0], id: "bad id <b>" },
      { ...data.ruleset.content.ingredients[0], id: "good", colors: ["red", "url(x)", "#000000", "#ffffff"], handler: "alert(1)" },
    );
    const read = parseProfileFile(JSON.stringify(data));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(read.profile.ruleset).sort()).toEqual(["content", "params"]);
    expect([...read.profile.name].some((character) => "\u202e\u0000".includes(character))).toBe(false);
    const ids = read.profile.ruleset.content.ingredients.map((entry) => entry.id);
    expect(ids).toContain("good");
    expect(ids).not.toContain("__proto__");
    expect(ids).not.toContain("constructor");
    expect(ids.some((id) => id.includes("<"))).toBe(false);
    const good = read.profile.ruleset.content.ingredients.find((entry) => entry.id === "good");
    expect(good).not.toHaveProperty("handler");
    expect(good?.colors.every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
  });

  it("checks sprite dimensions and colors", () => {
    const rows = Array.from({ length: 16 }, () => "mmmm............");
    const read = (sprite: unknown) => {
      const snapshot = clone(baseSnapshot());
      (snapshot.content.ingredients[0] as { sprite?: unknown }).sprite = sprite;
      return readSnapshot(snapshot)?.content.ingredients[0].sprite;
    };
    expect(read({ rows, palette: { m: "#aabbcc" } })).toEqual({ rows, palette: { m: "#aabbcc" } });
    expect(read({ rows: rows.slice(1), palette: { m: "#aabbcc" } })).toBeUndefined();
    expect(read({ rows: rows.map((row) => `${row}m`), palette: { m: "#aabbcc" } })).toBeUndefined();
    expect(read({ rows: rows.map(() => "zzzz............"), palette: { z: "#aabbcc" } })).toBeUndefined();
    expect(read({ rows, palette: { m: "javascript:alert(1)" } })).toBeUndefined();
    expect(read("<svg onload=alert(1)>")).toBeUndefined();
  });

  it("runs migrations one version at a time", () => {
    const steps = {
      1: (data: Record<string, unknown>) => ({ ...data, trail: "a" }),
      2: (data: Record<string, unknown>) => ({ ...data, trail: `${String(data.trail)}b` }),
    };
    const result = migrate({ schemaVersion: 1 }, steps, 3);
    expect(result).toEqual({ ok: true, data: { schemaVersion: 3, trail: "ab" }, migratedFrom: 1 });
    expect(migrate({ schemaVersion: 1 }, { 2: steps[2] }, 3).ok).toBe(false);
    expect(migrate({ schemaVersion: 3 }, steps, 3)).toMatchObject({ ok: true, migratedFrom: null });
  });
});

describe("ingredient collections", () => {
  it("travel between profiles with their ingredients and categories", () => {
    const source = rulesWith({}, (content) => {
      content.categories.push({ key: "tea", label: "Tea", icon: "leaf", color: "#88aa66" } as never);
      content.ingredients.push({ ...clone(content.ingredients[0]), id: "oolong", name: "Oolong", category: "tea" });
    });
    const collection = { id: "tea_time", name: "Tea Time", description: "", ingredients: ["oolong", "honey"] };
    const parsed = parseCollectionFile(exportCollection(collectionFile(source.content, collection)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const merged = addCollection(baseSnapshot().content, parsed.file);
    expect(merged.added).toBe(1);
    expect(merged.kept).toEqual([]);
    expect(merged.content.categories.some((entry) => entry.key === "tea")).toBe(true);
    expect(merged.content.collections).toEqual([collection]);
    expect(validateSnapshot({ params: defaultParams(), content: merged.content })).toEqual([]);
  });

  it("never replace an ingredient the profile already has", () => {
    const { content } = baseSnapshot();
    const file = collectionFile(content, { id: "mine", name: "Mine", description: "", ingredients: ["fish"] });
    const cheap = { ...file, ingredients: [{ ...file.ingredients[0], cost: 1 }] };
    const merged = addCollection(content, cheap);
    expect(merged.kept).toEqual([content.ingredients.find((entry) => entry.id === "fish")?.name]);
    expect(merged.content.ingredients).toBe(content.ingredients);
  });

  it("never replace a collection of the same name", () => {
    const { content } = baseSnapshot();
    const mine = { id: "favorites", name: "Favorites", description: "Mine", ingredients: ["fish"] };
    const theirs = { id: "favorites", name: "Favorites", description: "Theirs", ingredients: ["honey"] };
    const filled = { ...content, collections: [mine] };
    const merged = addCollection(filled, collectionFile(content, theirs)).content.collections;
    expect(merged).toEqual([mine, { ...theirs, id: "favorites_2", name: "Favorites (2)" }]);
    // The same collection again changes nothing.
    expect(addCollection(filled, collectionFile(content, mine)).content.collections).toBe(filled.collections);
  });
});

describe("configuration comparison", () => {
  it("lists changed, added, and removed settings with their systems", () => {
    const before = baseSnapshot();
    const after = clone(before);
    after.params.economy.startingCoins = 750;
    after.params.time.openMinute = 540;
    after.content.ingredients[0].cost += 4;
    after.content.ingredients.push({ ...clone(after.content.ingredients[0]), id: "oolong", name: "Oolong" });
    after.content.customers.pop();
    after.content.start.stock[0].quantity += 2;
    const diff = diffSnapshots(before, after);
    const at = (path: string) => diff.find((entry) => entry.path === path);
    expect(at("economy.startingCoins")).toMatchObject({ change: "changed", difference: "+250 coins", section: "economy" });
    expect(at("time.openMinute")).toMatchObject({ before: "08:00", after: "09:00", difference: "+60 min" });
    expect(at(`content/ingredients/${before.content.ingredients[0].id}/cost`)).toMatchObject({ difference: "+4 coins" });
    expect(at("content/ingredients/oolong")).toMatchObject({ change: "added" });
    expect(diff.filter((entry) => entry.change === "removed")).toHaveLength(1);
    expect(at("content/start/stock")).toBeDefined();
    expect(diff).toHaveLength(6);
    for (const entry of diff) expect(entry.system.length).toBeGreaterThan(0);
  });

  it("treats a neutral value and a missing one as equal", () => {
    const before = baseSnapshot();
    const after = clone(before);
    after.content.ingredients[0].enabled = true;
    after.content.ingredients[0].intensity = 1;
    expect(diffSnapshots(before, after)).toEqual([]);
  });

  it("describes every content field", () => {
    const before = baseSnapshot();
    const after = clone(before);
    for (const list of CONTENT_LISTS) (after.content[list] as unknown[]) = [];
    expect(diffSnapshots(before, after).every((entry) => entry.change === "removed" && entry.label)).toBe(true);
    expect(CONTENT_LISTS.every((list) => contentType(list).plural)).toBe(true);
  });
});

describe("profile storage", () => {
  const store = useConfigStore;
  const make = (name: string) => {
    expect(store.getState().startFrom(CLASSIC_PRESET_ID, name).ok).toBe(true);
    return store.getState().draft.id;
  };

  it("creates, renames, duplicates, and deletes profiles", () => {
    const first = make("Mine");
    store.getState().describe({ name: "Renamed", description: "Better", kind: "community" });
    expect(hasUnsavedChanges(store.getState())).toBe(true);
    expect(store.getState().save().ok).toBe(true);
    store.getState().startFrom(first);
    const second = store.getState().draft;
    expect(second.id).not.toBe(first);
    expect(second.name).toBe("Renamed copy");
    expect(second.parentId).toBe(CLASSIC_PRESET_ID);
    expect(listProfiles().filter((entry) => entry.kind !== "official")).toHaveLength(2);
    store.getState().remove(second.id);
    expect(store.getState().draft.id).toBe(CLASSIC_PRESET_ID);
    expect(loadProfile(second.id).ok).toBe(false);
    const kept = loadProfile(first);
    expect(kept.ok && kept.profile.name).toBe("Renamed");
  });

  it("copies an official preset on the first edit and leaves it untouched", () => {
    const before = checksum(presetById("official_cozy")?.ruleset);
    store.getState().open("official_cozy");
    store.getState().setParam("economy.startingCoins", 4321);
    const { draft, copiedFrom, saved } = store.getState();
    expect(draft).toMatchObject({ kind: "custom", parentId: "official_cozy" });
    expect(copiedFrom).toBe("Cozy Experience");
    expect(saved).toBeNull();
    expect(checksum(presetById("official_cozy")?.ruleset)).toBe(before);
    expect(saveProfile({ ...draft, id: "official_cozy" }).ok).toBe(false);
  });

  it("does not copy a preset when nothing changes", () => {
    store.getState().setParam("economy.startingCoins", 500);
    store.getState().resetSection("economy");
    store.getState().resetAll();
    expect(store.getState().draft.id).toBe(CLASSIC_PRESET_ID);
  });

  it("resets one value, one section, or everything to the preset", () => {
    store.getState().open("official_hardcore");
    store.getState().startFrom("official_hardcore", "Harder");
    const original = store.getState().original.params;
    store.getState().setParam("economy.startingCoins", 1);
    store.getState().setParam("market.price", 3);
    store.getState().setParam("time.openMinute", 540);
    store.getState().resetParam("economy.startingCoins");
    expect(store.getState().draft.ruleset.params.economy.startingCoins).toBe(original.economy.startingCoins);
    store.getState().resetSection("economy");
    expect(store.getState().draft.ruleset.params.market.price).toBe(original.market.price);
    expect(store.getState().draft.ruleset.params.time.openMinute).toBe(540);
    store.getState().resetAll();
    expect(diffSnapshots(store.getState().original, store.getState().draft.ruleset)).toEqual([]);
  });

  it("undoes and repeats edits", () => {
    make("Undo");
    store.getState().setParam("economy.startingCoins", 100);
    store.getState().setParam("market.price", 2);
    store.getState().undo();
    expect(store.getState().draft.ruleset.params.market.price).toBe(1);
    expect(store.getState().draft.ruleset.params.economy.startingCoins).toBe(100);
    store.getState().redo();
    expect(store.getState().draft.ruleset.params.market.price).toBe(2);
  });

  it("undoes names and descriptions together with the rules", () => {
    make("First name");
    store.getState().describe({ name: "Second name" });
    store.getState().setParam("economy.startingCoins", 100);
    store.getState().describe({ description: "About it" });
    store.getState().describe({ description: "About it" });
    expect(store.getState().undoStack).toHaveLength(3);
    store.getState().undo();
    expect(store.getState().draft).toMatchObject({ name: "Second name", description: presetById(CLASSIC_PRESET_ID)?.description });
    store.getState().undo();
    store.getState().undo();
    expect(store.getState().draft.name).toBe("First name");
    expect(hasUnsavedChanges(store.getState())).toBe(false);
    for (let step = 0; step < 3; step++) store.getState().redo();
    expect(store.getState().draft).toMatchObject({ name: "Second name", description: "About it" });
    expect(store.getState().draft.ruleset.params.economy.startingCoins).toBe(100);
  });

  it("returns to an untouched copy when the first edit of a preset is undone", async () => {
    setLanguage("es");
    await loadExtendedTexts();
    store.getState().open("official_cozy");
    store.getState().setParam("economy.startingCoins", 4321);
    const { name, description } = store.getState().draft;
    expect(description).toBe(t(presetById("official_cozy")?.description ?? ""));
    expect(description).not.toBe(presetById("official_cozy")?.description);
    store.getState().undo();
    expect(store.getState().draft).toMatchObject({ kind: "custom", name, description, author: "" });
    expect(store.getState().draft.ruleset).toBe(presetById("official_cozy")?.ruleset);
    setLanguage("en");
  });

  it("keeps the list of repaired values until the profile is saved", () => {
    const record = JSON.parse(store.getState().exportText(make("Repaired")) as string);
    record.checksum = "";
    record.ruleset.params.economy.startingCoins = "many";
    expect(store.getState().importText(JSON.stringify(record)).ok).toBe(true);
    const { draft, readIssues } = store.getState();
    expect(readIssues).toHaveLength(1);
    store.getState().open(draft.id);
    expect(store.getState().readIssues).toEqual(readIssues);
    store.getState().setParam("economy.startingCoins", 700);
    store.getState().save();
    store.getState().open(draft.id);
    expect(store.getState().readIssues).toEqual([]);
  });

  it("keeps earlier versions and restores them", () => {
    const id = make("History");
    for (const coins of [100, 200, 300, 400, 550]) {
      store.getState().setParam("economy.startingCoins", coins);
      store.getState().save();
    }
    const versions = profileHistory(id);
    expect(versions.map((version) => version.ruleset.params.economy.startingCoins)).toEqual([400, 300, 200]);
    store.getState().edit(() => versions[1].ruleset);
    store.getState().save();
    const loaded = loadProfile(id);
    expect(loaded.ok && loaded.profile.ruleset.params.economy.startingCoins).toBe(300);
  });

  it("imports as a new community profile and never overwrites one", () => {
    const id = make("Shared");
    const text = store.getState().exportText(id) as string;
    const before = storage.getItem(CONFIG_KEYS.PROFILE_PREFIX + id);
    expect(store.getState().importText(text).ok).toBe(true);
    const imported = store.getState().draft;
    expect(imported.id).not.toBe(id);
    expect(imported.kind).toBe("community");
    expect(imported.name).toBe("Shared 2");
    expect(storage.getItem(CONFIG_KEYS.PROFILE_PREFIX + id)).toBe(before);
    const dump = storage.dump();
    expect(store.getState().importText("{ broken").ok).toBe(false);
    expect(store.getState().importText(text.replace('"schemaVersion": 1', '"schemaVersion": 99')).ok).toBe(false);
    expect(storage.dump()).toEqual(dump);
  });

  it("keeps the old version when storage is full", () => {
    const id = make("Full");
    const before = storage.getItem(CONFIG_KEYS.PROFILE_PREFIX + id) as string;
    storage.quota = Object.values(storage.dump()).join("").length + 200;
    store.getState().describe({ description: "x".repeat(390) });
    const result = store.getState().save();
    expect(result.ok).toBe(false);
    expect(storage.getItem(CONFIG_KEYS.PROFILE_PREFIX + id)).toBe(before);
    expect(loadProfile(id).ok).toBe(true);
  });

  it("limits how many profiles are kept", () => {
    for (let index = 0; index < MAX_PROFILES; index++) make(`Profile ${index}`);
    const { draft } = store.getState();
    expect(store.getState().startFrom(CLASSIC_PRESET_ID, "One too many").ok).toBe(false);
    // What was open stays open, instead of a copy that cannot be saved.
    expect(store.getState().draft).toBe(draft);
    expect(hasUnsavedChanges(store.getState())).toBe(false);
    expect(listProfiles().filter((entry) => entry.kind !== "official")).toHaveLength(MAX_PROFILES);
  });

  it("skips a damaged record without hiding the others", () => {
    make("Healthy");
    storage.setItem(`${CONFIG_KEYS.PROFILE_PREFIX}broken`, "{ not json");
    storage.setItem(`${CONFIG_KEYS.PROFILE_PREFIX}hollow`, "{}");
    expect(listProfiles().filter((entry) => entry.kind !== "official").map((entry) => entry.name)).toEqual(["Healthy"]);
  });

  it("falls back to the classic preset when the default is deleted", () => {
    const id = make("Default");
    store.getState().setDefault(id);
    store.getState().toggleFavorite("time.openMinute");
    store.getState().setLevel("expert");
    store.getState().refresh();
    expect(store.getState().preferences).toEqual({ defaultProfileId: id, favorites: ["time.openMinute"], level: "expert" });
    store.getState().remove(id);
    expect(store.getState().preferences.defaultProfileId).toBe(CLASSIC_PRESET_ID);
  });

  it("does not touch the loaded game", () => {
    const { rules, progress } = useGameStore.getState();
    make("Separate");
    store.getState().setParam("economy.startingCoins", 9999);
    store.getState().save();
    expect(useGameStore.getState().rules).toBe(rules);
    expect(useGameStore.getState().progress).toBe(progress);
    const storyKeys = Object.keys(storage.dump()).filter((key) => !key.startsWith("dinnerbits.config."));
    expect(storyKeys).toEqual([]);
  });

  it("reads each parameter back from a saved profile", () => {
    const id = make("Exact");
    store.getState().edit((rules) => {
      let { params } = rules;
      for (const entry of PARAM_ENTRIES) {
        const { definition } = entry;
        if (definition.kind === "toggle") params = withParam(params, entry, !definition.default);
        else if (definition.kind === "number") params = withParam(params, entry, definition.min);
      }
      return { ...rules, params };
    });
    const expected = store.getState().draft.ruleset.params;
    store.getState().save();
    const loaded = loadProfile(id);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    for (const entry of PARAM_ENTRIES) {
      expect(getParam(loaded.profile.ruleset.params, entry), entry.path).toBe(getParam(expected, entry));
    }
  });
});
