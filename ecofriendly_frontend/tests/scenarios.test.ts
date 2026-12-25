import { beforeEach, describe, expect, it } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { goals, options, rulesWith } from "./support/customGame";
import { createAutopilot, type CookSkill } from "../src/game/domain/autopilot";
import { CLASSIC_PRESET_ID, presetById } from "../src/game/domain/configuration/configPresets";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import type { ConfigurationProfile, ScenarioDefinition } from "../src/game/domain/configuration/configTypes";
import { hasErrors, validateSnapshot } from "../src/game/domain/configuration/configValidation";
import { canonicalJson } from "../src/game/domain/configuration/safeData";
import { describeObjective, failureStanding } from "../src/game/domain/goals";
import { createRun } from "../src/game/domain/runs";
import { exportScenario, parseScenarioFile, readScenario, scenarioRecord, validateGoals } from "../src/game/domain/scenarios";
import { BLANK_TEMPLATE_ID, TEMPLATE_IDS, scenarioTemplates, templateById } from "../src/game/domain/scenarioTemplates";
import { MAX_SCENARIOS, SCENARIO_KEYS, listScenarios, loadScenario } from "../src/game/services/scenarioService";
import { useGameStore } from "../src/game/stores/gameStore";
import { hasUnsavedScenario, useScenarioStore } from "../src/game/stores/scenarioStore";
import { loadExtendedTexts, setLanguage, t } from "../src/game/i18n";

const template = (id: string) => templateById(id) as ScenarioDefinition;
const store = () => useScenarioStore.getState();
const storedKeys = () => Object.keys(storage.dump()).filter((key) => key.startsWith(SCENARIO_KEYS.PREFIX));

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  store().refresh();
  store().open(BLANK_TEMPLATE_ID);
  useGameStore.setState({ progress: null, run: null, rules: OFFICIAL_RULES, screen: "menu", toasts: [], uiModalDepth: 0 });
});

