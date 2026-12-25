import { beforeEach, describe, expect, it } from "vitest";
import "./support/browserEnv";
import { begin, options, rulesWith } from "./support/customGame";
import { suggestAdditions, suggestDish, type PantryItem } from "../src/game/domain/recommend";
import { OFFICIAL_RULES, compileRuleset } from "../src/game/domain/configuration/configResolver";
import type { RulesetContent, RulesetSnapshot } from "../src/game/domain/configuration/configTypes";
import { mergeContent, onlyEntries } from "../src/game/domain/configuration/contentMerge";
import type { ParamOverrides } from "../src/game/domain/configuration/paramRegistry";
import { presetById } from "../src/game/domain/configuration/configPresets";
import {
  RULE_LIMITS,
  applyTally,
  conditionHolds,
  runRules,
  type RuleContext,
} from "../src/game/domain/configuration/ruleEngine";
import { runningCosts } from "../src/game/domain/bookkeeping";
import { calculateOrderReward } from "../src/game/domain/economy";
import { computeDish, evaluateDish, explainDish, guestFacts, scoreFlavorAgainstTarget } from "../src/game/domain/flavorEngine";
import { marketQuote, marketStatus } from "../src/game/domain/market";
import { generateFlavorTarget, generateRiddle, makeEmptyTarget, targetFocusFlavors } from "../src/game/domain/orders";
import { makeSeed, mulberry32 } from "../src/game/domain/rng";
import { createRun } from "../src/game/domain/runs";
import * as service from "../src/game/domain/service";
import { beginNextDay, spawnCustomer } from "../src/game/domain/simulation";
import type {
  CustomerArchetype,
  DeclarativeRule,
  EvaluationContext,
  FlavorKey,
  FlavorTarget,
  Ingredient,
  RecipeItemInput,
} from "../src/game/domain/types";
import { eventsForDay } from "../src/game/domain/events";
import { modifierSources, seasonForDay, serviceModifiers, weatherForDay } from "../src/game/domain/world";
import { setLanguage } from "../src/game/i18n";

const item = (ingredientId: string, quantity = 2, freshness = 100): RecipeItemInput => ({ ingredientId, quantity, freshness });

function ingredient(content: RulesetContent, id: string, change: Partial<Ingredient> = {}): Ingredient {
  const entry: Ingredient = {
    ...structuredClone(content.ingredients[0]),
    id,
    name: id,
    unlockLevel: 1,
    flavors: { salty: 0, sweet: 0, sour: 0, spicy: 0, bitter: 0, umami: 0 },
    ...change,
  };
  content.ingredients.push(entry);
  return entry;
}

function guest(content: RulesetContent, id: string, change: Partial<CustomerArchetype> = {}): CustomerArchetype {
  const entry = { ...structuredClone(content.customers[0]), id, name: id, unlockLevel: 1, special: false, ...change };
  content.customers.push(entry);
  return entry;
}

const compile = (params: ParamOverrides = {}, change?: (content: RulesetContent) => void) =>
  compileRuleset(rulesWith(params, change));

const rule = (entry: Partial<DeclarativeRule> & Pick<DeclarativeRule, "trigger" | "effects">): DeclarativeRule => ({
  id: "rule",
  name: "Rule",
  description: "",
  match: "all",
  conditions: [],
  ...entry,
});

const flatTarget = (values: Partial<Record<FlavorKey, [number, number, number]>>): FlavorTarget =>
  Object.fromEntries(
    (["salty", "sweet", "sour", "spicy", "bitter", "umami"] as const).map((flavor) => {
      const [min, max, weight] = values[flavor] ?? [0, 1, 0.1];
      return [flavor, { min, max, weight }];
    }),
  ) as unknown as FlavorTarget;

const contextFor = (archetype: CustomerArchetype, target: FlavorTarget): EvaluationContext => ({
  archetype,
  target,
  patienceRemaining: 60,
  patienceMax: 90,
  loyalty: 0,
  event: null,
  notebookLevel: 0,
  difficultyTolerance: 0,
  staffBonus: 0,
});

beforeEach(() => setLanguage("en"));

