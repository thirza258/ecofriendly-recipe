import { beforeEach, describe, expect, it } from "vitest";
import { fetchCalls, resetBrowserEnv, storage } from "./support/browserEnv";
import { playDay } from "./support/bot";
import { begin, goals, options, rulesWith, timeless } from "./support/customGame";
import { createAutopilot, playAutopilotDay } from "../src/game/domain/autopilot";
import { baseSnapshot } from "../src/game/domain/configuration/configDefaults";
import { officialPresets, presetById } from "../src/game/domain/configuration/configPresets";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import type { RulesetSnapshot } from "../src/game/domain/configuration/configTypes";
import { MAX_INVENTORY_FACTOR, addToTotals, emptyLedgerDay, emptyTotals, inventoryValue } from "../src/game/domain/bookkeeping";
import {
  applyGoals,
  describeFailure,
  describeObjective,
  describeOutcome,
  FAILURE_TYPES,
  objectiveHolds,
  OBJECTIVE_TYPES,
} from "../src/game/domain/goals";
import { sellQuote } from "../src/game/domain/market";
import { applyRulesToRun, createRun, resolveSeed } from "../src/game/domain/runs";
import * as service from "../src/game/domain/service";
import { beginNextDay } from "../src/game/domain/simulation";
import type { CustomProgress, GameProgress } from "../src/game/domain/types";
import { setLanguage } from "../src/game/i18n";
import {
  MAX_RUN_SLOTS,
  RUN_SAVE_KEYS,
  exportRun,
  importRun,
  listRuns,
  loadRun,
  saveRun,
} from "../src/game/services/runSaveService";
import { saveGameLocal } from "../src/game/services/saveService";
import { useGameStore } from "../src/game/stores/gameStore";
import { useSettingsStore } from "../src/game/stores/settingsStore";

const store = useGameStore;
const STORY_KEYS = ["dinnerbits.save.auto.v1", "dinnerbits.save.backup.v1"];
const storySaves = () => STORY_KEYS.map((key) => storage.getItem(key));

const botFor = (snapshot: RulesetSnapshot) => {
  const rules = compileRuleset(snapshot);
  return {
    ingredients: rules.ingredients,
    upgradeIds: rules.upgrades.map((entry) => entry.id),
    employeeIds: rules.employees.map((entry) => entry.id),
  };
};

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  store.setState({ progress: null, run: null, rules: OFFICIAL_RULES, screen: "menu", toasts: [], uiModalDepth: 0 });
  useSettingsStore.getState().setGameSpeed(1);
});

describe("save isolation", () => {
  it("never touches Story Mode, the cloud, or the leaderboard", () => {
    store.getState().startNewGame({ chefName: "Story", restaurantName: "Original", difficulty: "classic", seed: 99 });
    playDay(store, botFor(baseSnapshot()));
    store.getState().quitToMenu();
    const before = storySaves();
    useSettingsStore.setState({ cloudSync: true });
    fetchCalls.length = 0;

    const snapshot = rulesWith({ economy: { startingCoins: 777 } });
    expect(store.getState().startCustomGame(options(snapshot))).toBe(true);
    expect(store.getState().progress?.coins).toBe(777);
    playDay(store, botFor(snapshot));
    store.getState().nextDay();
    store.getState().saveNow(true);
    expect(saveGameLocal(store.getState().progress as GameProgress).ok).toBe(false);
    store.getState().quitToMenu();

    expect(storySaves()).toEqual(before);
    expect(fetchCalls).toEqual([]);
    expect(store.getState()).toMatchObject({ progress: null, run: null, rules: OFFICIAL_RULES });
    expect(store.getState().continueGame()).toBe(true);
    expect(store.getState().progress?.restaurantName).toBe("Original");
    expect(store.getState().progress).not.toHaveProperty("ext");
    expect(store.getState().rules).toBe(OFFICIAL_RULES);
    useSettingsStore.setState({ cloudSync: false });
  });

  it("keeps custom games apart from each other", () => {
    store.getState().startCustomGame(options(rulesWith({ economy: { startingCoins: 100 } }), { slotId: "slot_a" }));
    store.getState().startCustomGame(options(rulesWith({ economy: { startingCoins: 200 } }), { slotId: "slot_b" }));
    store.getState().loadCustomGame("slot_a");
    expect(store.getState().progress?.coins).toBe(100);
    store.getState().loadCustomGame("slot_b");
    expect(store.getState().progress?.coins).toBe(200);
    expect(listRuns().map((entry) => entry.slotId).sort()).toEqual(["slot_a", "slot_b"]);
  });

  it("limits the number of slots without losing any", () => {
    const snapshot = baseSnapshot();
    for (let index = 0; index < MAX_RUN_SLOTS; index++) {
      expect(store.getState().startCustomGame(options(snapshot, { slotId: `slot_${index}` }))).toBe(true);
    }
    const before = storage.dump();
    expect(store.getState().startCustomGame(options(snapshot, { slotId: "slot_more" }))).toBe(false);
    expect(storage.dump()).toEqual(before);
    expect(listRuns()).toHaveLength(MAX_RUN_SLOTS);
  });

  it("does not start a game that cannot be saved", () => {
    storage.quota = 1000;
    expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(false);
    expect(store.getState()).toMatchObject({ progress: null, run: null, screen: "menu" });
    expect(listRuns()).toEqual([]);
  });
});

