/**
 * A headless player. It runs a restaurant through the same service functions
 * as the real game, so the Studio can show what a set of rules leads to and
 * scenarios can be tried before they are shared.
 *
 * It takes time to think and overlooks ingredients, depending on its skill.
 * Its results are an estimate, not a limit on what a player can reach.
 */
import type { EvaluationContext, FlavorKey, GameProgress, Ingredient, RunOutcome } from "./types";
import type { GameRun, Ruleset } from "./configuration/configTypes";
import { compileRuleset } from "./configuration/configResolver";
import { difficultyFor } from "./config";
import { ledgerTotals } from "./economy";
import { objectiveValue } from "./goals";
import { ingredientUnlocked } from "./ingredients";
import { canAfford, marketQuote, marketStatus, roomFor } from "./market";
import { suggestDish, type PantryItem, type SearchLimits } from "./recommend";
import { makeSeed, mulberry32 } from "./rng";
import { createRun, type StartRunOptions } from "./runs";
import * as service from "./service";
import { employeeHireCost, notebookLevel, staffScoreBonus, upgradeCost } from "./upgrades";
import { dishWorld } from "./world";
import { runningCosts, sumCosts } from "./bookkeeping";

/** Restaurant seconds between two looks at the room. */
const LOOK_EVERY = 1;
/** A day that never ends would hang the preview, so it is cut off here. */
const MAX_LOOKS = 40_000;
const STAPLES_PER_FLAVOR = 4;
/** Points the cook gives up to work an ingredient into a dish that a goal asks for. */
const GOAL_PRICE = 12;

export type CookSkill = "beginner" | "average" | "expert";

interface Habits {
  /** Seconds to read an order and fill the pot, at normal speed. */
  thinking: number;
  /** Share of the pantry the cook does not think of. */
  overlooked: number;
  search: SearchLimits;
}

const HABITS: Record<CookSkill, Habits> = {
  beginner: { thinking: 24, overlooked: 0.65, search: { shortlist: 5, beam: 1, depth: 2 } },
  average: { thinking: 14, overlooked: 0.4, search: { shortlist: 6, beam: 1, depth: 2 } },
  expert: { thinking: 6, overlooked: 0, search: { shortlist: 9, beam: 1, depth: 3 } },
};

export interface AutopilotDay {
  day: number;
  served: number;
  lost: number;
  perfect: number;
  satisfaction: number;
  income: number;
  costs: number;
  profit: number;
  coins: number;
  reputation: number;
  level: number;
}

export interface Autopilot {
  /** Play one day. Null once the run is decided or the day cannot end. */
  playDay: () => AutopilotDay | null;
  readonly game: GameProgress;
  readonly run: GameRun;
  readonly outcome: RunOutcome;
}

/** Ingredients that a goal of the scenario still asks for. */
function goalIngredients(game: GameProgress, session: service.ServiceSession): string[] {
  return (session.goals?.objectives ?? [])
    .filter((goal) => goal.type === "ingredient" && goal.subject && objectiveValue(goal, game) < goal.target)
    .map((goal) => goal.subject as string);
}

/** Ingredients worth keeping in stock: a few good sources for every flavor, and what the goals ask for. */
function staples(game: GameProgress, session: service.ServiceSession): Ingredient[] {
  const { rules } = session;
  const sold = rules.ingredients.filter((entry) => marketStatus(game, entry, rules) === "available");
  const goals = goalIngredients(game, session);
  const chosen = new Set<Ingredient>(sold.filter((entry) => goals.includes(entry.id)));
  for (const flavor of rules.flavorOrder) {
    const value = (entry: Ingredient) => {
      const others = rules.flavorOrder.reduce((sum, key) => sum + (key === flavor ? 0 : entry.flavors[key]), 0);
      return (entry.flavors[flavor] - others * 0.4) / Math.sqrt(Math.max(1, entry.cost));
    };
    sold
      .filter((entry) => entry.flavors[flavor] > 0)
      .sort((a, b) => value(b) - value(a) || (a.id < b.id ? -1 : 1))
      .slice(0, STAPLES_PER_FLAVOR)
      .forEach((entry) => chosen.add(entry));
  }
  return [...chosen].sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1));
}