describe("custom ingredients", () => {
  it("contribute by quantity, freshness, and intensity", () => {
    const rules = compile({}, (content) => {
      ingredient(content, "syrup", { flavors: { salty: 0, sweet: 4, sour: 0, spicy: 0, bitter: 0, umami: 0 }, intensity: 0.5 });
    });
    const raw = (recipe: RecipeItemInput[]) => explainDish(recipe, rules).trace.raw.sweet;
    expect(raw([item("syrup", 1)])).toBeCloseTo(4 * 0.5 * 0.7);
    expect(raw([item("syrup", 2)])).toBeCloseTo(4 * 0.5);
    expect(raw([item("syrup", 3)])).toBeCloseTo(4 * 0.5 * 1.25);
    expect(raw([item("syrup", 2, 0)])).toBeCloseTo(4 * 0.5 * 0.85);
  });

  it("respect contribution caps, duplicate handling, and rounding", () => {
    const sweet = (params: ParamOverrides, recipe: RecipeItemInput[]) =>
      computeDish(recipe, compile(params, (content) => void ingredient(content, "syrup", { flavors: { salty: 0, sweet: 3, sour: 0, spicy: 0, bitter: 0, umami: 0 } })), undefined).flavors.sweet;
    expect(sweet({ flavor: { contributionCap: 2 } }, [item("syrup", 3)])).toBe(2);
    const twice = [item("syrup", 1), item("syrup", 2)];
    expect(sweet({ flavor: { duplicates: "merge" } }, twice)).toBe(4);
    expect(sweet({ flavor: { duplicates: "first" } }, twice)).toBe(2);
    expect(sweet({ flavor: { duplicates: "strongest" } }, twice)).toBe(3);
    expect(sweet({ flavor: { rounding: "up" } }, [item("syrup", 1)])).toBe(3);
    expect(sweet({ flavor: { rounding: "down" } }, [item("syrup", 1)])).toBe(2);
    expect(sweet({ flavor: { rounding: "half" } }, [item("syrup", 3)])).toBe(4);
  });

  it("can spoil into the dish, clash, and change its depth", () => {
    const rules = compile({ quality: { clashPenalty: 0.1 } }, (content) => {
      const mild = { salty: 2, sweet: 0, sour: 0, spicy: 0, bitter: 0, umami: 0 };
      ingredient(content, "old_milk", { flavors: mild, spoilAt: 30, spoilEffect: "sour" });
      ingredient(content, "smoke", { flavors: mild, cookingEffect: "deepen", quality: 0.05 });
      ingredient(content, "loner", { flavors: mild, avoidWith: ["smoke"] });
    });
    expect(computeDish([item("old_milk", 2, 31)], rules).flavors.sour).toBe(0);
    expect(computeDish([item("old_milk", 2, 30)], rules).flavors.sour).toBe(1);
    expect(computeDish([item("smoke")], rules).flavors.umami).toBe(1);
    const alone = computeDish([item("loner"), item("old_milk")], rules).quality;
    const clash = computeDish([item("loner"), item("smoke")], rules).quality;
    // Half of the +5% quality of one ingredient, minus the clash.
    expect(clash - alone).toBeCloseTo(0.025 - 0.1, 1);
  });

  it("can be bought, cooked, and served like any other", () => {
    const snapshot = rulesWith({}, (content) => {
      ingredient(content, "moon_cheese", { cost: 3, flavors: { salty: 3, sweet: 1, sour: 0, spicy: 0, bitter: 0, umami: 3 } });
      content.start.stock.push({ ingredientId: "moon_cheese", quantity: 4 });
    });
    const { game: start, session } = begin(snapshot);
    let game = service.buyIngredient(start, session, "moon_cheese", 3).game;
    expect(game.inventory.moon_cheese.quantity).toBe(7);
    while (!game.customers.some((entry) => entry.state === "waiting")) game = service.advanceService(game, session, 1).game;
    game = service.takeOrder(game, session, game.customers[0].id).game;
    const slotId = game.slots.find((slot) => slot.visitId)?.id as string;
    game = service.addIngredient(game, session, slotId, "moon_cheese").game;
    game = service.startCooking(game, session, slotId).game;
    while (game.slots.find((slot) => slot.id === slotId)?.phase !== "ready") game = service.advanceService(game, session, 1).game;
    const served = service.serveDish(game, session, slotId);
    expect(served.ok).toBe(true);
    expect(served.game.servedLog[0].ingredients[0].ingredientId).toBe("moon_cheese");
    expect(served.game.inventory.moon_cheese.quantity).toBe(6);
  });

  it("follow seasons and category settings at the market", () => {
    const snapshot = rulesWith({ seasons: { enabled: true } }, (content) => {
      ingredient(content, "pumpkin", { seasons: ["autumn"] });
      ingredient(content, "relic", { category: "hidden" });
      content.categories.push({ key: "hidden", label: "Hidden", icon: "leaf", color: "#ffffff", market: false });
    });
    const { game, rules } = begin(snapshot);
    expect(marketStatus(game, rules.ingredientById.pumpkin, rules)).toBe("offSeason");
    expect(marketStatus(game, rules.ingredientById.relic, rules)).toBe("unsold");
    let later = game;
    while (later.ext?.seasonId !== "autumn") later = beginNextDay(later, rules).game;
    expect(marketStatus(later, rules.ingredientById.pumpkin, rules)).toBe("available");
  });
});

describe("custom flavors", () => {
  it("ignore a disabled flavor everywhere", () => {
    const rules = compile({}, (content) => {
      content.flavors = content.flavors.map((entry) => (entry.key === "sour" ? { ...entry, enabled: false } : entry));
    });
    const dish = computeDish([item("lemon", 3), item("fish", 2)], rules);
    expect(dish.flavors.sour).toBe(0);
    const lenient = scoreFlavorAgainstTarget(dish.flavors, flatTarget({ sour: [5, 5, 3] }), rules);
    const without = scoreFlavorAgainstTarget(dish.flavors, flatTarget({ sour: [0, 0, 3] }), rules);
    expect(lenient.score).toBe(without.score);
    for (let seed = 1; seed < 60; seed++) {
      const target = generateFlavorTarget(rules.customers[seed % rules.customers.length], mulberry32(seed), 8, rules);
      expect(targetFocusFlavors(target)).not.toContain("sour");
    }
  });

  it("weigh important flavors more", () => {
    const target = flatTarget({ salty: [4, 4, 1], sweet: [2, 2, 1] });
    const flavors = { salty: 0, sweet: 2, sour: 0, spicy: 0, bitter: 0, umami: 0 };
    const score = (importance: number) =>
      scoreFlavorAgainstTarget(
        flavors,
        target,
        compile({}, (content) => {
          content.flavors = content.flavors.map((entry) => (entry.key === "salty" ? { ...entry, importance } : entry));
        }),
      ).score;
    expect(score(3)).toBeLessThan(score(1));
    expect(score(0.2)).toBeGreaterThan(score(1));
  });
});