describe("configuration snapshot", () => {
  it("does not follow later edits of the profile", () => {
    const snapshot = rulesWith({ cooking: { baseSeconds: 9 } });
    store.getState().startCustomGame(options(snapshot));
    snapshot.params.cooking.baseSeconds = 60;
    snapshot.content.ingredients[0].cost = 999;
    snapshot.content.customers.length = 1;
    const { rules, run } = store.getState();
    expect(rules.params.cooking.baseSeconds).toBe(9);
    expect(rules.ingredients[0].cost).not.toBe(999);
    expect(rules.customers.length).toBeGreaterThan(1);
    expect(Object.isFrozen(run?.snapshot.params.cooking)).toBe(true);
    store.getState().loadCustomGame("slot_test");
    expect(store.getState().rules.params.cooking.baseSeconds).toBe(9);
  });

  it("applies newer rules only on request and keeps what was removed", () => {
    const custom = rulesWith({}, (content) => {
      content.ingredients.push({ ...structuredClone(content.ingredients[0]), id: "moon_salt", name: "Moon Salt" });
      content.start.stock.push({ ingredientId: "moon_salt", quantity: 7 });
    });
    store.getState().startCustomGame(options(custom));
    playDay(store, botFor(custom));
    const { coins, inventory } = store.getState().progress as GameProgress;
    const without = rulesWith({ economy: { startingCoins: 5000 }, restaurant: { stations: 4 } });
    store.getState().updateRunRules({ profileId: "profile_next", profileName: "Next", snapshot: without, packages: [] });
    const { rules, run, progress } = store.getState();
    expect(run).toMatchObject({ profileId: "profile_next", profileName: "Next" });
    expect(progress?.coins).toBe(coins);
    expect(progress?.slots.length).toBe(4);
    // The removed ingredient is no longer sold, but the save still knows it.
    expect(rules.ingredients.some((entry) => entry.id === "moon_salt")).toBe(false);
    expect(rules.ingredientById.moon_salt).toMatchObject({ name: "Moon Salt", enabled: false });
    expect(progress?.inventory.moon_salt).toEqual(inventory.moon_salt);
    store.getState().loadCustomGame("slot_test");
    expect(store.getState().rules.ingredientById.moon_salt.name).toBe("Moon Salt");
  });

  it("never removes a busy station when the rules shrink the kitchen", () => {
    const { run, game, session } = begin(rulesWith({ restaurant: { stations: 4 } }));
    const busy = { ...game, slots: game.slots.map((slot) => (slot.index === 2 ? { ...slot, visitId: "guest_1" } : slot)) };
    const small = rulesWith({ restaurant: { stations: 1 } });
    const next = applyRulesToRun(run, busy, { profileId: "p", profileName: "P", snapshot: small, packages: [] });
    expect(next.game.slots).toHaveLength(3);
    expect(session.rules.params.restaurant.stations).toBe(4);
  });
});

