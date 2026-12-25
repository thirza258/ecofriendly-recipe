import { beforeEach, describe, expect, it } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { playDay } from "./support/bot";
import { begin, options, rulesWith, timeless } from "./support/customGame";
import { baseSnapshot } from "../src/game/domain/configuration/configDefaults";
import { starsForReputation } from "../src/game/domain/config";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import { SCENE_TEXTS, STAR_TEXTS, type StoryLine } from "../src/game/domain/content/storyTexts";
import { STAR_GUESTS, STORY_SCENES, starId, type StoryScene } from "../src/game/domain/content/storyData";
import * as service from "../src/game/domain/service";
import { createNewGame } from "../src/game/domain/simulation";
import {
  bestDishFor,
  dueScene,
  judgeDish,
  openOffer,
  sceneById,
  sceneTarget,
  storyMoments,
  storyReward,
} from "../src/game/domain/stories";
import type { CustomerVisit, FlavorKey, GameProgress, OpenStory, StarKey } from "../src/game/domain/types";
import { setLanguage } from "../src/game/i18n";
import { importRun, exportRun, loadRun } from "../src/game/services/runSaveService";
import { exportSave, importSave, repairGame } from "../src/game/services/saveService";
import { portraitPaths } from "../src/game/sprites/portraits";
import { STAR_LOOKS, STAR_SPRITES } from "../src/game/sprites/stars";
import { useGameStore as store } from "../src/game/stores/gameStore";
import { useSettingsStore } from "../src/game/stores/settingsStore";

const RULES = OFFICIAL_RULES;
const STORY: service.ServiceSession = { rules: RULES, stories: true };
const PLAYER = { chefName: "Ada", restaurantName: "Test Kitchen", difficulty: "classic", seed: 5 } as const;

const newGame = (change: Partial<GameProgress> = {}): GameProgress => ({ ...createNewGame(PLAYER, RULES), ...change });
const scene = (id: string) => sceneById(id) as StoryScene;
const openOf = (game: GameProgress) => game.stories?.open as OpenStory;
const starOf = (game: GameProgress) => game.customers.find((customer) => customer.story) as CustomerVisit;

/** A game in which a star guest has just asked for a dish. */
const offered = (id = "gordo_eggs", change: Partial<GameProgress> = {}) => openOffer(newGame(change), scene(id), RULES);

/** Cook a recipe for the star at the table and put it in front of them. */
function serve(game: GameProgress, recipe: ReadonlyArray<{ ingredientId: string; quantity: number }>, session = STORY) {
  const visit = starOf(game);
  let next = service.takeOrder(game, session, visit.id).game;
  const slotId = next.slots.find((slot) => slot.visitId === visit.id)?.id as string;
  const inventory = { ...next.inventory };
  for (const { ingredientId } of recipe) inventory[ingredientId] = { quantity: 20, freshness: 100 };
  next = { ...next, inventory };
  for (const { ingredientId, quantity } of recipe) {
    for (let i = 0; i < quantity; i++) next = service.addIngredient(next, session, slotId, ingredientId).game;
  }
  next = service.startCooking(next, session, slotId).game;
  while (next.slots.find((slot) => slot.id === slotId)?.phase !== "ready") next = service.advanceService(next, session, 1).game;
  return { before: next, ...service.serveDish(next, session, slotId) };
}

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  store.setState({ progress: null, run: null, rules: OFFICIAL_RULES, screen: "menu", toasts: [], uiModalDepth: 0 });
  useSettingsStore.setState({ storyScenes: true });
});

