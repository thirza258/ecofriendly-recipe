import { beforeEach, describe, expect, it } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { options, rulesWith } from "./support/customGame";
import { STARTER_COLLECTIONS } from "../src/game/domain/content/collectionData";
import { createEntry } from "../src/game/domain/configuration/contentEntries";
import { OFFICIAL_SNAPSHOT } from "../src/game/domain/configuration/configDefaults";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import { hasErrors, validateSnapshot } from "../src/game/domain/configuration/configValidation";
import { canonicalJson } from "../src/game/domain/configuration/safeData";
import { computeDish } from "../src/game/domain/flavorEngine";
import {
  PACKAGE_FILES,
  PACKAGE_FORMAT,
  PACKAGE_LIMITS,
  applyPackages,
  checkPackage,
  compareVersions,
  contentsOf,
  exportPackage,
  packageConflicts,
  packageFromRules,
  packageProblems,
  parsePackageFile,
  parsePackageFolder,
  sortPackages,
  usablePackages,
  withPackageEnabled,
  type ContentPackage,
  type InstalledPackage,
  type PackageManifest,
  type PackageResult,
} from "../src/game/domain/packages";
import { pendingRuleChanges } from "../src/game/domain/rulesUpdate";
import { exportScenario } from "../src/game/domain/scenarios";
import { templateById } from "../src/game/domain/scenarioTemplates";
import { MAX_PACKAGES, PACKAGE_KEYS, activePackages, listPackages } from "../src/game/services/modService";
import { ruleSourceOf } from "../src/game/services/ruleSource";
import { listScenarios, loadScenario } from "../src/game/services/scenarioService";
import { useGameStore } from "../src/game/stores/gameStore";
import { usePackageStore } from "../src/game/stores/packageStore";
import { useScenarioStore } from "../src/game/stores/scenarioStore";
import { setLanguage } from "../src/game/i18n";

const OFFICIAL = OFFICIAL_SNAPSHOT.content;
const ROWS = Array.from({ length: 16 }, (_, row) => (row < 8 ? "mmmmmmmmdddddddd" : "................"));
const DRAWING = { rows: ROWS, palette: { m: "#aa3366", d: "#551133" } };

const papaya = { ...createEntry("ingredients", "Papaya", OFFICIAL), id: "papaya_test", flavors: { salty: 0, sweet: 4, sour: 1, spicy: 0, bitter: 0, umami: 0 } };
const monk = { ...createEntry("customers", "Tenzin", OFFICIAL), id: "monk_tenzin", title: "Quiet Monk" };
const pairing = { ...createEntry("synergies", "Tropical Harmony", OFFICIAL), id: "papaya_coconut", ingredients: ["papaya_test", "coconut_milk"], bonus: { sweet: 1, umami: 1 } };

const manifest = (id: string, fields: Partial<PackageManifest> = {}): PackageManifest => ({
  id,
  name: `Package ${id}`,
  version: "1.0.0",
  description: "",
  author: "",
  minimumGameVersion: "1.0.0",
  dependencies: [],
  incompatible: [],
  ...fields,
});

const FILES: Record<string, unknown> = {
  "ingredients/ingredients.json": [papaya],
  "customers/customers.json": [monk],
  "flavors/synergies.json": [pairing],
  "progression/settings.json": { "progression.startingLevel": 3 },
  "sprites/papaya_test.json": DRAWING,
  "locales/es.json": { Papaya: "Papaya dulce" },
};
const bundle = (files: Record<string, unknown> = FILES, info: Record<string, unknown> = { ...manifest("tropical-nights") }, extra = {}) =>
  JSON.stringify({ format: PACKAGE_FORMAT, schemaVersion: 1, manifest: info, files, ...extra });

const read = (result: PackageResult): Extract<PackageResult, { ok: true }> => {
  if (!result.ok) throw new Error(result.error);
  return result;
};
const tropical = () => read(parsePackageFile(bundle())).pack;
/** A package with one ingredient, for questions of order and links. */
const small = (id: string, fields: Partial<PackageManifest> = {}, name = id): ContentPackage =>
  read(parsePackageFile(bundle({ "ingredients/ingredients.json": [{ ...papaya, id: "shared_fruit", name }] }, { ...manifest(id, fields) }))).pack;
