/**
 * Market prices, shelf space, and resale. The store charges exactly what these
 * functions quote, and the interface shows the same numbers.
 */
import type { GameProgress, Ingredient, StorageKind } from "./types";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { applyTally, runRules } from "./configuration/ruleEngine";
import { unitCost } from "./bookkeeping";
import { bulkFactor } from "./economy";
import { ingredientUnlocked } from "./ingredients";
import { greenPriceFactor, purchaseDiscount, stockCap } from "./upgrades";
import { currentSeason, currentWeather, activeEvents, gameFacts } from "./world";

export interface PriceFactor {
  label: string;
  factor: number;
}

export interface MarketQuote {
  /** Units this quote is for. */
  quantity: number;
  /** Price of one unit before bulk discounts. */
  unitPrice: number;
  total: number;
  /** Why the price differs from the list price. */
  factors: PriceFactor[];
}

export type MarketStatus = "available" | "locked" | "unsold" | "offSeason" | "shortage";

/** Whether an event or the weather keeps an ingredient off the market right now. */
function undelivered(
  game: Pick<GameProgress, "event" | "ext" | "timeMinute">,
  { id, category }: Ingredient,
  rules: Ruleset,
): boolean {
  const missing = (list: readonly string[] | undefined) => Boolean(list?.includes(id) || list?.includes(category));
  return (
    missing(currentWeather(game, rules)?.unavailable) ||
    activeEvents(game).some((event) => missing(event.unavailable))
  );
}

/** Whether the market sells an ingredient right now. */
export function marketStatus(
  game: Pick<GameProgress, "level" | "employees" | "event" | "ext" | "timeMinute">,
  ingredient: Ingredient,
  rules: Ruleset,
): MarketStatus {
  rules ??= OFFICIAL_RULES;
  if (!ingredientUnlocked(ingredient, game, rules)) return "locked";
  if (ingredient.enabled === false) return "unsold";
  if (rules.categoryByKey[ingredient.category]?.market === false) return "unsold";
  const season = currentSeason(game, rules);
  if (season && ingredient.seasons?.length && !ingredient.seasons.includes(season.id)) {
    return "offSeason";
  }
  return game.ext && undelivered(game, ingredient, rules) ? "shortage" : "available";
}

/** Price increase caused by inflation so far. Exactly 1 when it is switched off. */
export function inflationFactor(day: number, rules: Ruleset): number {
  const { inflation, inflationDays } = rules.params.market;
  return Math.pow(1 + inflation, Math.min(200, Math.floor((day - 1) / inflationDays)));
}

export function marketQuote(
  game: GameProgress,
  ingredient: Ingredient,
  quantity: number,
  rules: Ruleset,
): MarketQuote {
  rules ??= OFFICIAL_RULES;
  const { market, difficulty } = rules.params;
  const factors: PriceFactor[] = [];
  let unit = ingredient.cost;
  const apply = (label: string, factor: number) => {
    unit *= factor;
    if (Math.abs(factor - 1) > 0.0005) factors.push({ label, factor });
  };

  apply("Ingredient prices", market.price * difficulty.ingredientCost);
  apply("Inflation", inflationFactor(game.day, rules));
  for (const event of activeEvents(game)) apply(rules.text(event.title), event.priceMultiplier ?? 1);
  const weather = currentWeather(game, rules);
  if (weather) apply(weather.name, weather.prices);
  const season = currentSeason(game, rules);
  const inSeason = Boolean(season?.ingredients.includes(ingredient.id));
  if (season && inSeason) apply(season.name, season.discount);
  const special = game.seasonal.includes(ingredient.id);
  if (special) apply("Today's special", market.specialsPrice);
  if (game.ext) {
    apply("Staff and skills", purchaseDiscount(game, rules));
    if (ingredient.sustainable) apply("Sustainable sourcing", greenPriceFactor(game, rules));
  }

  if (rules.rules.some((rule) => rule.trigger === "market")) {
    const tally = runRules(rules.rules, "market", {
      ...gameFacts(game, rules),
      "ingredient.id": ingredient.id,
      "ingredient.category": ingredient.category,
      "ingredient.tag": ingredient.tags ?? [],
      "ingredient.cost": ingredient.cost,
      "ingredient.rarity": ingredient.rarity,
      "ingredient.sustainable": ingredient.sustainable ? 1 : 0,
      "ingredient.local": ingredient.local ? 1 : 0,
      "ingredient.seasonal": inSeason || special ? 1 : 0,
      "market.units": quantity,
    });
    const adjusted = Math.max(0, applyTally(tally, "market.price", unit));
    if (unit > 0) apply("House rules", adjusted / unit);
  }

  const bulk = ingredient.bulkDiscount === false ? 1 : bulkFactor(quantity, rules);
  if (bulk !== 1) factors.push({ label: "Bulk discount", factor: bulk });
  return {
    quantity,
    unitPrice: unit,
    total: Math.max(1, Math.round(unit * quantity * bulk)),
    factors,
  };
}