describe("the cast and the scenes", () => {
  it("has a look, a small figure, and words for every star", () => {
    const keys = Object.keys(STAR_LOOKS) as StarKey[];
    expect(STAR_GUESTS.map((guest) => guest.id)).toEqual(keys.map(starId));
    expect(new Set(STAR_GUESTS.map((guest) => guest.name)).size).toBe(keys.length);
    for (const guest of STAR_GUESTS) {
      expect(RULES.customerById[guest.id]?.name).toBe(guest.name);
      expect(STAR_SPRITES[guest.sprite as StarKey].rows).toHaveLength(20);
      expect(STORY_SCENES.some((entry) => entry.guest === guest.id && !entry.partner), guest.id).toBe(true);
    }
    for (const mood of ["calm", "smile", "happy", "smug", "angry", "shock", "sad", "awe"] as const) {
      expect(portraitPaths("gordo", STAR_LOOKS.gordo, mood).length).toBeGreaterThan(5);
    }
  });

  it("keeps stars out of the list of ordinary guests", () => {
    expect(RULES.customers.filter((guest) => guest.id.startsWith("star_"))).toEqual([]);
    expect(JSON.stringify(baseSnapshot().content.customers)).not.toContain("star_");
  });

  it("only refers to things that exist, and that the kitchen has by then", () => {
    expect(new Set(STORY_SCENES.map((entry) => entry.id)).size).toBe(STORY_SCENES.length);
    expect(Object.keys(SCENE_TEXTS).sort()).toEqual(STORY_SCENES.map((entry) => entry.id).sort());
    for (const { id, guest, partner, level, craving, avoid = [], ingredient, gift, need, coins, reputation } of STORY_SCENES) {
      expect(RULES.customerById[guest], id).toBeDefined();
      if (partner) expect(RULES.customerById[partner], id).toBeDefined();
      expect(partner).not.toBe(guest);
      for (const used of [ingredient, gift?.[0]]) {
        if (used) expect(RULES.ingredientById[used]?.unlockLevel, `${id} ${used}`).toBeLessThanOrEqual(level);
      }
      const flavors = Object.keys(craving) as FlavorKey[];
      expect(flavors.length).toBeGreaterThan(0);
      for (const flavor of flavors) {
        const [min, max] = craving[flavor] as readonly [number, number];
        expect(min, id).toBeLessThanOrEqual(max);
        expect(max, id).toBeLessThanOrEqual(5);
        expect(avoid, id).not.toContain(flavor);
      }
      expect(need, id).toBeGreaterThanOrEqual(65);
      expect(Math.min(coins, reputation), id).toBeGreaterThan(0);
    }
    expect(STORY_SCENES.slice(0, 3).every((entry) => entry.level === 1 && !entry.partner)).toBe(true);
    expect(STORY_SCENES.filter((entry) => entry.level === 1).length).toBeGreaterThan(15);
  });

  it("has lines that fit the dialog box, and a second voice only in double acts", () => {
    const fits = ([, text]: StoryLine) => {
      expect(text.length, text).toBeGreaterThan(5);
      expect(text.length, text).toBeLessThanOrEqual(150);
    };
    for (const { id, partner } of STORY_SCENES) {
      const { title, lines } = SCENE_TEXTS[id];
      expect(title.length, id).toBeLessThanOrEqual(32);
      expect(lines.length, id).toBeGreaterThanOrEqual(3);
      expect(lines.some((line) => line[2]), id).toBe(partner !== undefined);
      expect(lines[0][2], id).toBeUndefined();
      lines.forEach(fits);
    }
    for (const { yes, no, won, close, lost, left } of Object.values(STAR_TEXTS)) [yes, no, ...won, close, lost, left].forEach(fits);
  });

  it("asks for nothing that the kitchen could not reach when the scene first appears", () => {
    for (const entry of STORY_SCENES) {
      const game = newGame({ level: entry.level });
      const best = bestDishFor(entry, game, RULES);
      expect(best?.score, entry.id).toBeGreaterThanOrEqual(entry.need + 6);
      if (entry.ingredient) expect(best?.recipe.map((item) => item.ingredientId), entry.id).toContain(entry.ingredient);
      expect(openOf(openOffer(game, entry, RULES)).need, entry.id).toBe(entry.need);
    }
  });
});