const on = (...packs: ContentPackage[]): InstalledPackage[] => packs.map((pack) => ({ pack, enabled: true }));
const ids = (installed: readonly InstalledPackage[]) => installed.map((entry) => entry.pack.manifest.id);

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  usePackageStore.getState().refresh();
  useScenarioStore.getState().refresh();
  useGameStore.setState({ progress: null, run: null, rules: OFFICIAL_RULES, screen: "menu", toasts: [], uiModalDepth: 0 });
});

describe("package files", () => {
  it("read every documented file", () => {
    const { pack, issues, ignored } = read(parsePackageFile(bundle()));
    expect(issues).toEqual([]);
    expect(ignored).toEqual([]);
    expect(pack.content.ingredients?.[0]).toMatchObject({ id: "papaya_test", name: "Papaya" });
    expect(pack.content.customers?.[0].title).toBe("Quiet Monk");
    expect(pack.content.locales).toEqual({ es: { Papaya: "Papaya dulce" } });
    expect(pack.settings).toEqual({ "progression.startingLevel": 3 });
    expect(pack.sprites.papaya_test.rows).toEqual(ROWS);
    expect(checkPackage(pack, [])).toEqual([]);
    expect(contentsOf(pack).map((part) => part.names.length)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("have a place for every kind of content a package may hold", () => {
    const files = Object.fromEntries(
      Object.entries(PACKAGE_FILES).map(([path, list]) => [path, (OFFICIAL[list] as unknown[]).slice(0, 1)]),
    );
    const official = read(parsePackageFile(bundle(files)));
    const filled = Object.entries(PACKAGE_FILES).filter(([, list]) => (OFFICIAL[list] as unknown[]).length > 0);
    expect(official.issues).toEqual([]);
    expect(Object.keys(official.pack.content).sort()).toEqual(filled.map(([, list]) => list).sort());
  });

  it("are the same as a bundle, as a folder, and after a round trip", () => {
    const { pack } = read(parsePackageFile(bundle()));
    const folder = Object.entries({ ...FILES, "manifest.json": manifest("tropical-nights") }).map(([path, value]) => ({
      path: `downloads/my-mod/${path}`,
      text: JSON.stringify(value),
    }));
    const fromFolder = read(parsePackageFolder(folder, ["downloads/my-mod/sprites/papaya.png", "downloads/other/readme.txt"]));
    expect(fromFolder.pack).toEqual(pack);
    expect(fromFolder.ignored).toEqual(["sprites/papaya.png"]);
    expect(read(parsePackageFile(exportPackage(pack))).pack).toEqual(pack);
  });

  it("are refused when they are not a package this game can read", () => {
    const refused: Array<[string, string]> = [
      ["not json", "Could not read that file as JSON."],
      [JSON.stringify({ format: "dinnerbits-profile", schemaVersion: 1 }), "This file is not a DinnerBits content package."],
      [bundle(FILES, manifest("x") as never, { schemaVersion: 99 }), "This file was made with a newer version of DinnerBits."],
      [bundle(FILES, { ...manifest("Bad ID") }), "The manifest needs"],
      [bundle(FILES, { ...manifest("constructor") }), "The manifest needs"],
      [bundle(FILES, { ...manifest("x", { version: "1.0" }) }), "The manifest needs"],
      [bundle(FILES, { ...manifest("x", { name: " " }) }), "The manifest needs"],
      [bundle({ "readme.json": {} }), "This package has no content"],
      [bundle(Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`f${index}.json`, 1]))), "at most 200 files"],
      [bundle({ "locales/es.json": { a: "x".repeat(5_000_001) } }), "larger than the 5 MB limit"],
    ];
    for (const [text, message] of refused) {
      const result = parsePackageFile(text);
      expect(result.ok ? "accepted" : result.error).toContain(message);
    }
    expect(parsePackageFolder([{ path: "a/ingredients/ingredients.json", text: "[]" }])).toMatchObject({ ok: false });
    expect(parsePackageFolder([{ path: "a/manifest.json", text: "{" }])).toMatchObject({ ok: false });
  });

  it("never run or keep anything that is not data of the format", () => {
    const { pack, ignored, issues } = read(
      parsePackageFile(
        `{"format":"${PACKAGE_FORMAT}","schemaVersion":1,"manifest":${JSON.stringify(manifest("strange"))},"files":{
          "__proto__":{"polluted":true},
          "scripts/run.js":"alert(1)",
          "sprites/__proto__.json":${JSON.stringify(DRAWING)},
          "sprites/wide.json":{"rows":["mmmm"],"palette":{}},
          "sprites/papaya_test.json":{"rows":${JSON.stringify(ROWS)},"palette":{"m":"url(javascript:alert(1))","d":"#000000"}},
          "locales/es.json":{"__proto__":"x","Papaya":"Pa\\u202Epaya"},
          "progression/settings.json":{"economy.startingCoins":99999,"progression.startingLevel":4000,"__proto__":1},
          "ingredients/ingredients.json":[{"__proto__":{"cost":1},"constructor":"x","onclick":"alert(1)",${JSON.stringify(papaya).slice(1)}]
        }}`,
      ),
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(ignored).toEqual(["__proto__", "scripts/run.js"]);
    expect(pack.sprites).toEqual({});
    expect(pack.settings).toEqual({});
    expect(pack.content.locales).toEqual({ es: { Papaya: "Papaya" } });
    expect(Object.keys(pack.content.ingredients?.[0] ?? {})).not.toEqual(expect.arrayContaining(["onclick"]));
    expect(pack.content.ingredients?.[0].cost).toBe(papaya.cost);
    expect(issues.length).toBeGreaterThanOrEqual(5);
  });

  it("can be made from what a profile adds to the game", () => {
    const { added, collection } = STARTER_COLLECTIONS.filter((entry) => entry.added.length > 0)[0];
    const mine = rulesWith({ progression: { startingLevel: 2 }, economy: { startingCoins: 900 } }, (content) => {
      content.ingredients.push(...added);
      content.collections.push(collection);
      content.ingredients[0].cost += 1;
      content.ingredients[1].enabled = false;
    });
    const pack = packageFromRules(mine, manifest("mine"));
    const changed = pack.content.ingredients?.map((entry) => entry.id) ?? [];
    expect(changed).toEqual([mine.content.ingredients[0].id, ...added.map((entry) => entry.id)]);
    expect(pack.settings).toEqual({ "progression.startingLevel": 2 });
    // Everything travels to another profile except what is personal to this one.
    const { snapshot } = applyPackages(rulesWith(), [read(parsePackageFile(exportPackage(pack))).pack]);
    const expected = structuredClone(mine.content.ingredients);
    delete expected[1].enabled;
    expect(canonicalJson(snapshot.content.ingredients)).toBe(canonicalJson(expected));
    expect(snapshot.params.economy.startingCoins).toBe(OFFICIAL_SNAPSHOT.params.economy.startingCoins);
    expect(contentsOf(packageFromRules(rulesWith(), manifest("empty")))).toEqual([]);
  });
});

describe("using packages", () => {
  it("adds content that works like any other and leaves the official rules alone", () => {
    const before = canonicalJson(OFFICIAL_SNAPSHOT);
    const { snapshot, used } = applyPackages(OFFICIAL_SNAPSHOT, [tropical()]);
    expect(used).toEqual([{ id: "tropical-nights", name: "Package tropical-nights", version: "1.0.0" }]);
    expect(validateSnapshot(snapshot)).toEqual([]);
    const rules = compileRuleset(snapshot);
    const dish = computeDish(
      [
        { ingredientId: "papaya_test", quantity: 2, freshness: 100 },
        { ingredientId: "coconut_milk", quantity: 1, freshness: 100 },
      ],
      rules,
    );
    expect(dish.synergies.map((hit) => hit.id)).toContain("papaya_coconut");
    expect(rules.ingredientById.papaya_test.sprite?.rows).toEqual(ROWS);
    expect(rules.customers.some((guest) => guest.id === "monk_tenzin")).toBe(true);
    expect(rules.params.progression.startingLevel).toBe(3);
    setLanguage("es");
    expect(rules.ingredientById.papaya_test.name).toBe("Papaya dulce");
    expect(canonicalJson(OFFICIAL_SNAPSHOT)).toBe(before);
    expect(applyPackages(OFFICIAL_SNAPSHOT, []).snapshot).toBe(OFFICIAL_SNAPSHOT);
  });

  it("can redraw an official ingredient without changing its ID or values", () => {
    const { pack } = read(parsePackageFile(bundle({ "sprites/salt.json": DRAWING }, { ...manifest("art") })));
    const { snapshot } = applyPackages(OFFICIAL_SNAPSHOT, [pack]);
    const salt = snapshot.content.ingredients.find((entry) => entry.id === "salt");
    const { sprite, ...rest } = salt ?? {};
    expect(sprite).toEqual({ rows: ROWS, palette: DRAWING.palette });
    expect(rest).toEqual(OFFICIAL.ingredients.find((entry) => entry.id === "salt"));
    expect(snapshot.content.ingredients.map((entry) => entry.id)).toEqual(OFFICIAL.ingredients.map((entry) => entry.id));
  });

  it("lets the later package win and reports the overlap", () => {
    const packs = [small("first", {}, "First Fruit"), small("second", {}, "Second Fruit")];
    const { snapshot, notes } = applyPackages(OFFICIAL_SNAPSHOT, packs);
    expect(snapshot.content.ingredients.filter((entry) => entry.id === "shared_fruit").map((entry) => entry.name)).toEqual(["Second Fruit"]);
    expect(notes.map((note) => [note.packageId, note.kind, note.over])).toEqual([
      ["first", "added", null],
      ["second", "replaced", "first"],
    ]);
    expect(packageConflicts(packs)).toEqual([
      "Ingredient “Second Fruit” is defined by Package first and Package second. The version from Package second is used.",
    ]);
  });

  it("finds content that refers to something nobody provides", () => {
    const { pack } = read(parsePackageFile(bundle({ "flavors/synergies.json": [pairing] }, { ...manifest("pairings", { dependencies: [{ id: "tropical-nights", version: "1.0.0" }] }) })));
    expect(hasErrors(checkPackage(pack, []))).toBe(true);
    expect(checkPackage(pack, on(tropical()))).toEqual([]);
  });
});

describe("package requirements", () => {
  const link = (id: string, version = "1.0.0") => ({ dependencies: [{ id, version }] });

  it("compare versions as numbers", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBeGreaterThan(0);
    expect(compareVersions("2.0.0", "2.0.0")).toBe(0);
    expect(compareVersions("0.9.9", "1.0.0")).toBeLessThan(0);
  });

  it("explain what is missing, and leave such packages out", () => {
    const base = small("base");
    const reason = (installed: InstalledPackage[], id = "addon") => {
      expect(usablePackages(installed).some((pack) => pack.manifest.id === id)).toBe(false);
      return packageProblems(installed).get(id)?.join(" ");
    };
    expect(reason(on(small("addon", link("base"))))).toContain("not installed");
    expect(reason([{ pack: base, enabled: false }, ...on(small("addon", link("base")))])).toContain("switched off");
    expect(reason(on(base, small("addon", link("base", "1.2.0"))))).toContain("1.2.0 or newer");
    expect(reason(on(small("addon", link("base")), base))).toContain("loaded after Package base");
    expect(reason(on(small("addon", { minimumGameVersion: "9.0.0" })))).toContain("9.0.0 or newer");
    expect(reason(on(base, small("addon", { incompatible: ["base"] })))).toContain("Does not work together");
    // The other side is told as well, and a problem reaches everything built on it.
    expect(reason(on(base, small("addon", { incompatible: ["base"] })), "base")).toContain("Package addon");
    expect(reason(on(small("base", link("nowhere")), small("addon", link("base"))))).toContain("cannot be used");
    expect(packageProblems([{ pack: small("addon", link("base")), enabled: false }]).size).toBe(0);
    expect(usablePackages(on(base, small("addon", link("base"))))).toHaveLength(2);
  });

  it("are met by sorting and by switching on what is needed", () => {
    const a = small("a", link("b"));
    const b = small("b", link("c"));
    const c = small("c");
    expect(ids(sortPackages(on(a, b, c)))).toEqual(["c", "b", "a"]);
    expect(ids(sortPackages(on(c, small("d"), b, a)))).toEqual(["c", "d", "b", "a"]);
    const ready = withPackageEnabled([a, b, c].map((pack) => ({ pack, enabled: false })), "a", true);
    expect(ids(ready)).toEqual(["c", "b", "a"]);
    expect(usablePackages(ready)).toHaveLength(3);
    const without = withPackageEnabled(ready, "c", false);
    expect(without.map((entry) => entry.enabled)).toEqual([false, true, true]);
    expect(usablePackages(without)).toEqual([]);
  });

  it("do not hang on packages that need each other", () => {
    const loop = on(small("a", link("b")), small("b", link("a")));
    expect(ids(sortPackages(loop))).toEqual(["a", "b"]);
    expect(ids(withPackageEnabled(loop, "a", true))).toEqual(["a", "b"]);
    expect(usablePackages(loop)).toEqual([]);
  });
});