export function storageOf(ingredient: Ingredient, rules: Ruleset): StorageKind {
  return ingredient.storage ?? rules.categoryByKey[ingredient.category]?.storage ?? "pantry";
}

/** Most units of one ingredient the shelves hold. */
export function shelfLimit(
  game: Pick<GameProgress, "upgrades">,
  ingredient: Ingredient,
  rules: Ruleset,
): number {
  return ingredient.stockCap || stockCap(game, rules);
}

/** Units used and available in one kind of storage. A limit of 0 means unlimited. */
export function storageUse(
  game: Pick<GameProgress, "inventory">,
  storage: StorageKind,
  rules: Ruleset,
): { used: number; limit: number } {
  const { pantryCapacity, coldCapacity } = rules.params.restaurant;
  const limit = storage === "cold" ? coldCapacity : pantryCapacity;
  let used = 0;
  for (const [id, stock] of Object.entries(game.inventory)) {
    const ingredient = rules.ingredientById[id];
    if (ingredient && storageOf(ingredient, rules) === storage) used += stock.quantity;
  }
  return { used, limit };
}

/** Units of an ingredient that still fit, on its shelf and in its storage. */
export function roomFor(
  game: Pick<GameProgress, "inventory" | "upgrades">,
  ingredient: Ingredient,
  rules: Ruleset,
): number {
  rules ??= OFFICIAL_RULES;
  const held = game.inventory[ingredient.id]?.quantity ?? 0;
  const shelf = Math.max(0, shelfLimit(game, ingredient, rules) - held);
  const { restaurant } = rules.params;
  if (shelf === 0 || (restaurant.pantryCapacity === 0 && restaurant.coldCapacity === 0)) {
    return shelf;
  }
  const { used, limit } = storageUse(game, storageOf(ingredient, rules), rules);
  return limit === 0 ? shelf : Math.max(0, Math.min(shelf, limit - used));
}

/** Coins the market pays for surplus stock: never more than it cost, or trading alone would pay. */
export function sellQuote(
  game: GameProgress,
  ingredient: Ingredient,
  quantity: number,
  rules: Ruleset,
): number {
  const { sellRate } = rules.params.market;
  const stock = game.inventory[ingredient.id];
  const paid = unitCost(stock, ingredient);
  const unit = ingredient.sellPrice ? Math.min(ingredient.sellPrice, paid) : paid * sellRate;
  const freshness = (stock?.freshness ?? 0) / 100;
  return Math.floor(unit * quantity * freshness * (game.ext?.inventoryFactor ?? 1));
}

/** Whether a purchase fits the till, including any agreed overdraft. */
export function canAfford(
  game: Pick<GameProgress, "coins">,
  cost: number,
  rules: Ruleset,
): boolean {
  return game.coins + rules.params.economy.overdraft >= cost;
}
