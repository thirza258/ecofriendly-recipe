import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { playDay, serviceRound } from "./support/bot";
import { begin, options, rulesWith, timeless } from "./support/customGame";
import { baseSnapshot } from "../src/game/domain/configuration/configDefaults";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import type { RulesetSnapshot } from "../src/game/domain/configuration/configTypes";
import { contentType } from "../src/game/domain/configuration/contentSchema";
import { validateSnapshot } from "../src/game/domain/configuration/configValidation";
import { applyRulesToRun } from "../src/game/domain/runs";
import { pendingRuleChanges } from "../src/game/domain/rulesUpdate";
import { learnSkill, skillStatus } from "../src/game/domain/service";
import type { GameProgress, ProgressionTree } from "../src/game/domain/types";
import { rewardMultiplier } from "../src/game/domain/upgrades";
import { setLanguage } from "../src/game/i18n";
import { RUN_SAVE_KEYS, exportRun, hasBackup, importRun, listRuns, loadRun, saveRun } from "../src/game/services/runSaveService";
import { MORE_INGREDIENTS } from "../src/game/domain/content/moreIngredients";
import { createNewGame } from "../src/game/domain/simulation";
import { presetById } from "../src/game/domain/configuration/configPresets";
import type { ConfigurationProfile } from "../src/game/domain/configuration/configTypes";
import { checksum } from "../src/game/domain/configuration/safeData";
import { CONFIG_KEYS, MAX_PROFILES, hasProfileRoom, loadProfile, profileHistory, saveProfile } from "../src/game/services/configService";
import { readStoryProgress } from "../src/game/domain/progressReader";
import { loadLocalSave, repairGame, saveGameLocal } from "../src/game/services/saveService";
import { useExperimentStore } from "../src/game/stores/experimentStore";
import { useGameStore as store } from "../src/game/stores/gameStore";

const SAVE_KEY = `${RUN_SAVE_KEYS.SAVE_PREFIX}slot_test`;
const BACKUP_KEY = `${RUN_SAVE_KEYS.BACKUP_PREFIX}slot_test`;
const used = () => Object.entries(storage.dump()).reduce((sum, [key, value]) => sum + key.length + value.length, 0);

const botFor = (snapshot: RulesetSnapshot) => {
  const rules = compileRuleset(snapshot);
  return {
    ingredients: rules.ingredients,
    upgradeIds: rules.upgrades.map((entry) => entry.id),
    employeeIds: rules.employees.map((entry) => entry.id),
  };
};
const playDays = (count: number, snapshot = baseSnapshot()) => {
  for (let day = 0; day < count; day++) {
    playDay(store, botFor(snapshot));
    store.getState().nextDay();
  }
};
const storedDay = (version: "latest" | "dayStart" = "latest") => {
  const loaded = loadRun("slot_test", version);
  return loaded.ok ? loaded.file.game.day : null;
};

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  store.setState({
    progress: null,
    run: null,
    rules: OFFICIAL_RULES,
    screen: "menu",
    toasts: [],
    uiModalDepth: 0,
    leaveFailed: false,
  });
});