describe("installed packages", () => {
  const { install, remove, setEnabled, move, sort } = usePackageStore.getState();

  it("survive a reload with their order and switches", () => {
    install(small("one"), true);
    install(small("two"), false);
    install(tropical(), true);
    move("tropical-nights", -1);
    expect(listPackages()).toEqual(usePackageStore.getState().installed);
    expect(ids(listPackages())).toEqual(["one", "tropical-nights", "two"]);
    expect(activePackages().map((pack) => pack.manifest.id)).toEqual(["one", "tropical-nights"]);
    setEnabled("one", false);
    expect(activePackages().map((pack) => pack.manifest.id)).toEqual(["tropical-nights"]);
    remove("tropical-nights");
    expect(ids(listPackages())).toEqual(["one", "two"]);
    expect(storage.getItem(`${PACKAGE_KEYS.PREFIX}tropical-nights`)).toBeNull();
    expect(sort().ok).toBe(true);
  });

  it("are updated in place", () => {
    install(small("one"), true);
    install(small("two"), true);
    install(small("one", { version: "1.1.0" }), true);
    expect(listPackages().map((entry) => `${entry.pack.manifest.id} ${entry.pack.manifest.version}`)).toEqual(["one 1.1.0", "two 1.0.0"]);
  });

  it("stay as they were when storage is full", () => {
    install(small("one"), true);
    const before = storage.dump();
    storage.quota = Object.entries(before).reduce((sum, [key, value]) => sum + key.length + value.length, 0) + 5;
    expect(install(small("two"), true).ok).toBe(false);
    expect(install(small("one", { version: "1.1.0", description: "Longer than before" }), true).ok).toBe(false);
    expect(storage.dump()).toEqual(before);
    expect(ids(usePackageStore.getState().installed)).toEqual(["one"]);
  });

  it("have a limit, and a damaged one does not hide the others", () => {
    for (let index = 0; index < MAX_PACKAGES; index++) expect(install(small(`p${index}`), false).ok).toBe(true);
    expect(install(small("one-more"), false).ok).toBe(false);
    expect(install(small("p3", { version: "2.0.0" }), false).ok).toBe(true);
    storage.setItem(`${PACKAGE_KEYS.PREFIX}p0`, "{broken");
    expect(listPackages()).toHaveLength(MAX_PACKAGES - 1);
  });
});