describe("saving and loading", () => {
  it("continues exactly where the game was left", () => {
    const { snapshot, slotId } = { snapshot: presetById("official_economy")?.ruleset as RulesetSnapshot, slotId: "slot_test" };
    store.getState().startCustomGame(options(snapshot));
    playDay(store, botFor(snapshot));
    store.getState().nextDay();
    for (let index = 0; index < 90; index++) store.getState().tick(0.5);
    store.getState().saveNow(true);
    const saved = timeless(store.getState().progress);
    store.getState().loadCustomGame(slotId);
    expect(timeless(store.getState().progress)).toEqual(saved);
    // Playing on from the file matches playing on without a reload.
    const { run, rules, progress } = store.getState();
    const session = { rules, goals: run ?? undefined };
    const fromFile = playAutopilotDay(progress as GameProgress, session);
    const direct = playAutopilotDay(saved as GameProgress, session);
    expect(timeless(fromFile)).toEqual(timeless(direct));
  });

  it("recovers from a damaged save with this morning's backup", () => {
    const snapshot = baseSnapshot();
    store.getState().startCustomGame(options(snapshot));
    playDay(store, botFor(snapshot));
    store.getState().nextDay();
    store.getState().tick(0.5);
    store.getState().saveNow(true);
    storage.setItem(`${RUN_SAVE_KEYS.SAVE_PREFIX}slot_test`, "{ damaged");
    expect(store.getState().loadCustomGame("slot_test")).toBe(false);
    expect(listRuns()).toHaveLength(1);
    expect(store.getState().loadCustomGame("slot_test", "dayStart")).toBe(true);
    expect(store.getState().progress?.day).toBeGreaterThanOrEqual(1);
  });

  it("travels as a file into a new slot", () => {
    const { run, game } = begin(rulesWith({ economy: { startingCoins: 321 } }));
    saveRun(run, game);
    const text = exportRun(run, game);
    const imported = importRun(text);
    expect(imported?.ok).toBe(true);
    if (!imported?.ok) return;
    expect(imported.file.run.slotId).not.toBe(run.slotId);
    expect(timeless(imported.file.game)).toEqual(timeless(game));
    expect(store.getState().importSaveText(text)).toBe(true);
    expect(store.getState().progress?.coins).toBe(321);
    expect(listRuns()).toHaveLength(2);
  });

  it("refuses files with invalid rules, broken progress, or an unknown version", () => {
    const { run, game } = begin(baseSnapshot());
    const file = JSON.parse(exportRun(run, game));
    const attempt = (change: (data: typeof file) => void) => {
      const copy = structuredClone(file);
      change(copy);
      return importRun(JSON.stringify(copy));
    };
    expect(attempt((data) => (data.run.snapshot.params.limits.activeGuests = 5000))?.ok).toBe(false);
    expect(attempt((data) => (data.schemaVersion = 2))?.ok).toBe(false);
    expect(attempt((data) => delete data.game)?.ok).toBe(false);
    expect(attempt((data) => delete data.run.snapshot)?.ok).toBe(false);
    expect(importRun('{"format":"dinnerbits-save"}')).toBeNull();
    const strange = attempt((data) => {
      data.game.coins = "many";
      data.game.inventory.__proto__ = { quantity: 5 };
      data.game.customers = [{ id: "guest_x", archetypeId: "nobody" }];
      data.game.extra = "hidden";
    });
    if (strange?.ok) {
      expect(strange.file.game.customers).toEqual([]);
      expect(strange.file.game).not.toHaveProperty("extra");
      expect(Number.isFinite(strange.file.game.coins)).toBe(true);
    }
  });

  it("keeps the last good save when storage fills up", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    const good = storage.getItem(`${RUN_SAVE_KEYS.SAVE_PREFIX}slot_test`);
    storage.quota = Object.entries(storage.dump()).reduce((sum, [key, value]) => sum + key.length + value.length, 0) - 50;
    store.setState((state) => ({ progress: { ...(state.progress as GameProgress), chefName: "A much longer name than before" } }));
    expect(store.getState().saveNow(true)).toBe(false);
    expect(store.getState().saveStatus.state).toBe("error");
    expect(storage.getItem(`${RUN_SAVE_KEYS.SAVE_PREFIX}slot_test`)).toBe(good);
    expect(loadRun("slot_test").ok).toBe(true);
  });
});