describe("who comes, and when", () => {
  it("picks the same moments for the same game, within the opening hours", () => {
    const days = Array.from({ length: 200 }, (_, day) => storyMoments(newGame({ day: day + 1 }), RULES));
    expect(days).toEqual(Array.from({ length: 200 }, (_, day) => storyMoments(newGame({ day: day + 1 }), RULES)));
    const all = days.flat();
    expect(all.length / 200).toBeGreaterThan(2.1);
    expect(all.length / 200).toBeLessThan(2.7);
    expect(Math.min(...all)).toBeGreaterThan(8 * 60 + 30);
    expect(Math.max(...all)).toBeLessThan(20 * 60);
    expect(storyMoments(newGame({ seed: 6 }), RULES)).not.toEqual(storyMoments(newGame(), RULES));
  });

  it("sends one of the first three stars once some guests were served", () => {
    const quiet = newGame({ timeMinute: 8 * 60 + 5 });
    expect(dueScene(quiet, RULES)).toBeNull();
    const first = new Set(
      Array.from({ length: 40 }, (_, seed) => dueScene({ ...quiet, seed, daily: { ...quiet.daily, served: 3 } }, RULES)?.id),
    );
    expect([...first].sort()).toEqual(STORY_SCENES.slice(0, 3).map((entry) => entry.id).sort());
  });

  it("waits for a free table, and for the star who is here", () => {
    const due = newGame({ daily: { ...newGame().daily, served: 5 } });
    expect(dueScene(due, RULES)).not.toBeNull();
    const guest = { ...starOf(service.answerStory(offered(), STORY, "accept").game), story: undefined };
    const full = Array.from({ length: 12 }, (_, seatIndex) => ({ ...guest, id: `guest_${seatIndex}`, seatIndex }));
    expect(dueScene({ ...due, customers: full }, RULES)).toBeNull();
    const seated = service.answerStory(offered(), STORY, "accept").game;
    expect(dueScene({ ...seated, timeMinute: 1000 }, RULES)).toBeNull();
  });

  it("shows every scene before one comes back, and double acts only once both are known", () => {
    let game = newGame({ level: 8, daily: { ...newGame().daily, served: 3 } });
    const shown: string[] = [];
    for (let index = 0; index < STORY_SCENES.length + 20; index++) {
      const next = dueScene({ ...game, stories: game.stories && { ...game.stories, used: -1 } }, RULES) as StoryScene;
      if (next.partner) {
        expect(game.stories?.met[next.guest], next.id).toBeDefined();
        expect(game.stories?.met[next.partner], next.id).toBeDefined();
      }
      shown.push(next.id);
      game = openOffer(game, next, RULES);
      game = service.answerStory({ ...game, timeMinute: 700, seed: index + 1 }, STORY, "decline").game;
    }
    expect(new Set(shown.slice(0, STORY_SCENES.length)).size).toBe(STORY_SCENES.length);
    // Afterwards, the scenes that were shown longest ago return.
    const again = shown.slice(STORY_SCENES.length);
    expect(new Set(again).size).toBe(again.length);
    for (const id of again) expect(shown.indexOf(id)).toBeLessThan(40);
    // Early on, most scenes introduce somebody new.
    const guests = shown.slice(0, 20).map((id) => scene(id).guest);
    expect(new Set(guests).size).toBeGreaterThanOrEqual(15);
  });

  it("never asks for something that this restaurant cannot get", () => {
    const rules = compileRuleset(
      rulesWith({}, (content) => {
        content.ingredients = content.ingredients.map((entry) => (entry.id === "egg" ? { ...entry, enabled: false } : entry));
      }),
    );
    const start = newGame({ inventory: {}, daily: { ...newGame().daily, served: 3 } });
    const ids = Array.from({ length: 60 }, (_, seed) => dueScene({ ...start, seed }, rules)?.id);
    expect(new Set(ids)).toEqual(new Set(["rojak_wok", "jimmy_greens"]));
    // A higher level brings more scenes, a lower one fewer.
    const met = { ...start, stories: { seen: [], met: {}, day: 1, used: -1, open: null } };
    const levels = (level: number) =>
      Array.from({ length: 80 }, (_, seed) => dueScene({ ...met, seed, level }, RULES)?.level ?? 0);
    expect(Math.max(...levels(1))).toBe(1);
    expect(Math.max(...levels(8))).toBeGreaterThan(5);
  });
});