describe("custom pairings and conflicts", () => {
  const experimental = compileRuleset(presetById("official_experimental")?.ruleset as RulesetSnapshot);

  it("applies Tropical Harmony from the design document", () => {
    const rules = compile({}, (content) => {
      content.synergies.push({
        id: "tropical_harmony",
        label: "Tropical Harmony",
        description: "",
        ingredients: ["mango", "coconut_milk"],
        bonus: { sweet: 1, sour: 0, umami: 1 },
      });
    });
    const recipe = [item("mango"), item("coconut_milk")];
    const before = explainDish(recipe, OFFICIAL_RULES).trace.raw;
    const after = explainDish(recipe, rules);
    expect(after.calculation.synergies.map((hit) => hit.label)).toContain("Tropical Harmony");
    expect(after.trace.raw.sweet - before.sweet).toBeCloseTo(1);
    expect(after.trace.raw.sour - before.sour).toBeCloseTo(0);
    expect(after.trace.raw.umami - before.umami).toBeCloseTo(1);
  });

  it("needs every ingredient, meets extra conditions, and stops at the limit", () => {
    const build = (limit: number) =>
      compile({ synergy: { limit } }, (content) => {
        content.synergies = [
          { id: "trio", label: "Trio", description: "", ingredients: ["fish", "lemon", "salt"], bonus: { sweet: 1 } },
          {
            id: "generous",
            label: "Generous",
            description: "",
            ingredients: ["fish", "lemon"],
            bonus: { sweet: 1 },
            priority: 5,
            conditions: [{ subject: "dish.units", op: ">=", value: 6 }],
          },
        ];
      });
    const hits = (limit: number, recipe: RecipeItemInput[]) => computeDish(recipe, build(limit)).synergies.map((hit) => hit.id);
    expect(hits(9, [item("fish"), item("lemon")])).toEqual([]);
    expect(hits(9, [item("fish"), item("lemon"), item("salt", 1)])).toEqual(["trio"]);
    expect(hits(9, [item("fish"), item("lemon"), item("salt")])).toEqual(["generous", "trio"]);
    expect(hits(1, [item("fish"), item("lemon"), item("salt")])).toEqual(["generous"]);
  });

  it("fires once per dish unless it may repeat", () => {
    const sweet = (stacks?: number) => {
      const rules = compile({ conflicts: { salt: false, crowding: false } }, (content) => {
        content.synergies = [
          { id: "pair", label: "Pair", description: "", ingredients: ["salt", "fish"], bonus: { sweet: 1 }, ...(stacks ? { stacks } : {}) },
        ];
      });
      return explainDish([item("salt", 3), item("fish", 2)], rules).trace.raw.sweet - explainDish([item("salt", 3), item("fish", 2)], compile({ conflicts: { salt: false }, synergy: { enabled: false } })).trace.raw.sweet;
    };
    expect(sweet()).toBeCloseTo(1);
    // The scarcer ingredient decides how often a repeating pairing fires.
    expect(sweet(3)).toBeCloseTo(2);
  });

  it("applies Excessive Sweetness from the design document", () => {
    const recipe = [item("honey", 3), item("sugar", 1), item("mushroom", 2)];
    const { calculation, trace } = explainDish(recipe, experimental);
    const plain = explainDish(
      recipe,
      compileRuleset({
        params: experimental.params,
        content: { ...experimental.snapshot.content, conflicts: [] },
      }),
    );
    expect(trace.steps.some((step) => step.label.includes("Excessive Sweetness"))).toBe(true);
    expect(calculation.conflicts.map((hit) => hit.id)).toContain("excessive_sweetness");
    expect(trace.raw.umami).toBeCloseTo(plain.trace.raw.umami - 1);
    expect(calculation.quality).toBeCloseTo(plain.calculation.quality * 0.95, 1);
    const balanced = computeDish([item("honey", 3), item("dark_chocolate", 3)], experimental);
    expect(balanced.conflicts.map((hit) => hit.id)).not.toContain("excessive_sweetness");
  });

  it("explains every step so the parts add up to the dish", () => {
    const recipes = [
      [item("mango"), item("coconut_milk"), item("chili")],
      [item("honey", 5), item("sugar", 5), item("mushroom", 2)],
      [item("fish", 3), item("lemon", 1), item("salt", 3), item("wasabi", 4, 30)],
    ];
    for (const rules of [OFFICIAL_RULES, experimental]) {
      for (const recipe of recipes) {
        const { calculation, trace } = explainDish(recipe, rules);
        expect(calculation).toEqual(computeDish(recipe, rules));
        for (const flavor of rules.flavorOrder) {
          const total = trace.steps.reduce((sum, step) => sum + (step.change[flavor] ?? 0), 0);
          expect(total).toBeCloseTo(calculation.flavors[flavor]);
        }
      }
    }
  });
});

