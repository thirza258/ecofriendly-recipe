/**
 * The books of a configured game: daily ledger, running costs, and the finance
 * reports built from them. Story Mode keeps its simple daily totals.
 */
import type { DailyReport, GameProgress, Ingredient, IngredientStock, LedgerDay, RunTotals } from "./types";
import { isGreenDay } from "./configuration/achievementMetrics";
import type { Ruleset } from "./configuration/configTypes";
import { applyTally, type EffectTally } from "./configuration/ruleEngine";
import { ledgerTotals } from "./economy";
import { totalDailySalaries } from "./upgrades";

/** Days of full bookkeeping kept in a save. */
export const LEDGER_DAYS = 120;
export const DAYS_PER_MONTH = 30;
/** Most that rules can raise the value of stored ingredients, as a multiple of their price. */
export const MAX_INVENTORY_FACTOR = 100;

export function emptyLedgerDay(day: number): LedgerDay {
  return {
    day,
    sales: 0,
    tips: 0,
    otherIncome: 0,
    ingredients: 0,
    salaries: 0,
    rent: 0,
    utilities: 0,
    maintenance: 0,
    operating: 0,
    taxes: 0,
    investments: 0,
    wasteCost: 0,
    inventoryValue: 0,
    byGuest: {},
    byDish: {},
  };
}

export const emptyTotals = (): RunTotals => ({ days: 0, eco: 0, green: 0, income: 0, profit: 0 });

/** Count a closed day, so that goals look at the whole run however long it gets. */
export function addToTotals(totals: RunTotals, report: DailyReport): RunTotals {
  const { income, profit } = report.finance ? ledgerTotals(report.finance) : { income: 0, profit: 0 };
  return {
    days: totals.days + 1,
    eco: totals.eco + report.ecoScore,
    green: totals.green + (isGreenDay(report) ? 1 : 0),
    income: totals.income + income,
    profit: totals.profit + profit,
  };
}

/** What one stored unit cost. Stock that was free counts at its list price. */
export function unitCost(stock: IngredientStock | undefined, ingredient: Pick<Ingredient, "cost"> | undefined): number {
  return stock?.paid ?? ingredient?.cost ?? 0;
}

/** What the stored ingredients are worth: their cost, after freshness and rules. */
export function inventoryValue(
  game: Pick<GameProgress, "inventory" | "ext">,
  rules: Ruleset,
): number {
  let value = 0;
  for (const [id, stock] of Object.entries(game.inventory)) {
    value += unitCost(stock, rules.ingredientById[id]) * stock.quantity * (stock.freshness / 100);
  }
  return Math.round(value * (game.ext?.inventoryFactor ?? 1));
}

export type RunningCosts = Pick<
  LedgerDay,
  "salaries" | "rent" | "utilities" | "maintenance" | "operating"
>;

/** Costs charged this evening, before tax. `tally` holds the day-end rules. */
export function runningCosts(
  game: GameProgress,
  rules: Ruleset,
  tally?: EffectTally,
): RunningCosts {
  const { upkeep, difficulty } = rules.params;
  const upgradeLevels = Object.values(game.upgrades).reduce((sum, level) => sum + level, 0);
  const adjust = (target: string, base: number) =>
    Math.max(0, Math.round(tally ? applyTally(tally, target, base) : base));
  return {
    salaries: adjust("cost.salaries", totalDailySalaries(game, rules)),
    rent: adjust(
      "cost.rent",
      (upkeep.rent + upkeep.rentPerLevel * (game.level - 1)) * difficulty.dailyExpenses,
    ),
    utilities: adjust(
      "cost.utilities",
      (upkeep.utilities + upkeep.utilitiesPerDish * game.daily.dishesCooked) *
        difficulty.dailyExpenses,
    ),
    maintenance: Math.round(upkeep.maintenance * upgradeLevels * difficulty.dailyExpenses),
    operating: adjust("cost.operating", upkeep.operating * difficulty.dailyExpenses),
  };
}

export type CostKey = keyof RunningCosts | "ingredients" | "taxes";

/** Names of the running costs, in the order reports list them. */
export const COST_LABELS: Record<CostKey, string> = {
  ingredients: "Ingredients",
  salaries: "Staff salaries",
  rent: "Rent",
  utilities: "Utilities",
  maintenance: "Maintenance",
  operating: "Operating costs",
  taxes: "Taxes",
};