describe("determinism", () => {
  /** Ten restaurant minutes at a time, sliced differently, with the same decisions. */
  const playSliced = (snapshot: RulesetSnapshot, slice: number, language: "en" | "ja" = "en") => {
    setLanguage(language);
    const { game: start, session } = begin(snapshot);
    let game = start;
    for (let block = 0; block < 80 && !game.pendingReport; block++) {
      for (let index = 0; index < Math.round(5 / slice); index++) {
        game = service.advanceService(game, session, slice).game;
      }
      for (const slot of game.slots) if (slot.phase === "ready") game = service.serveDish(game, session, slot.id).game;
      for (const guest of game.customers) {
        if (guest.state !== "waiting" || game.slots.some((slot) => slot.visitId === guest.id)) continue;
        if (!game.slots.some((slot) => slot.visitId === null)) break;
        game = service.takeOrder(game, session, guest.id).game;
        const slot = game.slots.find((entry) => entry.visitId === guest.id);
        if (!slot) continue;
        game = service.addIngredient(game, session, slot.id, "fish").game;
        game = service.addIngredient(game, session, slot.id, "lemon").game;
        game = service.startCooking(game, session, slot.id).game;
      }
    }
    setLanguage("en");
    return timeless(game);
  };

  it("does not depend on how often the browser updates the game", () => {
    for (const id of ["official_realistic", "official_economy"]) {
      const snapshot = presetById(id)?.ruleset as RulesetSnapshot;
      const reference = playSliced(snapshot, 0.25);
      for (const slice of [0.05, 0.1, 0.5, 1, 2.5, 5]) {
        expect(playSliced(snapshot, slice), `${id} in steps of ${slice}`).toEqual(reference);
      }
    }
  });

  it("changes words but not numbers with the language", () => {
    const strip = (game: GameProgress) => ({
      coins: game.coins,
      reputation: game.reputation,
      stats: game.stats,
      inventory: game.inventory,
      seats: game.customers.map((guest) => [guest.id, guest.archetypeId, guest.target, guest.patience]),
      scores: game.servedLog.map((record) => [record.score, record.coins, record.flavors]),
    });
    const snapshot = baseSnapshot();
    expect(strip(playSliced(snapshot, 0.5, "ja"))).toEqual(strip(playSliced(snapshot, 0.5, "en")));
  });

  it("replays whole weeks identically for the same seed and differently for another", () => {
    for (const preset of officialPresets()) {
      const play = (seed: number) => {
        const bot = createAutopilot({
          profileId: preset.id,
          profileName: preset.name,
          snapshot: preset.ruleset,
          packages: [],
          seedMode: "fixed",
          seed,
          eventSeed: 0,
        });
        const days = Array.from({ length: 4 }, () => bot.playDay());
        return { days, game: timeless(bot.game) };
      };
      const first = play(11);
      expect(play(11), preset.id).toEqual(first);
      expect(play(12).game, preset.id).not.toEqual(first.game);
    }
  });

  it("gives every guest of a day their own craving", () => {
    const { game, session } = begin(rulesWith({ difficulty: { guestFrequency: 2 } }));
    const riddles = new Set<string>();
    let guests = 0;
    let current = game;
    const seen = new Set<string>();
    while (!current.pendingReport) {
      current = service.advanceService(current, session, 2).game;
      for (const guest of current.customers) {
        if (seen.has(guest.id)) continue;
        seen.add(guest.id);
        guests += 1;
        riddles.add(JSON.stringify(guest.target));
      }
    }
    expect(guests).toBeGreaterThan(12);
    expect(riddles.size).toBeGreaterThan(guests * 0.6);
  });

  it("offers random, fixed, and daily seeds", () => {
    expect(resolveSeed("fixed", 77)).toBe(77);
    expect(resolveSeed("fixed", -4)).toBe(1);
    const morning = new Date(2026, 5, 1, 6);
    const evening = new Date(2026, 5, 1, 23);
    expect(resolveSeed("daily", 0, morning)).toBe(resolveSeed("daily", 0, evening));
    expect(resolveSeed("daily", 0, morning)).not.toBe(resolveSeed("daily", 0, new Date(2026, 5, 2, 6)));
    const random = new Set(Array.from({ length: 20 }, () => resolveSeed("random", 0)));
    expect(random.size).toBeGreaterThan(15);
  });

  it("can fix events separately from everything else", () => {
    const snapshot = rulesWith({ events: { chance: 1 }, weather: { enabled: true } });
    const days = (seed: number, eventSeed: number) => {
      const { session, ...start } = begin(snapshot, { seed, eventSeed });
      let { game } = start;
      const plan: unknown[] = [];
      for (let day = 0; day < 8; day++) {
        plan.push([game.event?.id, game.ext?.weatherId]);
        game = service.startNextDay(service.closeDay(game, session).game, session).game;
      }
      return plan;
    };
    expect(days(1, 500)).toEqual(days(2, 500));
    expect(days(1, 500)).not.toEqual(days(1, 501));
  });
});