describe("custom guests", () => {
  it("ask for their own ranges and number of flavors", () => {
    const rules = compile({}, (content) => {
      guest(content, "purist", {
        favorites: ["umami"],
        disliked: ["sweet"],
        focusCount: 1,
        ranges: { umami: { min: 4, max: 5 } },
      });
    });
    for (let seed = 1; seed <= 20; seed++) {
      const target = generateFlavorTarget(rules.customerById.purist, mulberry32(seed), 3, rules);
      expect(targetFocusFlavors(target)).toEqual(["umami"]);
      expect(target.umami).toMatchObject({ min: 4, max: 5 });
      expect(target.sweet).toMatchObject({ min: 0, max: 0 });
    }
  });

  it("combine any traits", () => {
    const { game, rules } = begin(
      rulesWith({}, (content) => {
        guest(content, "plain", { patience: 100 });
        guest(content, "rushed", { patience: 100, traits: ["impatient", "generous"] });
      }),
    );
    const { impatient, generous } = rules.traitById;
    const recipe = [item("fish"), item("lemon")];
    const target = flatTarget({ salty: [1, 5, 1] });
    const pay = (id: string) => {
      const archetype = rules.customerById[id];
      const evaluation = evaluateDish(recipe, contextFor(archetype, target), rules);
      return calculateOrderReward(
        recipe,
        evaluation,
        { archetype, patienceRemaining: 60, patienceMax: 90, event: null, rewardMultiplier: 1, difficultyReward: 1 },
        rules,
      );
    };
    expect(pay("rushed").tip).toBeGreaterThan(pay("plain").tip);
    expect(impatient.patience).toBeLessThan(1);
    expect(generous.tip).toBeGreaterThan(1);
    const seated = (id: string) =>
      spawnCustomer(
        { ...game, customers: [], event: { ...(game.event ?? ({} as never)), forceArchetype: id, patienceMultiplier: 1, spawnMultiplier: 1 } as never },
        rules,
      ).visit;
    expect(seated("rushed")?.archetypeId).toBe("rushed");
    expect(seated("rushed")?.maxPatience).toBeLessThan(seated("plain")?.maxPatience as number);
  });

  it("remember what they spent, liked, and disliked", () => {
    const bot = begin(rulesWith({ guests: { requestChance: 1, requestLoyalty: 0 } }));
    let { game } = bot;
    const { session } = bot;
    while (!game.customers.some((entry) => entry.state === "waiting" && entry.request)) {
      game = service.advanceService(game, session, 1).game;
      if (game.pendingReport) game = service.startNextDay(game, session).game;
    }
    const visit = game.customers.find((entry) => entry.request);
    expect(visit).toBeDefined();
    if (!visit?.request) return;
    game = { ...game, inventory: { ...game.inventory, [visit.request]: { quantity: 3, freshness: 100 } } };
    game = service.takeOrder(game, session, visit.id).game;
    const slotId = game.slots.find((slot) => slot.visitId === visit.id)?.id as string;
    game = service.addIngredient(game, session, slotId, visit.request).game;
    game = service.startCooking(game, session, slotId).game;
    while (game.slots.find((slot) => slot.id === slotId)?.phase !== "ready") game = service.advanceService(game, session, 0.5).game;
    game = service.serveDish(game, session, slotId).game;
    const history = game.ext?.guests[visit.archetypeId];
    const [record] = game.servedLog;
    expect(history).toMatchObject({ requestsMet: 1, bestScore: record.score, worstScore: record.score });
    expect(history?.spending).toBeGreaterThanOrEqual(record.coins);
    expect(history?.history).toHaveLength(1);
  });
});

describe("guests who are expected", () => {
  const visits = (params: ParamOverrides, change: (content: RulesetContent) => void) => {
    const { session, ...start } = begin(rulesWith({ difficulty: { guestFrequency: 3 }, ...params }, change));
    let { game } = start;
    const seen = new Map<string, string>();
    while (!game.pendingReport) {
      game = service.advanceService(game, session, 2).game;
      for (const visit of game.customers) seen.set(visit.id, visit.archetypeId);
    }
    return [...seen.values()];
  };
  const invitation = (content: RulesetContent, id: string, archetypeId: string) => ({
    ...structuredClone(content.events[0]),
    id,
    title: id,
    days: [1],
    forceArchetype: archetypeId,
  });

  it("come once a day for an event, however many events there are", () => {
    const setup = { events: { chance: 0 }, limits: { dailyEvents: 3 }, progression: { unlockEverything: true } };
    const all = visits(setup, (content) => {
      content.events = [invitation(content, "one", "grandma_mabel"), invitation(content, "two", "critic_vivienne")];
      for (const entry of content.customers) if (/grandma|critic/.test(entry.id)) entry.arrivalWeight = 0;
    });
    expect(all.length).toBeGreaterThan(8);
    expect(all.filter((id) => id === "grandma_mabel")).toHaveLength(1);
    expect(all.filter((id) => id === "critic_vivienne")).toHaveLength(1);
  });

  it("come at most once a day when they are special", () => {
    const all = visits({ events: { chance: 0 }, progression: { unlockEverything: true } }, (content) => {
      content.events = [];
      for (const entry of content.customers) if (entry.id === "critic_vivienne") entry.arrivalWeight = 10;
    });
    expect(all.filter((id) => id === "critic_vivienne")).toHaveLength(1);
  });
});

describe("riddles without a craving", () => {
  it("still say something, in every language", () => {
    const rules = compile();
    const archetype = rules.customerById.grandma_mabel;
    for (const language of ["en", "es", "id", "ja", "zh", "hi"] as const) {
      setLanguage(language);
      for (let seed = 0; seed < 30; seed++) {
        const { text } = generateRiddle(makeEmptyTarget(rules), archetype, mulberry32(seed), rules);
        expect(text.length, language).toBeGreaterThan(5);
        expect(text, language).not.toMatch(/undefined|\{\w+\}| ,|\s\s/);
      }
    }
    setLanguage("en");
  });
});