describe("a visit from the offer to the verdict", () => {
  it("stops the clock until the player answers", () => {
    const game = offered();
    expect(service.advanceService(game, STORY, 30).game).toBe(game);
    const seated = service.answerStory(game, STORY, "accept").game;
    expect(openOf(seated)).toBeNull();
    expect(starOf(seated)).toMatchObject({ archetypeId: "star_gordo", state: "waiting", story: { scene: "gordo_eggs", need: 70 } });
    expect(starOf(seated).target).toEqual(sceneTarget(scene("gordo_eggs"), RULES));
    expect(seated.selectedCustomerId).toBe(starOf(seated).id);
    expect(service.advanceService(seated, STORY, 1).game.timeMinute).toBeGreaterThan(seated.timeMinute);
    // Only an open offer can be answered.
    expect(service.answerStory(seated, STORY, "raise").ok).toBe(false);
    expect(service.finishStory(seated).ok).toBe(false);
  });

  it("lets the player say no without a price", () => {
    const game = offered("rojak_wok");
    const after = service.answerStory(game, STORY, "decline").game;
    expect(after).toEqual({ ...game, stories: { ...game.stories, open: null } });
    expect(after.stories?.met.star_rojak).toEqual({ visits: 1, won: 0, best: 0 });
  });

  it("pays what was promised for a dish that reaches the points", () => {
    const seated = service.answerStory(offered("rojak_wok"), STORY, "accept").game;
    const { before, game, served, notices } = serve(seated, [{ ingredientId: "garlic", quantity: 3 }, { ingredientId: "salt", quantity: 1 }]);
    const promise = storyReward(scene("rojak_wok"), "won", false, 1, RULES);
    expect(promise).toEqual({ coins: 40, reputation: 8, gift: { ingredientId: "soy_sauce", quantity: 3 } });
    expect(openOf(game)).toMatchObject({ scene: "rojak_wok", stage: "won", need: 70, reward: promise });
    expect(openOf(game).score).toBeGreaterThanOrEqual(70);
    const earned = served?.record.coins as number;
    expect(game.coins - before.coins).toBe(earned + 40);
    expect(game.daily.revenue - before.daily.revenue).toBe(earned + 40);
    expect(game.inventory.soy_sauce.quantity - before.inventory.soy_sauce.quantity).toBe(3);
    expect(game.stories?.met.star_rojak).toMatchObject({ visits: 1, won: 1, best: openOf(game).score });
    // The scene tells the result, so there is no second message about it.
    expect(notices.some((notice) => notice.title.startsWith("Served"))).toBe(false);
    const done = service.finishStory(game).game;
    expect(openOf(done)).toBeNull();
    expect(done.coins).toBe(game.coins);
  });

  it("pays a little for a near miss, and nothing for a failure", () => {
    const story = { scene: "gordo_eggs", need: 78 };
    const eggs = [{ ingredientId: "egg", quantity: 1 }] as never;
    expect(judgeDish(story, 78, eggs)).toBe("won");
    expect(judgeDish(story, 77, eggs)).toBe("close");
    expect(judgeDish(story, 65, eggs)).toBe("lost");
    // Without the ingredient, even a perfect dish is only close.
    expect(judgeDish(story, 100, [])).toBe("close");
    const reward = (stage: "close" | "lost" | "left", raised: boolean) => storyReward(scene("gordo_eggs"), stage, raised, 1, RULES);
    expect(reward("close", false)).toEqual({ coins: 13, reputation: 0 });
    expect(reward("lost", false)).toEqual({ coins: 0, reputation: 0 });
    expect(reward("left", false)).toEqual({ coins: 0, reputation: 0 });
    expect(reward("close", true)).toEqual({ coins: 0, reputation: 0 });
    expect(reward("lost", true)).toEqual({ coins: 0, reputation: -8 });
  });

  it("doubles the promise and the risk when the stakes are raised", () => {
    const game = offered("gordo_eggs", { reputation: 5 });
    expect(openOf(game).stake).toBe(78);
    const seated = service.answerStory(game, STORY, "raise").game;
    expect(starOf(seated).story).toEqual({ scene: "gordo_eggs", need: 78, raised: true });
    const won = serve(seated, [{ ingredientId: "egg", quantity: 1 }, { ingredientId: "fish", quantity: 1 }]).game;
    expect(openOf(won)).toMatchObject({ stage: "won", raised: true, reward: { coins: 80, reputation: 16 } });
    const lost = serve(seated, [{ ingredientId: "egg", quantity: 1 }, { ingredientId: "sugar", quantity: 3 }]).game;
    expect(openOf(lost).stage).toBe("lost");
    // Reputation never falls below zero, and the scene tells what was really lost.
    expect(lost.reputation).toBeGreaterThanOrEqual(0);
    expect(openOf(lost).reward?.reputation).toBeLessThanOrEqual(0);
    expect(openOf(lost).reward?.reputation).toBeGreaterThanOrEqual(-8);
  });

  it("names two ingredients that work, but then the stakes stay as they are", () => {
    const asked = service.answerStory(offered("jimmy_greens"), STORY, "tip").game;
    expect(openOf(asked)).toMatchObject({ stage: "offer", tip: ["spinach", "lemon"] });
    expect(openOf(asked).stake).toBeUndefined();
    const seated = service.answerStory(asked, STORY, "raise").game;
    expect(starOf(seated).story).toEqual({ scene: "jimmy_greens", need: 70 });
  });

  it("ends when the star has waited too long", () => {
    let game = service.answerStory(offered("nella_honey"), STORY, "accept").game;
    for (let second = 0; second < 400 && !game.stories?.open; second++) game = service.advanceService(game, STORY, 1).game;
    expect(openOf(game)).toMatchObject({ scene: "nella_honey", stage: "left", reward: { coins: 0, reputation: 0 } });
    expect(starOf(game)?.state).not.toBe("waiting");
  });

  it("takes back what a raised stake put at risk, down to the star of the restaurant", () => {
    const reputation = RULES.starThresholds[2] + 3;
    const stars = starsForReputation(reputation, RULES);
    let game = service.answerStory(offered("gordo_eggs", { reputation, stars }), STORY, "raise").game;
    const guests = game.customers.filter((customer) => customer.story);
    game = { ...game, customers: guests, nextArrivalMinute: 9999 };
    for (let second = 0; second < 400 && !game.stories?.open; second++) game = service.advanceService(game, STORY, 1).game;
    expect(openOf(game)).toMatchObject({ stage: "left", raised: true, reward: { reputation: -8 } });
    expect(game.stars).toBe(starsForReputation(game.reputation, RULES));
    expect(game.stars).toBe(stars - 1);
  });

  it("closes an open offer with the day", () => {
    const closed = service.closeDay(offered(), STORY, true).game;
    expect(closed.pendingReport).not.toBeNull();
    expect(openOf(closed)).toBeNull();
  });
});