describe("time", () => {
  const clock = () => store.getState().progress?.timeMinute ?? 0;

  it("only moves on request in manual and turn-based games", () => {
    for (const flow of ["manual", "turns"] as const) {
      store.getState().startCustomGame(options(rulesWith({ time: { flow }, events: { enabled: false } })));
      const start = clock();
      for (let index = 0; index < 20; index++) store.getState().tick(1);
      expect(clock(), flow).toBe(start);
      store.getState().passTime(30);
      expect(clock(), flow).toBe(start + 30);
    }
  });

  it("lets every kitchen action take a turn", () => {
    const { game, session } = begin(rulesWith({ time: { flow: "turns", turnMinutes: 5 } }));
    let current = game;
    while (!current.customers.some((guest) => guest.state === "waiting")) {
      current = service.advanceMinutes(current, session, 5).game;
    }
    const before = current.timeMinute;
    current = service.takeOrder(current, session, current.customers[0].id).game;
    expect(current.timeMinute).toBe(before + 5);
  });

  it("follows the chosen pace and the speed limit", () => {
    const elapsed = (params: Parameters<typeof rulesWith>[0], speed: 1 | 2 | 3 = 1) => {
      store.getState().startCustomGame(options(rulesWith({ events: { enabled: false }, ...params })));
      useSettingsStore.getState().setGameSpeed(speed);
      const start = clock();
      for (let index = 0; index < 10; index++) store.getState().tick(1);
      return clock() - start;
    };
    const normal = elapsed({});
    expect(normal).toBe(20);
    expect(elapsed({ time: { flow: "slow" } })).toBe(normal / 2);
    expect(elapsed({ time: { flow: "accelerated" } })).toBe(normal * 2);
    expect(elapsed({ time: { minutesPerSecond: 4 } })).toBe(normal * 2);
    expect(elapsed({}, 3)).toBe(normal * 3);
    expect(elapsed({ time: { maxSpeed: 1 } }, 3)).toBe(normal);
  });

  it("closes automatically, by hand, or not at all", () => {
    const run = (closing: "automatic" | "manual" | "continuous") => {
      const { game, session } = begin(rulesWith({ time: { closing } }));
      return service.advanceService(game, session, 440).game;
    };
    expect(run("automatic").pendingReport).not.toBeNull();
    expect(run("manual").pendingReport).toBeNull();
    const endless = run("continuous");
    expect(endless.pendingReport).toBeNull();
    expect(endless.day).toBe(2);
    expect(endless.reports).toHaveLength(1);
  });

  it("stops the clock once a scenario is decided", () => {
    const { game, session } = begin(baseSnapshot(), { scenario: goals([{ type: "earn", target: 5 }]) });
    const won = { ...game, ext: { ...(game.ext as CustomProgress), outcome: "won" as const } };
    expect(service.advanceService(won, session, 60).game).toBe(won);
  });
});