function shop(game: GameProgress, session: service.ServiceSession): GameProgress {
  const { rules } = session;
  let current = game;
  // Keep enough aside for tonight's bills.
  const reserve = sumCosts(runningCosts(game, rules)) + 20;
  for (const target of [4, 10]) {
    for (const ingredient of staples(current, session)) {
      const held = current.inventory[ingredient.id]?.quantity ?? 0;
      const quantity = Math.min(target - held, roomFor(current, ingredient, rules));
      if (quantity <= 0) continue;
      const { total } = marketQuote(current, ingredient, quantity, rules);
      if (current.coins - total < reserve || !canAfford(current, total, rules)) continue;
      current = service.buyIngredient(current, session, ingredient.id, quantity).game;
    }
  }
  return current;
}

/** Invest once there is comfortably more money than the purchase costs. */
function invest(game: GameProgress, session: service.ServiceSession): GameProgress {
  const { rules } = session;
  const offers = [
    ...rules.upgrades
      .filter((entry) => (game.upgrades[entry.id] ?? 0) < entry.maxLevel && entry.prerequisiteLevel <= game.level)
      .map((entry) => ({
        cost: upgradeCost(entry, game.upgrades[entry.id] ?? 0, rules),
        buy: (current: GameProgress) => service.purchaseUpgrade(current, session, entry.id).game,
      })),
    ...rules.employees
      .filter((entry) => !game.employees[entry.id] && entry.prerequisiteLevel <= game.level)
      .map((entry) => ({
        cost: employeeHireCost(entry, rules) + entry.baseSalary * 10,
        buy: (current: GameProgress) => service.hireEmployee(current, session, entry.id).game,
      })),
  ].sort((a, b) => a.cost - b.cost);
  const offer = offers[0];
  return offer && game.coins > offer.cost * 2 + 120 ? offer.buy(game) : game;
}

function pantryOf(game: GameProgress, rules: Ruleset): PantryItem[] {
  const promised = new Map<string, number>();
  for (const slot of game.slots) {
    if (slot.phase !== "assembling") continue;
    for (const item of slot.ingredients) promised.set(item.ingredientId, (promised.get(item.ingredientId) ?? 0) + item.quantity);
  }
  return rules.ingredients
    .filter((entry) => ingredientUnlocked(entry, game, rules))
    .map((entry) => ({
      ingredientId: entry.id,
      available: (game.inventory[entry.id]?.quantity ?? 0) - (promised.get(entry.id) ?? 0),
      freshness: game.inventory[entry.id]?.freshness ?? 0,
    }));
}

function serveReady(game: GameProgress, session: service.ServiceSession): GameProgress {
  let current = game;
  for (const slot of game.slots) {
    if (slot.phase === "ready") current = service.serveDish(current, session, slot.id).game;
  }
  return current;
}

/** Start one dish for the first guest without a station. Returns the same game when idle. */
function cookNext(game: GameProgress, session: service.ServiceSession, habits: Habits): GameProgress {
  const { rules } = session;
  let current = game;
  for (const guest of current.customers) {
    if (guest.state !== "waiting" || current.pendingReport) continue;
    if (current.slots.some((slot) => slot.visitId === guest.id)) continue;
    if (!current.slots.some((slot) => slot.visitId === null)) break;
    const archetype = rules.customerById[guest.archetypeId];
    if (!archetype) continue;
    const world = dishWorld(current, rules);
    const context: EvaluationContext = {
      archetype,
      target: guest.target,
      patienceRemaining: guest.patience,
      patienceMax: guest.maxPatience,
      loyalty: current.relationships[archetype.id]?.loyalty ?? 0,
      event: current.event,
      notebookLevel: notebookLevel(current),
      difficultyTolerance: difficultyFor(current, rules).tolerance,
      staffBonus: staffScoreBonus(current, rules, new Set<string>()),
      ...(world ? { world } : {}),
      ...(guest.request ? { request: guest.request } : {}),
    };
    const rng = mulberry32(makeSeed("autopilot", current.seed, guest.id));
    const noticed = pantryOf(current, rules).filter(() => rng() >= habits.overlooked);
    let idea = suggestDish(context, noticed, rules, habits.search);
    for (const wanted of goalIngredients(current, session)) {
      const goalDish = suggestDish(context, pantryOf(current, rules), rules, habits.search, wanted);
      if (goalDish && goalDish.score >= (idea?.score ?? 0) - GOAL_PRICE) idea = goalDish;
    }
    if (!idea) continue;
    current = service.takeOrder(current, session, guest.id).game;
    const slotId = current.slots.find((slot) => slot.visitId === guest.id)?.id;
    if (!slotId) continue;
    for (const item of idea.recipe) {
      for (let unit = 0; unit < item.quantity; unit++) {
        current = service.addIngredient(current, session, slotId, item.ingredientId).game;
      }
    }
    return service.startCooking(current, session, slotId).game;
  }
  return current;
}