export function sumCosts(costs: RunningCosts): number {
  return costs.salaries + costs.rent + costs.utilities + costs.maintenance + costs.operating;
}

/** Tax on a day's profit. Losses are never taxed. */
export function taxFor(entry: LedgerDay, rules: Ruleset): number {
  return Math.max(0, Math.round(ledgerTotals(entry).profit * rules.params.upkeep.tax));
}

export interface FinanceSummary {
  days: number;
  income: number;
  costs: number;
  profit: number;
  /** Profit as a share of income, 0-100. */
  margin: number;
  /** One entry per kind of cost, largest first. */
  breakdown: Array<{ key: CostKey; amount: number }>;
  investments: number;
  wasteCost: number;
  byGuest: Array<{ id: string; amount: number }>;
  byDish: Array<{ name: string; amount: number }>;
}

/** Totals over any set of ledger days, for daily, monthly, and lifetime reports. */
export function summarizeLedger(entries: readonly LedgerDay[]): FinanceSummary {
  const breakdown = {
    ingredients: 0,
    salaries: 0,
    rent: 0,
    utilities: 0,
    maintenance: 0,
    operating: 0,
    taxes: 0,
  };
  const guests = new Map<string, number>();
  const dishes = new Map<string, number>();
  let income = 0;
  let costs = 0;
  let investments = 0;
  let wasteCost = 0;
  for (const entry of entries) {
    const totals = ledgerTotals(entry);
    income += totals.income;
    costs += totals.costs;
    investments += entry.investments;
    wasteCost += entry.wasteCost;
    for (const key of Object.keys(breakdown) as Array<keyof typeof breakdown>) {
      breakdown[key] += entry[key];
    }
    for (const [id, amount] of Object.entries(entry.byGuest)) {
      guests.set(id, (guests.get(id) ?? 0) + amount);
    }
    for (const [name, amount] of Object.entries(entry.byDish)) {
      dishes.set(name, (dishes.get(name) ?? 0) + amount);
    }
  }
  const ranked = (map: Map<string, number>) =>
    [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    days: entries.length,
    income,
    costs,
    profit: income - costs,
    margin: profitMargin({ income, profit: income - costs }),
    breakdown: (Object.entries(breakdown) as Array<[keyof typeof breakdown, number]>)
      .map(([key, amount]) => ({ key, amount }))
      .sort((a, b) => b.amount - a.amount),
    investments,
    wasteCost,
    byGuest: ranked(guests).map(([id, amount]) => ({ id, amount })),
    byDish: ranked(dishes).map(([name, amount]) => ({ name, amount })),
  };
}

/** Profit as a share of income, 0-100. */
export function profitMargin({ income, profit }: Pick<RunTotals, "income" | "profit">): number {
  return income > 0 ? Math.round((profit / income) * 1000) / 10 : 0;
}

/** Add a finished day. Older days keep their totals but drop the itemized lists. */
export function appendLedgerDay(ledger: readonly LedgerDay[], entry: LedgerDay): LedgerDay[] {
  const next = [...ledger, entry].slice(-LEDGER_DAYS);
  const detailedFrom = next.length - DAYS_PER_MONTH;
  return next.map((day, index) =>
    index < detailedFrom && (Object.keys(day.byDish).length > 0 || Object.keys(day.byGuest).length > 0)
      ? { ...day, byDish: {}, byGuest: {} }
      : day,
  );
}

/** Ledger days grouped into 30-day months, oldest first. */
export function monthlyReports(
  entries: readonly LedgerDay[],
): Array<{ month: number; from: number; to: number; summary: FinanceSummary }> {
  const months = new Map<number, LedgerDay[]>();
  for (const entry of entries) {
    const month = Math.floor((entry.day - 1) / DAYS_PER_MONTH) + 1;
    const list = months.get(month);
    if (list) list.push(entry);
    else months.set(month, [entry]);
  }
  return [...months.entries()].map(([month, list]) => ({
    month,
    from: list[0].day,
    to: list[list.length - 1].day,
    summary: summarizeLedger(list),
  }));
}