describe("scenario goals", () => {
  const play = (
    snapshot: RulesetSnapshot,
    scenario: ReturnType<typeof goals>,
    days: number,
    skill: "beginner" | "average" | "expert" = "expert",
  ) => {
    const bot = createAutopilot({ ...options(snapshot, { scenario }), skill });
    for (let day = 0; day < days && bot.outcome === "playing"; day++) bot.playDay();
    return bot;
  };

  it("are won as soon as every goal is met", () => {
    const bot = play(baseSnapshot(), goals([{ type: "earn", target: 300 }, { type: "serve", target: 8 }]), 5);
    expect(bot.outcome).toBe("won");
    expect(bot.game.ext?.goals.every((goal) => goal.done)).toBe(true);
    expect(bot.playDay()).toBeNull();
  });

  it("support winning with any single goal", () => {
    const any = goals([{ type: "earn", target: 9_000_000 }, { type: "serve", target: 3 }], [], "any");
    expect(play(baseSnapshot(), any, 3).outcome).toBe("won");
    const all = goals([{ type: "earn", target: 9_000_000 }, { type: "serve", target: 3 }]);
    expect(play(baseSnapshot(), all, 2).outcome).toBe("playing");
  });

  it("are lost when a deadline passes", () => {
    const bot = play(baseSnapshot(), goals([{ type: "earn", target: 9_000_000, byDay: 2 }]), 5);
    expect(bot.outcome).toBe("lost");
    expect(bot.game.ext?.outcomeReason).toBe("unreachable");
    expect(bot.game.day).toBe(2);
  });

  it("settle standing goals at their deadline, not before", () => {
    const standing = goals([{ type: "satisfaction", target: 50, byDay: 3 }]);
    const bot = play(baseSnapshot(), standing, 2);
    expect(bot.outcome).toBe("playing");
    bot.playDay();
    expect(bot.outcome).toBe("won");
    expect(bot.game.day).toBe(3);
  });

  it("notice an early closing", () => {
    const { game, session } = begin(baseSnapshot(), { scenario: goals([{ type: "noClosures" }, { type: "survive", target: 5 }]) });
    const closed = service.closeDay(game, session, true).game;
    expect(closed.ext).toMatchObject({ outcome: "lost", outcomeReason: "unreachable", daysClosedEarly: 1 });
    const byClock = service.closeDay({ ...game, timeMinute: 1320 }, session).game;
    expect(byClock.ext?.outcome).toBe("playing");
  });

  it("end on bankruptcy, losing streaks, lost guests, and the calendar", () => {
    const poor = rulesWith({ economy: { startingCoins: 10 }, upkeep: { rent: 400 } });
    const idle = (snapshot: RulesetSnapshot, scenario: ReturnType<typeof goals>, days: number) => {
      const { game, session } = begin(snapshot, { scenario });
      let current = game;
      for (let day = 0; day < days && service.isRunOpen(current); day++) {
        if (current.pendingReport) current = service.startNextDay(current, session).game;
        while (!current.pendingReport && service.isRunOpen(current)) current = service.advanceService(current, session, 5).game;
      }
      return current;
    };
    const far = { type: "earn", target: 9_000_000 } as const;
    expect(idle(poor, goals([far], [{ type: "bankruptcy" }]), 3).ext).toMatchObject({ outcome: "lost", outcomeReason: "bankruptcy" });
    const losing = idle(rulesWith({ economy: { startingCoins: 5000 }, upkeep: { rent: 50 } }), goals([far], [{ type: "losses", value: 3 }]), 9);
    expect(losing.ext).toMatchObject({ outcome: "lost", outcomeReason: "losses", lossStreak: 3 });
    expect(losing.day).toBe(3);
    expect(idle(baseSnapshot(), goals([far], [{ type: "lostGuests", value: 4 }]), 5).stats.failed).toBe(4);
    const late = idle(baseSnapshot(), goals([far], [{ type: "days", value: 2 }]), 9);
    expect(late.ext).toMatchObject({ outcome: "lost", outcomeReason: "days" });
    expect(late.day).toBe(2);
  });

  it("lose when reputation falls back to zero, not when it starts there", () => {
    const { game, session } = begin(baseSnapshot(), { scenario: goals([{ type: "serve", target: 99 }], [{ type: "reputation" }]) });
    expect(game.ext?.outcome).toBe("playing");
    const ext = game.ext as CustomProgress;
    const fallen = applyGoals({ ...game, reputation: 0, ext: { ...ext, peakReputation: 40 } }, session.goals as never);
    expect(fallen.game.ext).toMatchObject({ outcome: "lost", outcomeReason: "reputation" });
  });

  it("measure guests, ingredients, stars, perfect dishes, waste, eco score, and margin", () => {
    const bot = play(baseSnapshot(), goals([{ type: "survive", target: 30 }]), 4);
    const { game } = bot;
    const [guest] = Object.keys(game.relationships);
    const [ingredient] = Object.keys(game.ext?.ingredientsUsed ?? {});
    const met = goals([
      { type: "guest", subject: guest, target: 1 },
      { type: "ingredient", subject: ingredient, target: 1 },
      { type: "perfect", target: 1 },
      { type: "stars", target: 2 },
      { type: "reputation", target: 50 },
      { type: "eco", target: 1, byDay: 4 },
      { type: "margin", target: 1, byDay: 4 },
    ]);
    expect(applyGoals(game, met).game.ext?.goals.map((goal) => goal.done)).toEqual(met.objectives.map(() => true));
    const wasteful = { ...game, stats: { ...game.stats, waste: 60 } };
    expect(applyGoals(wasteful, goals([], [{ type: "waste", value: 50 }])).game.ext?.outcomeReason).toBe("waste");
  });

  it("judge eco score and margin over the whole run, not only the days still on record", () => {
    const { game } = begin(baseSnapshot(), { scenario: goals([{ type: "eco", target: 70 }, { type: "margin", target: 40 }]) });
    const ext = game.ext as CustomProgress;
    const report = service.closeDay(game, begin(baseSnapshot()).session, true).game.reports[0];
    const day = (ecoScore: number, sales: number) => ({
      ...report,
      ecoScore,
      finance: { ...emptyLedgerDay(1), sales, ingredients: 100 },
    });
    let totals = emptyTotals();
    for (let index = 0; index < 200; index++) totals = addToTotals(totals, day(40, 110));
    for (let index = 0; index < 50; index++) totals = addToTotals(totals, day(100, 1000));
    expect(totals.days).toBe(250);
    const late = { ...game, day: 250, reports: [day(100, 1000)], ext: { ...ext, totals } };
    const holds = (type: "eco" | "margin", target: number) =>
      objectiveHolds({ id: "x", type, target, byDay: 0, subject: "" }, late);
    // 200 days at 40 and 50 days at 100 are 52 on average. The margin is (10 × 200 + 900 × 50) / 72,000.
    expect([holds("eco", 52), holds("eco", 53)]).toEqual([true, false]);
    expect([holds("margin", 65), holds("margin", 66)]).toEqual([true, false]);
  });

  it("say whether all goals or one of them decided the run", () => {
    const won = { outcome: "won", outcomeReason: "goals" } as Parameters<typeof describeOutcome>[0];
    const two = [{ type: "earn", target: 5 }, { type: "serve", target: 5 }] as const;
    expect(describeOutcome(won, goals([...two]))).toBe("Every goal is met.");
    expect(describeOutcome(won, goals([...two], [], "any"))).toBe("One of the goals is met.");
    expect(describeOutcome(won, goals([two[0]], [], "any"))).toBe("Every goal is met.");
  });

  it("can be continued after the verdict", () => {
    store.getState().startCustomGame(options(baseSnapshot(), { scenario: goals([{ type: "survive", target: 1 }]) }));
    playDay(store, botFor(baseSnapshot()));
    expect(store.getState().progress?.ext?.outcome).toBe("won");
    store.getState().keepPlaying();
    expect(store.getState().progress?.ext?.outcome).toBe("endless");
    store.getState().nextDay();
    expect(store.getState().progress?.day).toBe(2);
  });

  it("are described for every type", () => {
    const rules = compileRuleset(baseSnapshot());
    for (const type of Object.keys(OBJECTIVE_TYPES) as Array<keyof typeof OBJECTIVE_TYPES>) {
      const text = describeObjective({ id: "x", type, target: 5, byDay: 3, subject: type === "guest" ? "grandma_mabel" : "fish" }, rules);
      expect(text, type).toContain("by day 3");
      expect(text, type).not.toMatch(/\{\w+\}/);
    }
    for (const type of Object.keys(FAILURE_TYPES) as Array<keyof typeof FAILURE_TYPES>) {
      expect(describeFailure({ id: "x", type, value: 4 }), type).not.toMatch(/\{\w+\}|^$/);
    }
  });
});