describe("full storage", () => {
  it("keeps an unsaved game open until the player decides", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    storage.quota = used();
    playDays(2);
    const { progress, run } = store.getState();
    store.getState().quitToMenu();
    expect(store.getState()).toMatchObject({ screen: "gameplay", leaveFailed: true, progress: { day: 3 } });
    // The game can still be taken along as a file.
    const file = store.getState().exportCurrentSave() as string;
    storage.quota = null;
    const imported = importRun(file);
    expect(imported?.ok && timeless(imported.file.game)).toEqual(timeless(progress));
    storage.quota = used();
    store.getState().stayInGame();
    expect(store.getState()).toMatchObject({ screen: "gameplay", leaveFailed: false, run });
    store.getState().quitToMenu(true);
    expect(store.getState()).toMatchObject({ screen: "menu", leaveFailed: false, progress: null, run: null });
  });

  it("does not try again on every tick after a failed autosave", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    store.setState({ eventIntroOpen: false, lastAutosaveMs: 0, toasts: [] });
    storage.quota = 1000;
    for (let index = 0; index < 20; index++) store.getState().tick(0.01);
    expect(store.getState().toasts.filter((toast) => toast.title === "Save failed")).toHaveLength(1);
  });

  it("gives up the backup for the save, but only if that helps", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    playDays(2);
    expect(hasBackup("slot_test")).toBe(true);
    const backup = storage.getItem(BACKUP_KEY);
    const good = storage.getItem(SAVE_KEY) as string;
    // Not even the room of the backup is enough: both stay as they were.
    storage.quota = used();
    playDay(store, botFor(baseSnapshot()));
    expect(store.getState().saveStatus.state).toBe("error");
    expect(storage.getItem(SAVE_KEY) === good).toBe(true);
    expect(storage.getItem(BACKUP_KEY) === backup).toBe(true);
    // Enough with the room of the backup, next to what Story Mode may need.
    storage.quota = used() + 640_000;
    expect(store.getState().saveNow(true)).toBe(true);
    expect(hasBackup("slot_test")).toBe(false);
    expect(storedDay()).toBe(3);
  });

  it("always leaves enough room for Story Mode", () => {
    store.getState().startNewGame({ chefName: "Story", restaurantName: "Original", difficulty: "classic", seed: 99 });
    playDays(2);
    store.getState().quitToMenu();
    const story = store.getState().progress as GameProgress;
    storage.quota = used() + 400_000;
    expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(false);
    expect(storedDay()).toBeNull();
    // A long Story game has 250 dishes in its log and still fits.
    const dish = story.servedLog[0];
    const long = { ...story, servedLog: Array.from({ length: 250 }, () => dish) };
    expect(saveGameLocal(long).ok).toBe(true);
    expect(Object.keys(storage.dump()).sort()).toEqual(
      expect.arrayContaining(["dinnerbits.save.auto.v1", "dinnerbits.save.backup.v1"]),
    );
  });

  describe("with many profiles", () => {
    const profileIds = Array.from({ length: MAX_PROFILES }, (_, index) => `profile_${index}`);
    const profileVersion = (id: string, version: number): ConfigurationProfile => {
      const ruleset = rulesWith({ economy: { startingCoins: 100 + version } });
      const updatedAt = new Date(Date.UTC(2026, 0, 1, version, profileIds.indexOf(id))).toISOString();
      const base = presetById("official_classic") as ConfigurationProfile;
      return { ...base, id, name: id, kind: "custom", parentId: base.id, ruleset, checksum: checksum(ruleset), updatedAt };
    };
    const saveVersions = (ids: string[], count: number) => {
      for (const id of ids) {
        for (let version = 0; version < count; version++) expect(saveProfile(profileVersion(id, version)).ok).toBe(true);
      }
    };
    const versionCounts = () => profileIds.map((id) => profileHistory(id).length);
    const versionTexts = () => Object.entries(storage.dump()).filter(([key]) => key.startsWith(CONFIG_KEYS.HISTORY_PREFIX)).sort();

    it("gives up earlier versions of profiles before a game cannot be saved", () => {
      storage.quota = 5 * 1024 * 1024;
      saveVersions(profileIds, 4);
      // Every profile is there in its last version, and none of them lost all earlier ones.
      for (const id of profileIds) {
        const loaded = loadProfile(id);
        expect(loaded.ok && loaded.profile.ruleset.params.economy.startingCoins).toBe(103);
      }
      expect(Math.min(...versionCounts())).toBeGreaterThan(0);
      expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(true);
      const before = versionCounts();
      playDays(6);
      expect(store.getState().saveStatus.state).toBe("saved");
      expect([storedDay(), storedDay("dayStart")]).toEqual([7, 6]);
      expect(versionCounts().reduce((sum, count) => sum + count)).toBeLessThanOrEqual(before.reduce((sum, count) => sum + count));
      expect(profileIds.every((id) => loadProfile(id).ok)).toBe(true);
    });

    it("takes them from the profile that has the most, the oldest first", () => {
      saveVersions(["profile_0", "profile_1"], 4);
      saveVersions(["profile_2"], 2);
      storage.quota = used() + 640_000 + 40_000;
      expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(true);
      expect(versionCounts().slice(0, 3)).toEqual([2, 3, 1]);
      expect(profileHistory("profile_0").map((version) => version.ruleset.params.economy.startingCoins)).toEqual([102, 101]);
    });

    it("keeps them all if that would not be enough", () => {
      saveVersions(["profile_0", "profile_1"], 3);
      const before = versionTexts();
      storage.quota = used() + 10_000;
      expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(false);
      expect(versionTexts()).toEqual(before);
      expect(before).toHaveLength(2);
    });
  });

  it("stores the log of dishes as rows and still reads it as objects", () => {
    const { run, game } = begin(baseSnapshot());
    store.getState().startCustomGame(options(baseSnapshot()));
    playDays(1);
    const text = storage.getItem(SAVE_KEY) as string;
    expect(text).not.toContain("timeTakenMinutes");
    const log = store.getState().progress?.servedLog;
    expect(log?.length).toBeGreaterThan(3);
    const loaded = loadRun("slot_test");
    expect(loaded.ok && loaded.file.game.servedLog).toEqual(log);
    // The plain form is accepted as well, for files edited by hand.
    const plain = JSON.parse(exportRun(run, game));
    plain.game.servedLog = structuredClone(log);
    const imported = importRun(JSON.stringify(plain));
    expect(imported?.ok && imported.file.game.servedLog).toEqual(log);
    // Damaged rows are dropped one by one.
    plain.game.servedLog = [["x"], null, 5, [], structuredClone(log)?.[0]];
    const repaired = importRun(JSON.stringify(plain));
    expect(repaired?.ok && repaired.file.game.servedLog).toEqual(log?.slice(0, 1));
  });
});