describe("scenario templates", () => {
  it("cover the ten kinds of restaurant from the design document", () => {
    expect(scenarioTemplates().map((scenario) => scenario.name)).toEqual(
      expect.arrayContaining([
        "Small Family Restaurant",
        "Luxury Fine Dining",
        "Street Food Stall",
        "Dessert Shop",
        "Seafood Restaurant",
        "Vegetarian Restaurant",
        "Extreme Cooking Challenge",
        "Zero-Waste Restaurant",
        "Unlimited Creative Kitchen",
        "Custom Restaurant",
      ]),
    );
    expect(scenarioTemplates()).toHaveLength(TEMPLATE_IDS.length);
  });

  it.each(TEMPLATE_IDS.map((id) => [id]))("%s can be played as it is", (id) => {
    const scenario = template(id);
    expect(validateSnapshot(scenario.ruleset).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(validateGoals(scenario, scenario.ruleset).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(scenario.description.length).toBeGreaterThan(20);
    expect(Object.isFrozen(scenario.ruleset.params.economy)).toBe(true);
    const rules = compileRuleset(scenario.ruleset);
    expect(rules.customers.length).toBeGreaterThan(0);
    expect(rules.ingredients.length).toBeGreaterThan(2);
  });

  it("include The Impossible Restaurant exactly as described", () => {
    const { ruleset, objectives, failures, winMode } = template("template_impossible");
    const { run, game } = createRun(options(ruleset, { scenario: { objectives, winMode, failures } }));
    expect(game.coins).toBe(100);
    expect(Object.values(game.inventory).filter((item) => item.quantity > 0)).toHaveLength(3);
    expect(game.slots).toHaveLength(1);
    expect(ruleset.params.restaurant.tables).toBe(4);
    expect(ruleset.params.difficulty.patience).toBeCloseTo(0.7);
    expect(run.objectives.map((goal) => [goal.type, goal.target])).toEqual([
      ["earn", 2000],
      ["stars", 3],
      ["serve", 30],
      ["noClosures", expect.any(Number)],
    ]);
    expect(run.failures.map((failure) => failure.type)).toEqual(["bankruptcy", "reputation", "losses"]);
    expect(run.failures.find((failure) => failure.type === "losses")?.value).toBe(3);
  });

  // One seed can bring a first day that nobody survives, so an expert gets three tries.
  it.each(TEMPLATE_IDS.filter((id) => template(id).objectives.length > 0).map((id) => [id]))("%s can be won", (id) => {
    const { ruleset, objectives, failures, winMode } = template(id);
    const play = (seed: number, skill: CookSkill) => {
      const pilot = createAutopilot({ ...options(ruleset, { seed, scenario: { objectives, winMode, failures } }), skill });
      for (let day = 0; day < 15 && pilot.outcome === "playing"; day++) pilot.playDay();
      return pilot.outcome;
    };
    const outcomes = [1, 2, 3].map((seed) => play(seed, "expert"));
    expect(outcomes.filter((outcome) => outcome === "won").length).toBeGreaterThanOrEqual(2);
  });
});

describe("scenario goals", () => {
  const check = (setup: ReturnType<typeof goals>, params = {}) =>
    validateGoals(setup, rulesWith(params, (content) => {
      content.ingredients[0].enabled = false;
      content.start.stock = [];
    })).map((issue) => `${issue.severity} ${issue.path}: ${issue.message}`);

  it("are checked for things that can never happen", () => {
    const found = check(
      goals(
        [
          { type: "guest", target: 3, subject: "nobody" },
          { type: "ingredient", target: 3, subject: rulesWith().content.ingredients[0].id },
          { type: "survive", target: 30 },
          { type: "serve", target: 500 },
          { type: "earn", target: -5 },
          { type: "stars", target: 3, byDay: 40 },
        ],
        [{ type: "days", value: 10 }, { type: "losses", value: 0 }],
      ),
      { limits: { dailyOrders: 20 } },
    );
    expect(found).toEqual([
      expect.stringContaining("error scenario/goals/goal_0: Choose a guest"),
      expect.stringContaining("error scenario/goals/goal_1: This ingredient is switched off"),
      expect.stringContaining("error scenario/goals/goal_2: There are only 10 days"),
      expect.stringContaining("error scenario/goals/goal_3: The daily order limit allows only 200"),
      expect.stringContaining("error scenario/goals/goal_4:"),
      expect.stringContaining("warning scenario/goals/goal_5: The run ends on day 10"),
      expect.stringContaining("error scenario/failures/limit_1:"),
    ]);
  });

  it("warn when nothing can be won or a day is already enough", () => {
    expect(check(goals([]))).toEqual([expect.stringContaining("Without goals the scenario cannot be won")]);
    expect(check(goals([{ type: "satisfaction", target: 80 }]))).toEqual([expect.stringContaining("the first day can already win")]);
    expect(check(goals([{ type: "satisfaction", target: 80 }, { type: "survive", target: 5 }]))).toEqual([]);
    const either = goals([{ type: "satisfaction", target: 80 }, { type: "survive", target: 5 }], [], "any");
    expect(check(either)).toEqual([expect.stringContaining("goal_0: One goal is enough to win")]);
  });

  it("say how close a loss is", () => {
    const { game } = createRun(options(rulesWith({ economy: { startingCoins: 50 } }), { scenario: goals([], [{ type: "lostGuests", value: 5 }, { type: "days", value: 9 }]) }));
    expect(failureStanding({ id: "a", type: "lostGuests", value: 5 }, game)).toEqual({ now: 0, limit: 5 });
    expect(failureStanding({ id: "b", type: "days", value: 9 }, game)).toMatchObject({ limit: 9 });
    expect(describeObjective({ id: "c", type: "serve", target: 60, byDay: 5, subject: "" }, OFFICIAL_RULES)).toBe("Serve 60 guests (by day 5)");
  });
});

describe("scenario files", () => {
  const source = () => ({ ...template("template_street_food"), id: "scenario_shared", name: "Night Market", author: "Rosa", version: "1.2.0" });

  it("survive a round trip", () => {
    const result = parseScenarioFile(exportScenario(source()));
    if (!result.ok) throw new Error(result.error);
    expect(result.issues).toEqual([]);
    expect(result.scenario).toMatchObject({ name: "Night Market", author: "Rosa", version: "1.2.0", winMode: "all" });
    expect(result.scenario.objectives).toEqual(source().objectives);
    expect(result.scenario.failures).toEqual(source().failures);
    expect(canonicalJson(result.scenario.ruleset)).toBe(canonicalJson(source().ruleset));
  });

  it("are refused when they are something else, too new, or damaged", () => {
    const record = scenarioRecord(source());
    expect(parseScenarioFile("[]").ok).toBe(false);
    expect(parseScenarioFile(JSON.stringify({ ...record, format: "dinnerbits-profile" })).ok).toBe(false);
    expect(parseScenarioFile(JSON.stringify({ ...record, schemaVersion: 2 }))).toMatchObject({ error: expect.stringContaining("newer version") });
    expect(parseScenarioFile(JSON.stringify({ ...record, ruleset: null })).ok).toBe(false);
  });

  it("keep only known fields and safe values", () => {
    const result = readScenario({
      ...scenarioRecord(source()),
      name: "Night\u202E Market\u0000",
      onload: "alert(1)",
      objectives: [
        { id: "goal", type: "earn", target: 10, byDay: 2, subject: "", script: "x" },
        { id: "__proto__", type: "earn", target: 10 },
        { id: "goal_2", type: "constructor", target: 10 },
        ...Array.from({ length: 30 }, (_, index) => ({ id: `extra_${index}`, type: "serve", target: 1 })),
      ],
      thumbnail: { theme: "nowhere", accent: "url(x)", icon: "javascript" },
    });
    if (!result.ok) throw new Error(result.error);
    const { scenario } = result;
    expect(scenario.name).toBe("Night Market");
    expect(scenario).not.toHaveProperty("onload");
    expect(scenario.objectives[0]).toEqual({ id: "goal", type: "earn", target: 10, byDay: 2, subject: "" });
    expect(scenario.objectives.length).toBeLessThanOrEqual(12);
    expect(scenario.objectives.every((goal) => goal.type === "earn" || goal.type === "serve")).toBe(true);
    expect(scenario.thumbnail.accent).toMatch(/^#[0-9a-f]{6}$/);
    expect(scenario.thumbnail.theme).toBe("cozy_cottage");
  });
});

describe("the scenario editor", () => {
  it("creates, saves, copies, and deletes scenarios", () => {
    const profile = presetById("official_hardcore") as ConfigurationProfile;
    store().startFromProfile(profile);
    expect(store().draft.ruleset).toBe(profile.ruleset);
    store().change({ name: "Hard Times", objectives: goals([{ type: "serve", target: 20 }]).objectives });
    expect(hasUnsavedScenario(store())).toBe(true);
    expect(store().save()).toEqual({ ok: true });
    expect(hasUnsavedScenario(store())).toBe(false);
    const { id } = store().draft;
    expect(loadScenario(id)).toMatchObject({ ok: true, scenario: { name: "Hard Times", parentId: "official_hardcore" } });
    expect(store().startFrom(id).ok).toBe(true);
    expect(store().draft).toMatchObject({ name: "Hard Times copy" });
    expect(store().draft.id).not.toBe(id);
    store().remove(id);
    expect(loadScenario(id).ok).toBe(false);
    expect(listScenarios().filter((scenario) => !templateById(scenario.id))).toHaveLength(1);
  });

  it("never changes a template: the first edit continues in a copy", () => {
    const before = canonicalJson(template("template_family"));
    store().open("template_family");
    store().edit((rules) => ({ ...rules, params: { ...rules.params, economy: { ...rules.params.economy, startingCoins: 5 } } }));
    expect(store().copiedFrom).toBe("Small Family Restaurant");
    expect(store().draft).toMatchObject({ parentId: "template_family", name: "Small Family Restaurant copy" });
    expect(store().draft.id).not.toBe("template_family");
    expect(canonicalJson(template("template_family"))).toBe(before);
    // "Reset" leads back to the template.
    expect(store().original).toBe(template("template_family").ruleset);
    expect(storedKeys()).toEqual([]);
    expect(store().save().ok).toBe(true);
    expect(storedKeys()).toHaveLength(1);
  });

  it("undoes goals and rules in one history", () => {
    store().startFromProfile(presetById(CLASSIC_PRESET_ID) as ConfigurationProfile);
    const start = store().draft;
    store().change({ winMode: "any" });
    store().edit((rules) => ({ ...rules, params: { ...rules.params, economy: { ...rules.params.economy, startingCoins: 5 } } }));
    store().undo();
    expect(store().draft.ruleset).toBe(start.ruleset);
    expect(store().draft.winMode).toBe("any");
    store().undo();
    expect(store().draft.winMode).toBe("all");
    store().redo();
    store().redo();
    expect(store().draft.ruleset.params.economy.startingCoins).toBe(5);
    expect(store().redoStack).toEqual([]);
  });

  it("undoes names, and goes back to an untouched copy of a template", async () => {
    setLanguage("es");
    await loadExtendedTexts();
    store().open("template_family");
    store().change({ name: "Mi restaurante" });
    store().change({ description: "Otra" });
    const { id } = store().draft;
    expect(t(template("template_family").description)).not.toBe(template("template_family").description);
    store().undo();
    expect(store().draft).toMatchObject({ id, name: "Mi restaurante", description: t(template("template_family").description), author: "" });
    store().undo();
    expect(store().draft).toMatchObject({ id, name: t("{name} copy", { name: t("Small Family Restaurant") }), author: "" });
    expect(store().draft.ruleset).toBe(template("template_family").ruleset);
    store().redo();
    expect(store().draft.name).toBe("Mi restaurante");
    setLanguage("en");
  });

  it("still lists what was repaired when an imported scenario is opened", () => {
    store().startFrom("template_dessert");
    const record = JSON.parse(store().exportText(store().draft.id) as string);
    record.checksum = "";
    record.ruleset.params.economy.startingCoins = "many";
    expect(store().importText(JSON.stringify(record)).ok).toBe(true);
    const { draft, readIssues } = store();
    expect(readIssues.length).toBeGreaterThan(0);
    store().open(draft.id);
    expect(store().readIssues).toEqual(readIssues);
    store().open("template_family");
    expect(store().readIssues).toEqual([]);
  });

  it("imports next to what is there and keeps the old version when storage is full", () => {
    store().startFrom("template_dessert");
    const { id } = store().draft;
    const text = store().exportText(id) as string;
    expect(store().importText(text).ok).toBe(true);
    expect(store().draft.id).not.toBe(id);
    expect(store().draft.name).not.toBe(template("template_dessert").name);
    expect(storedKeys()).toHaveLength(2);

    const before = storage.dump();
    expect(store().importText("{}").ok).toBe(false);
    storage.quota = 10;
    store().change({ description: "Changed" });
    expect(store().save().ok).toBe(false);
    expect(store().importText(text).ok).toBe(false);
    expect(storage.dump()).toEqual(before);
  });

  it("limits how many are kept", () => {
    store().startFrom(BLANK_TEMPLATE_ID);
    const text = store().exportText(store().draft.id) as string;
    for (let count = 1; count < MAX_SCENARIOS; count++) expect(store().importText(text).ok).toBe(true);
    expect(store().importText(text).ok).toBe(false);
    const { draft } = store();
    expect(store().startFrom(BLANK_TEMPLATE_ID).ok).toBe(false);
    expect(store().startFromProfile(presetById(CLASSIC_PRESET_ID) as ConfigurationProfile).ok).toBe(false);
    expect(store().draft).toBe(draft);
    expect(storedKeys()).toHaveLength(MAX_SCENARIOS);
  });

  it("does not disturb a running game or Story Mode", () => {
    const { startNewGame, quitToMenu, startCustomGame, loadCustomGame } = useGameStore.getState();
    startNewGame({ chefName: "Story", restaurantName: "Original", difficulty: "classic", seed: 5 });
    quitToMenu();
    const story = storage.getItem("dinnerbits.save.auto.v1");
    store().startFrom("template_family");
    const { id, name, ruleset, objectives, winMode, failures } = store().draft;
    expect(startCustomGame(options(ruleset, { profileId: id, profileName: name, scenario: { objectives, winMode, failures } }))).toBe(true);
    quitToMenu();
    store().change({ objectives: [] });
    store().save();
    store().remove(id);
    expect(loadCustomGame("slot_test")).toBe(true);
    expect(useGameStore.getState().run?.objectives).toEqual(objectives);
    expect(storage.getItem("dinnerbits.save.auto.v1")).toBe(story);
  });

  it("is the same scenario for the same seed", () => {
    const { ruleset, objectives, winMode, failures } = template("template_vegetarian");
    const days = () => {
      const pilot = createAutopilot({ ...options(ruleset, { seed: 77, eventSeed: 9, scenario: { objectives, winMode, failures } }), skill: "average" });
      return Array.from({ length: 3 }, () => pilot.playDay());
    };
    expect(days()).toEqual(days());
    expect(hasErrors(validateSnapshot(ruleset))).toBe(false);
  });
});