describe("in Story Mode", () => {
  const playDays = (count: number) => {
    const bot = {
      ingredients: RULES.ingredients,
      upgradeIds: RULES.upgrades.map((entry) => entry.id),
      employeeIds: RULES.employees.map((entry) => entry.id),
    };
    for (let day = 0; day < count; day++) {
      playDay(store, bot);
      store.getState().nextDay();
    }
    return store.getState().progress as GameProgress;
  };

  it("brings a few stars a day, all of them different", () => {
    store.getState().startNewGame({ ...PLAYER });
    const game = playDays(8);
    const seen = game.stories?.seen ?? [];
    expect(seen.length).toBeGreaterThanOrEqual(8);
    expect(seen.length).toBeLessThanOrEqual(25);
    expect(new Set(seen).size).toBe(seen.length);
    expect(STORY_SCENES.slice(0, 3).map((entry) => entry.id)).toContain(seen[0]);
  });

  it("leaves the game alone when star guests are switched off", () => {
    useSettingsStore.setState({ storyScenes: false });
    store.getState().startNewGame({ ...PLAYER });
    const game = playDays(3);
    expect(game.stories).toBeUndefined();
    expect(game.servedLog.some((entry) => entry.archetypeId.startsWith("star_"))).toBe(false);
  });

  it("saves the scene, and continues in the middle of it", () => {
    const game = service.answerStory(offered("jimmy_greens"), STORY, "tip").game;
    const file = importSave(exportSave(game)).envelope;
    expect(timeless(file?.game.stories)).toEqual(timeless(game.stories));
    const seated = service.answerStory(game, STORY, "accept").game;
    const again = importSave(exportSave(seated)).envelope?.game as GameProgress;
    expect(starOf(again).story).toEqual({ scene: "jimmy_greens", need: 70 });
  });

  it("loads saves without stars, and forgets what it does not know", () => {
    const old = JSON.parse(JSON.stringify(newGame()));
    expect("stories" in (repairGame(old) as GameProgress)).toBe(false);
    const odd = repairGame({
      ...old,
      stories: { seen: ["gordo_eggs", "no_such_scene", 7], met: { star_gordo: { visits: 2, won: 1, best: 91 }, nobody: { visits: 1 } }, day: 1, used: 1, open: { scene: "no_such_scene", stage: "offer", need: 70 } },
    }) as GameProgress;
    expect(odd.stories).toEqual({ seen: ["gordo_eggs"], met: { star_gordo: { visits: 2, won: 1, best: 91 } }, day: 1, used: 1, open: null });
    expect((repairGame({ ...old, stories: "x" }) as GameProgress).stories?.open ?? null).toBeNull();
  });
});