describe("games with packages", () => {
  const start = () => {
    const source = ruleSourceOf("profile_test", "Test rules", rulesWith());
    expect(useGameStore.getState().startCustomGame({ ...options(source.snapshot), ...source })).toBe(true);
  };

  it("keep the content when the package is switched off or removed", () => {
    usePackageStore.getState().install(tropical(), true);
    start();
    const { progress } = useGameStore.getState();
    useGameStore.setState({
      progress: { ...(progress as NonNullable<typeof progress>), inventory: { ...progress?.inventory, papaya_test: { quantity: 4, freshness: 80 } } },
    });
    useGameStore.getState().saveNow(true);
    usePackageStore.getState().remove("tropical-nights");
    useGameStore.getState().quitToMenu();
    expect(useGameStore.getState().loadCustomGame("slot_test")).toBe(true);
    const { run, rules, progress: loaded } = useGameStore.getState();
    expect(run?.packages).toEqual([{ id: "tropical-nights", name: "Package tropical-nights", version: "1.0.0" }]);
    expect(rules.ingredientById.papaya_test).toMatchObject({ name: "Papaya", cost: papaya.cost });
    expect(loaded?.inventory.papaya_test).toMatchObject({ quantity: 4 });

    // Adopting the rules without the package retires its content instead of deleting it.
    const next = ruleSourceOf("profile_test", "Test rules", rulesWith());
    expect(pendingRuleChanges(run as NonNullable<typeof run>, next.snapshot).length).toBeGreaterThan(0);
    useGameStore.getState().updateRunRules(next);
    const after = useGameStore.getState();
    expect(after.run?.packages).toEqual([]);
    expect(after.rules.ingredients.some((entry) => entry.id === "papaya_test")).toBe(false);
    expect(after.rules.ingredientById.papaya_test).toMatchObject({ name: "Papaya", enabled: false });
    expect(after.progress?.inventory.papaya_test).toMatchObject({ quantity: 4 });
  });

  it("never reach Story Mode", () => {
    usePackageStore.getState().install(tropical(), true);
    useGameStore.getState().startNewGame({ chefName: "Story", restaurantName: "Original", difficulty: "classic", seed: 5 });
    expect(useGameStore.getState().rules).toBe(OFFICIAL_RULES);
    expect(useGameStore.getState().rules.ingredientById.papaya_test).toBeUndefined();
  });
});