describe("custom economy rules", () => {
  const market = (id: string, entry: DeclarativeRule, params: ParamOverrides = {}, day = 1) => {
    const { game, rules } = begin(rulesWith({ events: { enabled: false }, ...params }, (content) => void content.rules.push(entry)));
    return marketQuote({ ...game, day, seasonal: [] }, rules.ingredientById[id], 1, rules).unitPrice / rules.ingredientById[id].cost;
  };

  it("raise prices every seven days", () => {
    const weekly = rule({ trigger: "market", effects: [{ target: "market.price", op: "multiply", value: 1.1, per: "week" }] });
    expect(market("fish", weekly, {}, 7)).toBeCloseTo(1);
    expect(market("fish", weekly, {}, 8)).toBeCloseTo(1.1);
    expect(market("fish", weekly, {}, 22)).toBeCloseTo(1.1 ** 3);
  });

  it("subsidize sustainable ingredients only", () => {
    const subsidy = rule({
      trigger: "market",
      conditions: [{ subject: "ingredient.sustainable", op: "==", value: 1 }],
      effects: [{ target: "market.price", op: "multiply", value: 0.8 }],
    });
    const green = OFFICIAL_RULES.ingredients.find((entry) => entry.sustainable)?.id as string;
    const other = OFFICIAL_RULES.ingredients.find((entry) => !entry.sustainable)?.id as string;
    expect(market(green, subsidy)).toBeCloseTo(0.8);
    expect(market(other, subsidy)).toBeCloseTo(1);
  });

  it("raise the rent with the restaurant level", () => {
    const { game, rules } = begin(
      rulesWith({ upkeep: { rent: 100 } }, (content) => {
        content.rules.push(rule({ trigger: "dayEnd", effects: [{ target: "cost.rent", op: "add", value: 15, per: "level" }] }));
      }),
    );
    expect(runningCosts({ ...game, level: 1 }, rules).rent).toBe(100);
    const report = service.closeDay({ ...game, level: 4, coins: 5000 }, { rules }, true).game.pendingReport;
    expect(report?.finance?.rent).toBe(145);
    // The notes of the day name what made it a loss.
    expect(report?.notes).toContain("The day ended in the red. Running costs ate into the till.");
  });

  it("let special guests pay a premium", () => {
    const { game, session, rules } = begin(
      rulesWith({}, (content) => {
        content.rules.push(
          rule({
            trigger: "order",
            conditions: [{ subject: "customer.special", op: "==", value: 1 }],
            effects: [{ target: "order.pay", op: "multiply", value: 2 }],
          }),
        );
      }),
    );
    const earn = (archetypeId: string, active: boolean) => {
      const own = active ? session : { ...session, rules: compileRuleset({ ...rules.snapshot, content: { ...rules.snapshot.content, rules: [] } }) };
      const seated = spawnCustomer({ ...game, level: 8, event: { forceArchetype: archetypeId, spawnMultiplier: 1, patienceMultiplier: 1, rewardMultiplier: 1, freshnessBonus: 0 } as never }, own.rules);
      expect(seated.visit?.archetypeId).toBe(archetypeId);
      const target = flatTarget({ salty: [0, 5, 1], sour: [0, 5, 1], umami: [0, 5, 1], bitter: [0, 5, 0.1], spicy: [0, 5, 0.1], sweet: [0, 5, 0.1] });
      let current = { ...seated.game, event: null, customers: seated.game.customers.map((entry) => ({ ...entry, target })) };
      current = service.takeOrder(current, own, current.customers[0].id).game;
      const slotId = current.slots.find((slot) => slot.visitId)?.id as string;
      current = service.addIngredient(current, own, slotId, "fish").game;
      current = service.startCooking(current, own, slotId).game;
      while (current.slots.find((slot) => slot.id === slotId)?.phase !== "ready") current = service.advanceService(current, own, 0.5).game;
      return service.serveDish(current, own, slotId).game.servedLog[0].coins;
    };
    const special = rules.customers.find((entry) => entry.special)?.id as string;
    const regular = rules.customers.find((entry) => !entry.special)?.id as string;
    expect(earn(special, true) / earn(special, false)).toBeCloseTo(2, 1);
    expect(earn(regular, true)).toBe(earn(regular, false));
  });

  it("devalue unsold stock and unlock content", () => {
    const { game, session } = begin(
      rulesWith({ market: { selling: true } }, (content) => {
        content.rules.push(
          rule({ id: "aging", trigger: "dayEnd", effects: [{ target: "inventory.value", op: "multiply", value: 0.9 }] }),
          rule({
            id: "gift",
            trigger: "dayEnd",
            conditions: [{ subject: "time.day", op: ">=", value: 2 }],
            effects: [
              { target: "unlock.ingredient", op: "unlock", value: "truffle" },
              { target: "notify", op: "notify", value: "A forager sends truffles." },
            ],
          }),
        );
      }),
    );
    const first = service.closeDay(game, session, true);
    expect(first.game.ext?.inventoryFactor).toBeCloseTo(0.9);
    expect(marketStatus(first.game, session.rules.ingredientById.truffle, session.rules)).toBe("locked");
    const second = service.closeDay(service.startNextDay(first.game, session).game, session, true);
    expect(second.game.ext?.inventoryFactor).toBeCloseTo(0.81);
    expect(second.notices.map((notice) => notice.title + (notice.message ?? ""))).toEqual(
      expect.arrayContaining([expect.stringContaining("A forager sends truffles.")]),
    );
    expect(marketStatus(second.game, session.rules.ingredientById.truffle, session.rules)).toBe("available");
  });
});

describe("learned skills", () => {
  it("restock in the morning like an employee who can", () => {
    const { rules, ...start } = begin(
      rulesWith({ progression: { trees: true } }, (content) => {
        const [node] = content.trees[0].nodes;
        node.skills = { morningRestock: 3 };
        content.start.stock = [];
      }),
    );
    const { id } = rules.trees[0].nodes[0];
    const units = (skills: string[]) => {
      const game = { ...start.game, ext: { ...start.game.ext!, skills } };
      return Object.values(beginNextDay(game, rules).game.inventory).reduce((sum, stock) => sum + stock.quantity, 0);
    };
    expect(units([])).toBe(0);
    expect(units([id])).toBeGreaterThan(0);
  });
});