describe("backups and other tabs", () => {
  it("goes back to the backup without losing the newer save, even after a reload", async () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    playDays(3);
    store.getState().quitToMenu();
    expect([storedDay(), storedDay("dayStart")]).toEqual([4, 3]);
    // A fresh copy of the modules knows nothing about earlier saves, like a reloaded page.
    vi.resetModules();
    const fresh = await import("../src/game/stores/gameStore");
    expect(fresh.useGameStore.getState().loadCustomGame("slot_test", "dayStart")).toBe(true);
    expect([storedDay(), storedDay("dayStart")]).toEqual([3, 4]);
    fresh.useGameStore.getState().quitToMenu();
    // Changing one's mind brings the newer save back.
    fresh.useGameStore.getState().loadCustomGame("slot_test", "dayStart");
    expect(fresh.useGameStore.getState().progress?.day).toBe(4);
  });

  it("does not overwrite what another tab has saved since", async () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    vi.resetModules();
    const other = (await import("../src/game/stores/gameStore")).useGameStore;
    await new Promise((resolve) => setTimeout(resolve, 5));
    other.getState().loadCustomGame("slot_test");
    playDay(other, botFor(baseSnapshot()));
    other.getState().nextDay();
    const newer = storage.getItem(SAVE_KEY);
    expect(store.getState().saveNow(true)).toBe(false);
    expect(store.getState().saveStatus.error).toContain("another tab");
    expect(storage.getItem(SAVE_KEY) === newer).toBe(true);
    // Leaving asks first, and loading the game again continues from the newer save.
    store.getState().quitToMenu();
    expect(store.getState().leaveFailed).toBe(true);
    store.getState().quitToMenu(true);
    store.getState().loadCustomGame("slot_test");
    expect(store.getState().progress?.day).toBe(2);
    expect(store.getState().saveNow(true)).toBe(true);
  });

  it("adds experiments to those from other tabs", async () => {
    const experiment = (id: string) => ({ ...sample, id });
    const { testDish } = await import("../src/game/domain/laboratory");
    const recipe = [{ ingredientId: "salt", quantity: 1, freshness: 100 }];
    const [result] = testDish(recipe, ["grandma_mabel"], 1, OFFICIAL_RULES);
    const sample = {
      id: "",
      name: "Dish",
      createdAt: new Date().toISOString(),
      profileId: "p",
      profileName: "P",
      checksum: "",
      seed: 1,
      recipe,
      flavors: result.evaluation.calculation.flavors,
      quality: 1,
      results: [],
    } as unknown as Parameters<ReturnType<typeof useExperimentStore.getState>["record"]>[0];
    expect(useExperimentStore.getState().record(experiment("experiment_a")).ok).toBe(true);
    vi.resetModules();
    const other = (await import("../src/game/stores/experimentStore")).useExperimentStore;
    other.getState().record(experiment("experiment_b"));
    useExperimentStore.getState().record(experiment("experiment_c"));
    expect(useExperimentStore.getState().experiments.map((entry) => entry.id)).toEqual([
      "experiment_c",
      "experiment_b",
      "experiment_a",
    ]);
    other.getState().remove("experiment_a");
    expect(other.getState().experiments.map((entry) => entry.id)).toEqual(["experiment_c", "experiment_b"]);
  });

  it("lists what the records say when their index is out of date", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    const old = storage.getItem(RUN_SAVE_KEYS.INDEX_KEY) as string;
    playDays(1);
    storage.setItem(RUN_SAVE_KEYS.INDEX_KEY, old);
    expect(listRuns()).toMatchObject([{ slotId: "slot_test", day: 2 }]);
    // A damaged record keeps its name in the list.
    storage.setItem(SAVE_KEY, "{ damaged");
    expect(listRuns()).toMatchObject([{ name: "Test game", day: 1 }]);
    storage.removeItem(RUN_SAVE_KEYS.INDEX_KEY);
    expect(listRuns()).toMatchObject([{ name: "Damaged save" }]);
  });

  it("stores the open game before an imported one takes its place", () => {
    const { run, game } = begin(baseSnapshot(), { slotId: "slot_file", name: "From a file" });
    const file = exportRun(run, game);
    store.getState().startCustomGame(options(baseSnapshot()));
    store.setState((state) => ({ progress: { ...(state.progress as GameProgress), coins: 4321 } }));
    expect(store.getState().importSaveText(file)).toBe(true);
    expect(store.getState().run?.name).toBe("From a file");
    const kept = loadRun("slot_test");
    expect(kept.ok && kept.file.game.coins).toBe(4321);
  });

  it("does not count unreadable profiles as used places", () => {
    for (let index = 0; index < MAX_PROFILES; index++) storage.setItem(`dinnerbits.config.profile.broken_${index}`, "{ damaged");
    expect(hasProfileRoom()).toBe(true);
  });
});