describe("in custom games", () => {
  it("follows the rules of the game, not the setting for Story Mode", () => {
    useSettingsStore.setState({ storyScenes: false });
    const snapshot = rulesWith({ stories: { chance: 1, perDay: 2 } });
    expect(store.getState().startCustomGame(options(snapshot))).toBe(true);
    const bot = { ingredients: RULES.ingredients, upgradeIds: ["extra_tables"], employeeIds: ["line_cook"] };
    playDay(store, bot);
    const game = store.getState().progress as GameProgress;
    expect(game.stories?.seen.length).toBeGreaterThanOrEqual(2);
    const off = begin(rulesWith({ stories: { enabled: false } }));
    expect(storyMoments(off.game, off.rules)).toEqual([]);
    expect(dueScene({ ...off.game, daily: { ...off.game.daily, served: 9 } }, off.rules)).toBeNull();
  });

  it("scales the difficulty and the reward, and books the reward as other income", () => {
    const { game, rules, session } = begin(rulesWith({ stories: { points: -10, reward: 2 } }));
    const own = { ...session, stories: true };
    const open = openOffer({ ...game, coins: 100 }, scene("gordo_eggs"), rules);
    expect(openOf(open).need).toBe(60);
    const seated = service.answerStory(open, own, "accept").game;
    const { before, game: after } = serve(seated, [{ ingredientId: "egg", quantity: 1 }, { ingredientId: "fish", quantity: 1 }], own);
    expect(openOf(after).reward).toEqual({ coins: 80, reputation: 16 });
    const ledger = (state: GameProgress) => state.ext?.ledger.at(-1) ?? state.ext?.today;
    expect(JSON.stringify(ledger(after))).not.toBe(JSON.stringify(ledger(before)));
    const harder = compileRuleset(rulesWith({ stories: { points: 15 } }));
    // Never more than the kitchen can do.
    expect(openOf(openOffer(game, scene("gordo_eggs"), harder)).need).toBe(85);
    expect(openOf(openOffer(game, scene("jiroku_drop"), harder)).need).toBeLessThanOrEqual(93);
  });

  it("plays out the same way for the same seed and the same actions", () => {
    const play = () => {
      const snapshot = rulesWith({ stories: { chance: 1 } });
      store.getState().startCustomGame(options(snapshot));
      const bot = { ingredients: RULES.ingredients, upgradeIds: ["extra_tables"], employeeIds: ["line_cook"] };
      playDay(store, bot);
      store.getState().nextDay();
      playDay(store, bot);
      return timeless(store.getState().progress);
    };
    const first = play();
    resetBrowserEnv();
    expect(play()).toEqual(first);
    expect((first as GameProgress).stories?.seen.length).toBeGreaterThan(3);
  });

  it("survives saving, export, and import with an open scene", () => {
    store.getState().startCustomGame(options(baseSnapshot()));
    const { progress, rules } = store.getState();
    store.setState({ progress: openOffer(progress as GameProgress, scene("gordo_eggs"), rules) });
    store.getState().saveNow(true);
    const loaded = loadRun("slot_test");
    expect(loaded.ok && timeless(loaded.file.game.stories)).toEqual(timeless(store.getState().progress?.stories));
    if (!loaded.ok) return;
    const copy = importRun(exportRun(loaded.file.run, loaded.file.game));
    expect(copy?.ok && openOf(copy.file.game)).toMatchObject({ scene: "gordo_eggs", stage: "offer", need: 70 });
    expect(Object.keys(storage.dump()).some((key) => key === "dinnerbits.save.auto.v1")).toBe(false);
  });
});