describe("rule engine", () => {
  const run = (entry: DeclarativeRule, context: RuleContext = {}) => runRules([entry], entry.trigger, context);

  it("compares numbers, references, lists, and intervals", () => {
    const context: RuleContext = { "time.day": 14, "event.id": ["rainy_rush"], "weather.id": "sunny" };
    const holds = (subject: string, op: string, value: number | string) => conditionHolds({ subject, op: op as never, value }, context);
    expect(holds("time.day", "every", 7)).toBe(true);
    expect(holds("time.day", "every", 4)).toBe(false);
    expect(holds("time.day", "every", 0)).toBe(false);
    expect(holds("event.id", "==", "rainy_rush")).toBe(true);
    expect(holds("event.id", "!=", "rainy_rush")).toBe(false);
    expect(holds("weather.id", "==", "rainy")).toBe(false);
    expect(holds("day.profit", "<", 5)).toBe(false);
  });

  it("compares free text in any case, but IDs exactly", () => {
    const context: RuleContext = { "dish.tag": ["spring", "raw"], "customer.category": "Regular", "ingredient.id": "salt" };
    const holds = (subject: string, op: string, value: string) => conditionHolds({ subject, op: op as never, value }, context);
    expect(holds("dish.tag", "==", "Spring")).toBe(true);
    expect(holds("dish.tag", "!=", "SPRING")).toBe(false);
    expect(holds("customer.category", "==", "regular")).toBe(true);
    expect(holds("ingredient.id", "==", "Salt")).toBe(false);
  });

  it("checks the guest category as authored, in every language", () => {
    const rules = compile({}, (content) => {
      content.locales = { es: { Tourist: "Turista" } };
      guest(content, "walker", { category: "Tourist" });
    });
    const facts = () => {
      const { walker } = rules.customerById;
      return { shown: walker.category, compared: guestFacts(walker, 0, rules)["customer.category"] };
    };
    expect(facts()).toEqual({ shown: "Tourist", compared: "Tourist" });
    setLanguage("es");
    expect(facts()).toEqual({ shown: "Turista", compared: "Tourist" });
  });

  it("clamps every result and survives hostile numbers", () => {
    const huge = run(rule({ trigger: "market", effects: Array.from({ length: 8 }, () => ({ target: "market.price", op: "multiply" as const, value: 1e9 })) }));
    expect(applyTally(huge, "market.price", 10)).toBe(200);
    const broken = run(
      rule({
        trigger: "dayEnd",
        effects: [
          { target: "game.coins", op: "add", value: Number.POSITIVE_INFINITY },
          { target: "game.coins", op: "add", value: Number.NaN },
          { target: "__proto__", op: "add", value: 5 },
          { target: "constructor", op: "unlock", value: "x" },
        ],
      }),
    );
    expect(broken.add).toEqual({});
    expect(broken.unlocks).toEqual([]);
    const century = run(rule({ trigger: "market", effects: [{ target: "market.price", op: "multiply", value: 2, per: "day" }] }), { "time.day": 1e9 });
    expect(applyTally(century, "market.price", 10)).toBe(200);
  });

  it("stops after its limits", () => {
    const many = Array.from({ length: RULE_LIMITS.rulesPerEvaluation + 50 }, (_, index) =>
      rule({ id: `r${index}`, trigger: "dish", effects: [{ target: "dish.quality", op: "add", value: 0.0001 }] }),
    );
    expect(runRules(many, "dish", {}).fired).toHaveLength(RULE_LIMITS.rulesPerEvaluation);
    const wide = rule({ trigger: "dayEnd", effects: Array.from({ length: 40 }, () => ({ target: "game.coins", op: "add" as const, value: 1 })) });
    expect(run(wide).add["game.coins"]).toBe(RULE_LIMITS.effectsPerRule);
  });
});