describe("rules that no longer include what a game owns", () => {
  const path = (id: string): ProgressionTree => ({
    id,
    name: `Path ${id}`,
    description: "",
    icon: "star",
    accent: "#ffffff",
    nodes: [
      { id: `${id}_one`, name: "One", description: "", cost: 1, requires: [], skills: { reward: 0.5 } },
      { id: `${id}_two`, name: "Two", description: "", cost: 1, requires: [`${id}_one`], skills: { reward: 0.5 } },
    ],
  });
  const source = (snapshot: RulesetSnapshot) => ({ profileId: "p", profileName: "P", snapshot, packages: [] });

  it("keeps learned skills in effect, but offers no more of their path", () => {
    const withPath = rulesWith({ progression: { trees: true } }, (content) => content.trees.push(path("old")));
    const { run, game, session } = begin(withPath);
    const rich = { ...game, ext: { ...game.ext!, skillPoints: 5 } };
    const learned = learnSkill(rich, session, "old_one").game;
    const pay = rewardMultiplier(learned, session.rules);
    const next = applyRulesToRun(run, learned, source(rulesWith({ progression: { trees: true } })));
    const rules = compileRuleset(next.run.snapshot);
    expect(rules.trees.some((tree) => tree.id === "old")).toBe(false);
    expect(rewardMultiplier(next.game, rules)).toBeCloseTo(pay);
    expect(skillStatus(next.game, "old_one", rules)).toBe("learned");
    expect(skillStatus(next.game, "old_two", rules)).toBe("locked");
    saveRun(next.run, next.game);
    const loaded = loadRun("slot_test");
    expect(loaded.ok && loaded.file.game.ext?.skills).toEqual(["old_one"]);
  });

  it("keeps a learned skill that was taken out of a path which still exists", () => {
    const withPath = rulesWith({ progression: { trees: true } }, (content) => content.trees.push(path("old")));
    const { run, game, session } = begin(withPath);
    const rich = { ...game, ext: { ...game.ext!, skillPoints: 5 } };
    const learned = learnSkill(learnSkill(rich, session, "old_one").game, session, "old_two").game;
    const pay = rewardMultiplier(learned, session.rules);
    const shorter = rulesWith({ progression: { trees: true } }, (content) => {
      const tree = path("old");
      content.trees.push({ ...tree, nodes: tree.nodes.slice(0, 1) });
    });
    const next = applyRulesToRun(run, learned, source(shorter));
    const rules = compileRuleset(next.run.snapshot);
    expect(rewardMultiplier(next.game, rules)).toBeCloseTo(pay);
    expect(rules.trees.find((tree) => tree.id === "old")?.nodes.map((node) => node.id)).toEqual(["old_one"]);
    expect(validateSnapshot(next.run.snapshot).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(pendingRuleChanges(next.run, shorter)).toEqual([]);
    saveRun(next.run, next.game);
    const loaded = loadRun("slot_test");
    expect(loaded.ok && loaded.file.game.ext?.skills).toEqual(["old_one", "old_two"]);
    // Applying again changes nothing, and the full path takes the skill back.
    const again = applyRulesToRun(next.run, next.game, source(shorter));
    expect(again.run.snapshot).toEqual(next.run.snapshot);
    const back = applyRulesToRun(next.run, next.game, source(withPath));
    expect(back.run.snapshot).toEqual(withPath);
  });

  it("keeps staff, stock, and today's weather beyond the length of a list, through any file", () => {
    const { max } = contentType("employees");
    const template = baseSnapshot().content.employees[0];
    const team = (prefix: string, size: number) =>
      Array.from({ length: size }, (_, index) => ({ ...template, id: `${prefix}_${index}`, name: `${prefix} ${index}` }));
    const before = rulesWith({ weather: { enabled: true } }, (content) => {
      content.employees = team("old", max);
      content.weather = [{ ...content.weather[0], id: "old_fog", weight: 1 }];
      content.start.staff = { old_39: 2 };
    });
    const { run, game } = begin(before);
    expect(game.ext?.weatherId).toBe("old_fog");
    const next = applyRulesToRun(run, game, source(rulesWith({}, (content) => (content.employees = team("new", max)))));
    expect(next.run.snapshot.content.employees).toHaveLength(max + 1);
    expect(validateSnapshot(next.run.snapshot).filter((issue) => issue.severity === "error")).toEqual([]);
    const imported = importRun(exportRun(next.run, next.game));
    if (!imported?.ok) throw new Error(imported?.error);
    expect(imported.file.game.employees).toEqual({ old_39: { level: 2, days: 0 } });
    expect(imported.file.game.ext?.weatherId).toBe("old_fog");
    // Nothing is left to apply, and entries nobody uses do not pile up.
    expect(pendingRuleChanges(next.run, rulesWith({}, (content) => (content.employees = team("new", max))))).toEqual([]);
  });

  it("keeps what a kept entry refers to, together with its translation", () => {
    const before = rulesWith({}, (content) => {
      content.categories.push({ ...content.categories[0], key: "moon", label: "Moon food" });
      content.ingredients.push({ ...content.ingredients[0], id: "moon_salt", name: "Moon Salt", category: "moon" });
      content.ingredients.push({ ...content.ingredients[0], id: "never_owned", name: "Never Owned" });
      content.start.stock.push({ ingredientId: "moon_salt", quantity: 3 });
      content.locales = { es: { "Moon Salt": "Sal lunar", "Never Owned": "Nunca" } };
    });
    const { run, game } = begin(before);
    const owned = { ...game, inventory: { moon_salt: game.inventory.moon_salt }, discovered: [] };
    const { snapshot } = applyRulesToRun(run, owned, source(baseSnapshot())).run;
    expect(snapshot.content.ingredients.map((entry) => entry.id)).not.toContain("never_owned");
    expect(snapshot.content.categories.map((entry) => entry.key)).toContain("moon");
    expect(snapshot.content.locales).toEqual({ es: { "Moon Salt": "Sal lunar" } });
  });
});

describe("Story saves from before an update", () => {
  it("load in the middle of service, and the open order can be served", () => {
    // Written by the game before custom games and star guests existed. The log is cut to four dishes.
    const text = readFileSync(new URL("./fixtures/original-save.json", import.meta.url), "utf8");
    const old = JSON.parse(text).game as GameProgress;
    expect(old).not.toHaveProperty("stories");
    storage.setItem("dinnerbits.save.auto.v1", text);
    store.getState().continueGame();
    const game = () => store.getState().progress as GameProgress;

    const without = (value: object, ...keys: string[]) =>
      Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
    expect(game()).toMatchObject(without(old, "customers", "lastSavedAt"));
    // Greetings and riddles are always worded anew when a game is loaded.
    expect(game().customers).toMatchObject(old.customers.map((guest) => without(guest, "riddle", "relationshipNote")));

    const pot = old.slots.find((slot) => slot.phase === "cooking") as GameProgress["slots"][number];
    const phase = () => game().slots.find((slot) => slot.id === pot.id)?.phase;
    for (let step = 0; step < 200 && phase() !== "ready"; step++) store.getState().tick(0.25);
    store.getState().serveDish(pot.id);
    expect(game().servedLog).toHaveLength(old.servedLog.length + 1);
    expect(game().servedLog.find((dish) => dish.customerId === pot.visitId)?.score).toBeGreaterThan(0);
  });

  it("get a sample of the new ingredients they have already reached", () => {
    const added = new Set(MORE_INGREDIENTS.map((entry) => entry.id));
    const game = createNewGame({ chefName: "Ada", restaurantName: "Old Pot", difficulty: "classic", seed: 5 }, OFFICIAL_RULES);
    const reached = OFFICIAL_RULES.ingredients.filter((entry) => entry.unlockLevel <= 4 && !added.has(entry.id));
    const old = {
      ...game,
      level: 4,
      reputation: 320,
      inventory: Object.fromEntries(reached.map((entry, index) => [entry.id, { quantity: index, freshness: 60 }])),
    };
    const loaded = repairGame(JSON.parse(JSON.stringify(old)));
    for (const entry of reached) expect(loaded?.inventory[entry.id]).toEqual(old.inventory[entry.id]);
    for (const entry of MORE_INGREDIENTS) {
      const stock = loaded?.inventory[entry.id];
      if (entry.unlockLevel > 4) expect(stock, entry.id).toBeUndefined();
      else expect(stock?.quantity, entry.id).toBeGreaterThanOrEqual(OFFICIAL_RULES.params.progression.unlockStock);
    }
    // Used up means used up: the samples come only once.
    const later = { ...(loaded as GameProgress), inventory: { ...loaded?.inventory, egg: { quantity: 0, freshness: 0 } } };
    expect(repairGame(JSON.parse(JSON.stringify(later)))?.inventory.egg.quantity).toBe(0);
  });
});

describe("damaged files", () => {
  const { run, game } = begin(baseSnapshot());
  const file = () => JSON.parse(exportRun(run, game));

  it("adds up the days of a save from before the totals existed", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    playDays(3);
    const { run: current, progress } = store.getState();
    const old = JSON.parse(exportRun(current!, progress!));
    expect(old.game.ext.totals.days).toBe(3);
    delete old.game.ext.totals;
    const imported = importRun(JSON.stringify(old));
    if (!imported?.ok) throw new Error(imported?.error);
    expect(imported.file.game.ext?.totals).toEqual(progress?.ext?.totals);
  });

  it("repairs a craving that is not a range", () => {
    const damaged = file();
    damaged.game.customers = [
      {
        id: "guest_1",
        archetypeId: "grandma_mabel",
        seatIndex: 0,
        state: "waiting",
        patience: 50,
        maxPatience: 80,
        target: { salty: 1, sweet: null, sour: { min: "x" }, umami: { min: 2, max: 4, weight: 1 } },
        riddle: { text: "Hm", hints: [] },
      },
    ];
    const imported = importRun(JSON.stringify(damaged));
    if (!imported?.ok) throw new Error(imported?.error);
    const [guest] = imported.file.game.customers;
    expect(guest.target.salty).toEqual({ min: 0, max: 0, weight: 0 });
    expect(guest.target.umami).toEqual({ min: 2, max: 4, weight: 1 });
    const { rules } = begin(baseSnapshot());
    expect(() => store.setState({ progress: imported.file.game, run, rules })).not.toThrow();
  });

  it("limits the numbers of an event that is part of the save", () => {
    const damaged = file();
    damaged.game.event = { ...baseSnapshot().content.events[0], spawnMultiplier: 1e300, rewardMultiplier: -5 };
    const imported = importRun(JSON.stringify(damaged));
    if (!imported?.ok) throw new Error(imported?.error);
    const { fields } = contentType("events");
    expect(imported.file.game.event).toMatchObject({
      spawnMultiplier: (fields.spawnMultiplier as { max: number }).max,
      rewardMultiplier: (fields.rewardMultiplier as { min: number }).min,
    });
  });
});