describe("stock and money", () => {
  const market = { market: { selling: true, sellRate: 1 } };

  it("never sells an ingredient for more than was paid", () => {
    const cheap = rulesWith({ ...market, difficulty: { ingredientCost: 0.1 } }, (content) => {
      content.start.stock = [];
      for (const entry of content.ingredients) entry.sellPrice = 50;
    });
    const { game, session, rules } = begin(cheap);
    const bought = service.buyIngredient(game, session, "salt", 10).game;
    expect(bought.inventory.salt.quantity).toBe(10);
    const sold = service.sellIngredient(bought, session, "salt", 10).game;
    expect(sold.inventory.salt.quantity).toBe(0);
    expect(sold.coins).toBeLessThanOrEqual(game.coins);
    // A gift has no price, so it counts at its list price.
    const gift = { ...bought, inventory: { ...bought.inventory, salt: { quantity: 10, freshness: 100 } } };
    expect(sellQuote(gift, rules.ingredientById.salt, 10, rules)).toBeGreaterThan(sellQuote(bought, rules.ingredientById.salt, 10, rules));
  });

  it("remembers the average price through purchases, nights, and saves", () => {
    const { run, game, session } = begin(rulesWith(market, (content) => (content.start.stock = [])));
    const first = service.buyIngredient(game, session, "salt", 5).game;
    const dearer = compileRuleset(rulesWith({ ...market, difficulty: { ingredientCost: 3 } }));
    const second = service.buyIngredient(first, { ...session, rules: dearer }, "salt", 5).game;
    const [low, mixed] = [first.inventory.salt.paid!, second.inventory.salt.paid!];
    expect(mixed).toBeGreaterThan(low);
    expect(mixed).toBeCloseTo((game.coins - second.coins) / 10, 1);
    expect(inventoryValue(second, session.rules)).toBeLessThanOrEqual(game.coins - second.coins);
    expect(beginNextDay(second, session.rules).game.inventory.salt.paid).toBe(mixed);
    expect(saveRun(run, second).ok).toBe(true);
    const loaded = loadRun("slot_test");
    expect(loaded.ok && loaded.file.game.inventory.salt).toEqual(second.inventory.salt);
  });

  it("adds rewards to the shelf as fresh goods and says what found no room", () => {
    const snapshot = rulesWith({ events: { chance: 0 } }, (content) => {
      content.events = [
        {
          ...structuredClone(content.events[0]),
          id: "gift",
          title: "Gift",
          days: [1],
          reward: { coins: 0, reputation: 0, ingredientId: "fish", quantity: 100, minServed: 0 },
        },
      ];
    });
    const { game, session, rules } = begin(snapshot);
    const room = rules.ingredientById.fish;
    const empty = { ...game, inventory: { ...game.inventory, fish: { quantity: 0, freshness: 12 } } };
    const closed = service.closeDay(empty, session, true);
    const { quantity } = closed.game.inventory.fish;
    expect(closed.game.inventory.fish.freshness).toBe(100);
    expect(quantity).toBeLessThan(100);
    const [reward] = closed.notices.filter((notice) => notice.message?.includes(room.name));
    expect(reward.message).toContain(`${quantity}×`);
  });

  it("never forgives a debt when newer rules allow less of it", () => {
    const { game, session } = begin(rulesWith({ economy: { overdraft: 0 }, upkeep: { rent: 100 } }));
    const closed = service.closeDay({ ...game, coins: -400 }, session, true).game;
    expect(closed.coins).toBe(-400);
    const poor = service.closeDay({ ...game, coins: 30 }, session, true).game;
    expect(Object.is(poor.coins, 0)).toBe(true);
  });

  it("limits what rules can make of unsold stock", () => {
    const { game, session } = begin(
      rulesWith({}, (content) => {
        content.rules = [
          {
            id: "gold",
            name: "Gold",
            description: "",
            trigger: "dayEnd",
            match: "all",
            conditions: [],
            effects: [{ target: "inventory.value", op: "multiply", value: 2 }],
          },
        ];
      }),
    );
    let current = game;
    for (let day = 0; day < 12; day++) {
      current = service.closeDay(current, session, true).game;
      current = service.startNextDay(current, session).game;
    }
    expect(current.ext?.inventoryFactor).toBe(MAX_INVENTORY_FACTOR);
  });
});