describe("events, weather, and seasons", () => {
  it("run on their days, for their duration, and at their hours", () => {
    const snapshot = rulesWith({ events: { chance: 0 } }, (content) => {
      content.events = [
        {
          ...structuredClone(content.events[0]),
          id: "harbor_fair",
          title: "Harbor Fair",
          days: [2],
          durationDays: 3,
          startMinute: 720,
          endMinute: 900,
          spawnMultiplier: 2,
          patienceMultiplier: 1,
          rewardMultiplier: 1,
          freshnessBonus: 0,
        },
      ];
    });
    const { rules, ...start } = begin(snapshot);
    let { game } = start;
    const seen: string[] = [];
    for (let day = 1; day <= 6; day++) {
      seen.push(game.event?.id ?? "-");
      if (game.event) {
        expect(serviceModifiers({ ...game, timeMinute: 600 }, rules).arrivals).toBe(1);
        expect(serviceModifiers({ ...game, timeMinute: 800 }, rules).arrivals).toBe(2);
      }
      game = beginNextDay(game, rules).game;
    }
    expect(seen).toEqual(["-", "harbor_fair", "harbor_fair", "harbor_fair", "-", "-"]);
  });

  it("change freshness on the first morning and on every night they last, whatever their hours", () => {
    const freshness = (change: Partial<RulesetContent["events"][number]>) => {
      const snapshot = rulesWith({ events: { chance: 0 }, freshness: { seasonalBonus: 0 } }, (content) => {
        content.events = [
          {
            ...structuredClone(content.events[0]),
            id: "chill",
            title: "Chill",
            days: [2],
            durationDays: 3,
            startMinute: 700,
            endMinute: 900,
            freshnessBonus: 0,
            decayMultiplier: 1,
            ...change,
          },
        ];
      });
      const { rules, ...start } = begin(snapshot);
      let { game } = start;
      return Array.from({ length: 5 }, () => {
        const now = game.inventory.fish.freshness;
        game = beginNextDay(game, rules).game;
        return now;
      });
    };
    const plain = freshness({});
    const loss = plain[0] - plain[1];
    expect(loss).toBeGreaterThan(0);
    const steps = (values: number[]) => values.slice(1).map((value, index) => values[index] - value);
    expect(steps(plain)).toEqual([loss, loss, loss, loss]);
    expect(steps(freshness({ freshnessBonus: -10 }))).toEqual([loss + 10, loss, loss, loss]);
    expect(steps(freshness({ decayMultiplier: 0 }))).toEqual([0, 0, 0, loss]);
  });

  it("start with an empty day, not with the numbers of yesterday", () => {
    const rules = compile({ events: { chance: 0 } }, (content) => {
      content.events = [
        {
          ...structuredClone(content.events[0]),
          id: "busy",
          title: "Busy",
          days: [2],
          conditions: [{ subject: "restaurant.waste", op: ">=", value: 1 }],
        },
      ];
    });
    const { game } = begin(rules.snapshot);
    const messy = { ...game, daily: { ...game.daily, waste: 9, served: 20 } };
    expect(beginNextDay(messy, rules).game.event).toBeNull();
  });

  it("wait for their conditions and pay their reward", () => {
    const snapshot = rulesWith({ events: { chance: 0 } }, (content) => {
      content.events = [
        {
          ...structuredClone(content.events[0]),
          id: "gala",
          title: "Gala",
          days: [1, 2],
          conditions: [{ subject: "restaurant.reputation", op: ">=", value: 50 }],
          reward: { coins: 75, reputation: 3, ingredientId: "", quantity: 0, minServed: 0 },
        },
      ];
    });
    const { game, rules, session } = begin(snapshot);
    expect(game.event).toBeNull();
    const next = beginNextDay({ ...game, reputation: 60 }, rules).game;
    expect(next.event?.id).toBe("gala");
    const closed = service.closeDay(next, session, true).game;
    expect(closed.coins).toBe(next.coins + 75);
    expect(closed.reputation).toBe(next.reputation + 3);
  });

  it("follow a custom calendar", () => {
    const rules = compile({ seasons: { enabled: true }, weather: { enabled: true } }, (content) => {
      content.seasons = [
        { ...content.seasons[0], id: "wet", days: 2, weather: { rainy: 100, sunny: 0, cloudy: 0, stormy: 0, hot: 0, cold: 0, snowy: 0 } },
        { ...content.seasons[1], id: "dry", days: 3, weather: { sunny: 100, rainy: 0, cloudy: 0, stormy: 0, hot: 0, cold: 0, snowy: 0 } },
      ];
    });
    const calendar = Array.from({ length: 7 }, (_, index) => seasonForDay(index + 1, rules));
    expect(calendar.map((entry) => entry?.season.id)).toEqual(["wet", "wet", "dry", "dry", "dry", "wet", "wet"]);
    expect(calendar.map((entry) => entry?.dayOfSeason)).toEqual([1, 2, 1, 2, 3, 1, 2]);
    const weather = calendar.map((entry, index) => weatherForDay(5, index + 1, entry?.season ?? null, rules)?.id);
    expect(weather).toEqual(["rainy", "rainy", "sunny", "sunny", "sunny", "rainy", "rainy"]);
  });

  it("show the player every modifier that applies", () => {
    const { game, rules } = begin(rulesWith({ weather: { enabled: true }, seasons: { enabled: true }, difficulty: { dynamic: true } }));
    const busy = { ...game, ext: { ...(game.ext as NonNullable<typeof game.ext>), pace: 2, weatherId: "stormy" } };
    const sources = modifierSources(busy, rules);
    expect(sources.map((source) => source.kind)).toEqual(expect.arrayContaining(["weather", "season", "pace"]));
    const total = serviceModifiers(busy, rules);
    for (const key of Object.keys(total) as Array<keyof typeof total>) {
      expect(sources.reduce((product, source) => product * (source.factors[key] ?? 1), 1)).toBeCloseTo(total[key]);
    }
  });

  it("happen as often as the settings promise", () => {
    const rate = (params: ParamOverrides) => {
      const rules = compile({ ...params, events: { scheduled: false, ...params.events } });
      const days = Array.from({ length: 2000 }, (_, day) => eventsForDay(9, day + 1, 8, rules).length);
      return days.reduce((sum, count) => sum + count, 0) / days.length;
    };
    expect(rate({})).toBeCloseTo(0.52, 1);
    expect(rate({ difficulty: { eventFrequency: 0.5 } })).toBeCloseTo(0.26, 1);
    expect(rate({ events: { enabled: false } })).toBe(0);
  });
});

describe("dynamic difficulty", () => {
  it("changes arrivals and patience only, never flavors or scores", () => {
    const snapshot = rulesWith({ difficulty: { dynamic: true } });
    const { game, rules } = begin(snapshot);
    const paced = (pace: number) => ({ ...game, ext: { ...(game.ext as NonNullable<typeof game.ext>), pace } });
    expect(serviceModifiers(paced(3), rules).patience).toBeLessThan(serviceModifiers(paced(0), rules).patience);
    const spawn = (pace: number) => spawnCustomer(paced(pace), rules).visit;
    expect(spawn(3)?.target).toEqual(spawn(-3)?.target);
    expect(spawn(3)?.archetypeId).toBe(spawn(-3)?.archetypeId);
    const factors = modifierSources(paced(3), rules).find((source) => source.kind === "pace")?.factors;
    expect(Object.keys(factors ?? {}).sort()).toEqual(["arrivals", "patience"]);
  });

  it("stays off unless it is switched on", () => {
    const { game, rules } = begin(rulesWith());
    const paced = { ...game, ext: { ...(game.ext as NonNullable<typeof game.ext>), pace: 5 } };
    expect(modifierSources(paced, rules).some((source) => source.kind === "pace")).toBe(false);
  });
});