describe("scenarios in packages", () => {
  const template = templateById("template_impossible");
  const withScenario = () =>
    read(
      parsePackageFile(
        bundle({ "scenarios/scenarios.json": [{ ...JSON.parse(exportScenario(template as NonNullable<typeof template>)), id: "night_shift", name: "Night Shift" }] }, { ...manifest("stories") }),
      ),
    ).pack;

  it("can be exported and imported again, up to the limit of a package", () => {
    const pack = withScenario();
    const [scenario] = pack.scenarios;
    // Long texts in every language make a file about as large as they get.
    const texts = Object.fromEntries(Array.from({ length: 1000 }, (_, index) => [`Text ${index}`, "あ".repeat(100)]));
    const scenarios = Array.from({ length: PACKAGE_LIMITS.scenarios }, (_, index) => ({ ...scenario, id: `shift_${index}` }));
    const file = exportPackage({ ...pack, scenarios, content: { ...pack.content, locales: { ja: texts, zh: texts } } });
    expect(new Blob([file]).size).toBeGreaterThan(1_000_000);
    expect(read(parsePackageFile(file)).pack.scenarios).toHaveLength(PACKAGE_LIMITS.scenarios);
  });

  it("are offered while the package is in use and cannot be changed", () => {
    usePackageStore.getState().install(withScenario(), true);
    expect(listScenarios().map((scenario) => scenario.id)).toContain("stories:night_shift");
    const store = useScenarioStore.getState();
    store.refresh();
    expect(store.open("stories:night_shift").ok).toBe(true);
    useScenarioStore.getState().change({ name: "Day Shift" });
    const { draft, copiedFrom } = useScenarioStore.getState();
    expect(copiedFrom).toBe("Night Shift");
    expect(draft.id).not.toContain(":");
    expect(useScenarioStore.getState().save().ok).toBe(true);
    expect(loadScenario("stories:night_shift")).toMatchObject({ ok: true, scenario: { name: "Night Shift" } });
    usePackageStore.getState().setEnabled("stories", false);
    expect(loadScenario("stories:night_shift").ok).toBe(false);
    expect(listScenarios().some((scenario) => scenario.name === "Day Shift")).toBe(true);
  });

  it("start games that load without the package", () => {
    usePackageStore.getState().install(withScenario(), true);
    const result = loadScenario("stories:night_shift");
    if (!result.ok) throw new Error(result.error);
    const { id, name, ruleset, objectives, winMode, failures } = result.scenario;
    const source = ruleSourceOf(id, name, ruleset, []);
    expect(useGameStore.getState().startCustomGame({ ...options(ruleset), ...source, scenario: { objectives, winMode, failures } })).toBe(true);
    useGameStore.getState().quitToMenu();
    usePackageStore.getState().remove("stories");
    expect(useGameStore.getState().loadCustomGame("slot_test")).toBe(true);
    expect(useGameStore.getState().run).toMatchObject({ kind: "scenario", profileId: "stories:night_shift" });
  });
});