describe("the line outside", () => {
  it("does not lose patience during the daily break", () => {
    const wait = { limits: { queue: 6, queuePatience: 30 } };
    const { game, session } = begin(rulesWith({ ...wait, service: { breakStart: 900, breakEnd: 1020 } }));
    const ext = game.ext as CustomProgress;
    const at = (minute: number): GameProgress => ({ ...game, timeMinute: minute, nextArrivalMinute: 1300, ext: { ...ext, queue: [885] } });
    const tick = (minute: number, rules = session) => service.advanceService(at(minute), rules, 0.5).game;
    expect(tick(1010).ext?.queue).toEqual([885]);
    // Outside the break, the same guest had enough long ago.
    const open = begin(rulesWith(wait)).session;
    expect(tick(1010, open).ext).toMatchObject({ queue: [], turnedAway: 1 });
  });
});

describe("starting a run", () => {
  it("uses the starting state, seat, and station settings of the rules", () => {
    const snapshot = rulesWith(
      {
        economy: { startingCoins: 100 },
        restaurant: { tables: 4, stations: 1 },
        progression: { startingLevel: 2 },
        time: { openMinute: 600 },
      },
      (content) => {
        content.start = {
          stock: [
            { ingredientId: "fish", quantity: 5 },
            { ingredientId: "lemon", quantity: 5 },
            { ingredientId: "salt", quantity: 3 },
          ],
          upgrades: { better_stove: 1 },
          staff: { waiter: 2 },
        };
      },
    );
    const { game } = createRun(options(snapshot));
    expect(game).toMatchObject({ coins: 100, level: 2, timeMinute: 600, upgrades: { better_stove: 1 } });
    expect(game.employees.waiter.level).toBe(2);
    expect(game.slots).toHaveLength(1);
    const stocked = Object.entries(game.inventory).filter(([, stock]) => stock.quantity > 0).map(([id]) => id);
    expect(stocked.sort()).toEqual(["fish", "lemon", "salt"]);
  });
});