describe("content merging", () => {
  it("replaces in place, adds at the end, and leaves the sources alone", () => {
    const base = rulesWith().content;
    const before = JSON.stringify(base);
    const lemon = { ...base.ingredients.find((entry) => entry.id === "lemon"), name: "Amalfi Lemon" } as Ingredient;
    const extra = { ...base.ingredients[0], id: "pomelo", name: "Pomelo" };
    const { content, notes } = mergeContent(base, { ingredients: [lemon, extra] });
    expect(content.ingredients.map((entry) => entry.id)).toEqual([...base.ingredients.map((entry) => entry.id), "pomelo"]);
    expect(content.ingredients.find((entry) => entry.id === "lemon")?.name).toBe("Amalfi Lemon");
    expect(notes).toEqual([
      { list: "ingredients", id: "lemon", kind: "replaced" },
      { list: "ingredients", id: "pomelo", kind: "added" },
    ]);
    expect(JSON.stringify(base)).toBe(before);
  });

  it("never grows fixed lists or goes past a ceiling", () => {
    const base = rulesWith().content;
    const upgrade = { ...base.upgrades[0], id: "rooftop" };
    const many = Array.from({ length: 200 }, (_, index) => ({ ...base.customers[0], id: `extra_${index}` }));
    const { content, notes } = mergeContent(base, { upgrades: [upgrade], customers: many });
    expect(content.upgrades).toHaveLength(9);
    expect(content.customers).toHaveLength(120);
    expect(notes.filter((note) => note.kind === "dropped").length).toBe(1 + 200 - (120 - base.customers.length));
  });

  it("switches off what a scenario leaves out", () => {
    const content = onlyEntries(rulesWith().content, "customers", ["grandma_mabel"]);
    expect(content.customers.filter((entry) => entry.enabled !== false).map((entry) => entry.id)).toEqual(["grandma_mabel"]);
  });
});

describe("recommendations", () => {
  const pantry: PantryItem[] = OFFICIAL_RULES.ingredients.map((entry) => ({ ingredientId: entry.id, available: Infinity, freshness: 100 }));
  const contexts = OFFICIAL_RULES.customers.flatMap((archetype) =>
    [1, 2, 3].map((seed) =>
      contextFor(archetype, generateFlavorTarget(archetype, mulberry32(makeSeed(seed, archetype.id)), 6, OFFICIAL_RULES)),
    ),
  );

  it("find dishes that really score what they promise", () => {
    for (const context of contexts) {
      const idea = suggestDish(context, pantry, OFFICIAL_RULES);
      expect(idea).not.toBeNull();
      if (!idea) continue;
      expect(evaluateDish(idea.recipe, context, OFFICIAL_RULES).score).toBe(idea.score);
      expect(idea.score).toBeGreaterThanOrEqual(80);
    }
  });

  it("only suggest additions that help, with exact numbers", () => {
    const recipe = [item("fish", 1), item("sugar", 1)];
    for (const context of contexts) {
      const before = evaluateDish(recipe, context, OFFICIAL_RULES);
      for (const idea of suggestAdditions(recipe, context, pantry, OFFICIAL_RULES)) {
        const after = evaluateDish(idea.recipe, context, OFFICIAL_RULES);
        expect(idea.gain).toBeGreaterThan(0);
        expect(idea.score).toBe(after.score);
        expect(idea.gain).toBe(after.score - before.score);
        expect(idea.added).toHaveLength(1);
        for (const [flavor, change] of Object.entries(idea.change)) {
          const key = flavor as FlavorKey;
          expect(after.calculation.flavors[key] - before.calculation.flavors[key]).toBe(change);
        }
      }
    }
  });

  it("use only what is in stock and give the same answer every time", () => {
    const [context] = contexts;
    const small: PantryItem[] = [
      { ingredientId: "fish", available: 1, freshness: 80 },
      { ingredientId: "lemon", available: 0, freshness: 80 },
      { ingredientId: "salt", available: 2, freshness: 80 },
    ];
    const idea = suggestDish(context, small, OFFICIAL_RULES);
    for (const entry of idea?.recipe ?? []) {
      expect(entry.quantity).toBeLessThanOrEqual(small.find((stock) => stock.ingredientId === entry.ingredientId)?.available ?? 0);
    }
    expect(suggestDish(context, [...small].reverse(), OFFICIAL_RULES)?.score).toBe(idea?.score);
    expect(suggestDish(context, pantry, OFFICIAL_RULES)).toEqual(suggestDish(context, pantry, OFFICIAL_RULES));
    expect(suggestDish(context, [], OFFICIAL_RULES)).toBeNull();
  });
});

describe("official rules", () => {
  it("score the same through a copied profile as in Story Mode", () => {
    const copy = compile();
    const { game } = createRun(options(rulesWith()));
    expect(game.coins).toBe(500);
    for (const recipe of [[item("fish"), item("lemon")], [item("honey", 3), item("chili", 1, 40)], [item("spinach", 3)]]) {
      for (const archetype of OFFICIAL_RULES.customers) {
        const target = generateFlavorTarget(archetype, mulberry32(7), 4, OFFICIAL_RULES);
        expect(generateFlavorTarget(copy.customerById[archetype.id], mulberry32(7), 4, copy)).toEqual(target);
        const official = evaluateDish(recipe, contextFor(archetype, target), OFFICIAL_RULES);
        const custom = evaluateDish(recipe, contextFor(copy.customerById[archetype.id], target), copy);
        expect(custom.score).toBe(official.score);
        expect(custom.breakdown).toEqual(official.breakdown);
      }
    }
  });
});