function summarize(game: GameProgress): AutopilotDay | null {
  const report = game.reports[game.reports.length - 1];
  if (!report) return null;
  const totals = report.finance
    ? ledgerTotals(report.finance)
    : { income: report.revenue, costs: report.expenses, profit: report.profit };
  return {
    day: report.day,
    served: report.served,
    lost: report.failed,
    perfect: report.perfect,
    satisfaction: Math.round(report.avgSatisfaction),
    ...totals,
    coins: game.coins,
    reputation: game.reputation,
    level: game.level,
  };
}

export interface AutopilotOptions extends Omit<StartRunOptions, "slotId" | "name" | "chefName" | "restaurantName"> {
  skill?: CookSkill;
}

/** Play until closing time. The game is returned unchanged when the run is decided. */
export function playAutopilotDay(
  start: GameProgress,
  session: service.ServiceSession,
  skill: CookSkill = "average",
): GameProgress {
  const { rules } = session;
  if (!service.isRunOpen(start)) return start;
  const habits = HABITS[skill];
  // Thinking costs restaurant time only while the clock runs by itself.
  const thinking = habits.thinking * service.flowRate(rules);
  const { closing, lastSeatingMinute } = rules.params.time;
  let game = start.pendingReport ? service.startNextDay(start, session).game : start;
  const { day } = game;
  // A restaurant that never closes writes its report and carries on.
  const over = () => Boolean(game.pendingReport) || game.day !== day || !service.isRunOpen(game);
  game = invest(shop(game, session), session);
  let freeAt = 0;
  for (let look = 0; look < MAX_LOOKS && !over(); look++) {
    game = service.advanceService(game, session, LOOK_EVERY).game;
    if (over()) break;
    game = serveReady(game, session);
    if (look >= freeAt && !over()) {
      const cooked = cookNext(game, session, habits);
      if (cooked !== game) freeAt = look + thinking;
      game = cooked;
    }
    const quiet = !game.customers.some((guest) => guest.state === "waiting");
    if (closing === "manual" && quiet && !over() && game.timeMinute > lastSeatingMinute) {
      game = service.closeDay(game, session, true).game;
    }
  }
  return game;
}

export function createAutopilot(options: AutopilotOptions): Autopilot {
  const started = createRun({ ...options, slotId: "preview", name: "Preview", chefName: "", restaurantName: "" });
  const { run } = started;
  const session: service.ServiceSession = { rules: compileRuleset(run.snapshot), goals: run };
  let game = started.game;

  return {
    run,
    get game() {
      return game;
    },
    get outcome() {
      return game.ext?.outcome ?? "playing";
    },
    playDay: () => {
      // Only the latest reports are kept, so their number says nothing here.
      const lastDay = (entry: GameProgress) => entry.reports[entry.reports.length - 1]?.day ?? 0;
      const played = lastDay(game);
      const next = playAutopilotDay(game, session, options.skill);
      if (next === game) return null;
      game = next;
      return lastDay(game) > played ? summarize(game) : null;
    },
  };
}

export interface AutopilotSummary {
  days: number;
  servedPerDay: number;
  lostPerDay: number;
  satisfaction: number;
  incomePerDay: number;
  profitPerDay: number;
  coins: number;
  level: number;
}

export function summarizeDays(days: readonly AutopilotDay[]): AutopilotSummary | null {
  if (days.length === 0) return null;
  const mean = (read: (day: AutopilotDay) => number) =>
    days.reduce((sum, day) => sum + read(day), 0) / days.length;
  const served = days.reduce((sum, day) => sum + day.served, 0);
  const last = days[days.length - 1];
  return {
    days: days.length,
    servedPerDay: mean((day) => day.served),
    lostPerDay: mean((day) => day.lost),
    // Weighted by guests, so an empty day does not drag the average down.
    satisfaction: served > 0 ? days.reduce((sum, day) => sum + day.satisfaction * day.served, 0) / served : 0,
    incomePerDay: mean((day) => day.income),
    profitPerDay: mean((day) => day.profit),
    coins: last.coins,
    level: last.level,
  };
}

/** Flavors a dish suggestion raised or lowered, strongest change first. */
export function changedFlavors(change: Partial<Record<FlavorKey, number>>): Array<[FlavorKey, number]> {
  return (Object.entries(change) as Array<[FlavorKey, number]>).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}