/** An account has no password, so its saves are read more strictly than those of this browser. */
describe("Story Mode saves from an account", () => {
  const reads = (save: unknown) => {
    const repaired = repairGame(JSON.parse(JSON.stringify(save))) as GameProgress;
    expect(readStoryProgress(repaired)).toEqual(repaired);
  };

  it("lose nothing", () => {
    for (const [language, difficulty] of [["en", "cozy"], ["ja", "chaotic"]] as const) {
      setLanguage(language);
      store.getState().startNewGame({ chefName: "Ünï Çhef", restaurantName: "Café 八", difficulty, seed: 99 });
      for (let day = 1; day <= 6; day++) {
        // In the middle of the day there are guests, dishes, and scenes to carry over.
        for (let step = 0; step < 240 && !store.getState().progress?.pendingReport; step++) {
          store.getState().tick(1);
          if (step % 40 === 0) {
            serviceRound(store, botFor(baseSnapshot()));
            reads(store.getState().progress);
          }
        }
        playDay(store, botFor(baseSnapshot()));
        reads(store.getState().progress);
        store.getState().nextDay();
        reads(loadLocalSave("auto")?.game);
      }
      expect(store.getState().progress?.day).toBe(7);
    }
    reads(JSON.parse(readFileSync(new URL("./fixtures/original-save.json", import.meta.url), "utf8")).game);
  });

  it("cannot bring in anything that the game does not know", () => {
    store.getState().startNewGame({ chefName: "Chef", restaurantName: "Diner", difficulty: "classic", seed: 5 });
    playDays(2);
    const game = store.getState().progress as GameProgress;
    const junk = [null, 7, "text", [], {}, [[]], { id: {} }, "<script>", 1e308, -1e308, "x".repeat(20_000)];
    for (const key of Object.keys(game) as Array<keyof GameProgress>) {
      for (const value of junk) {
        const repaired = repairGame(JSON.parse(JSON.stringify({ ...game, [key]: value })));
        const read = repaired && readStoryProgress(repaired);
        if (!read) continue;
        expect(Object.keys(read).filter((entry) => !(entry in game)), `${key}`).toEqual([]);
        expect(JSON.stringify(read).length, `${key}`).toBeLessThan(400_000);
        // The game must be able to go on with it.
        store.getState().loadEnvelope({ version: read.version, savedAt: "2030-01-01T00:00:00.000Z", game: read });
        for (let step = 0; step < 5; step++) store.getState().tick(1);
        const { progress } = store.getState();
        expect(progress && [progress.coins, progress.day, progress.timeMinute].every(Number.isFinite), `${key}`).toBe(true);
      }
    }
  });
});
