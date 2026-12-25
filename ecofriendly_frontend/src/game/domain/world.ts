/**
 * Everything outside the kitchen that shapes a day: events, weather, seasons,
 * and the adaptive pace.
 *
 * The engine and the interface both read `modifierSources`, so whatever is
 * applied to the game is also what the player is shown.
 */
import type {
  DailyEventDefinition,
  DishWorld,
  GameProgress,
  SeasonDefinition,
  WeatherDefinition,
} from "./types";
import type { Ruleset } from "./configuration/configTypes";
import type { RuleContext } from "./configuration/ruleEngine";
import { worldFacts } from "./flavorEngine";
import { FLAVOR_ORDER } from "./flavors";
import { makeSeed, mulberry32, weightedPick } from "./rng";
import { dishQualityBonus } from "./upgrades";

export interface ServiceModifiers {
  arrivals: number;
  patience: number;
  /** Speed at which waiting guests lose patience. */
  drain: number;
  rewards: number;
  tips: number;
  prices: number;
  decay: number;
}

export type ModifierKey = keyof ServiceModifiers;

export const MODIFIER_LABELS: Record<ModifierKey, string> = {
  arrivals: "Guest arrivals",
  patience: "Guest patience",
  drain: "Patience loss",
  rewards: "Pay",
  tips: "Tips",
  prices: "Market prices",
  decay: "Freshness loss",
};

interface SourceBase {
  id: string;
  label: string;
  icon: DailyEventDefinition["icon"];
  accent: string;
  factors: Partial<ServiceModifiers>;
}

/** One cause of today's conditions, with the definition it comes from. */
export type ModifierSource = SourceBase &
  (
    | { kind: "event"; origin: DailyEventDefinition }
    | { kind: "weather"; origin: WeatherDefinition }
    | { kind: "season"; origin: SeasonDefinition }
    | { kind: "pace" }
  );

/** The headline event and any extra ones, whatever the time. */
export function todaysEvents(game: Pick<GameProgress, "event" | "ext">): DailyEventDefinition[] {
  const extra = game.ext?.extraEvents ?? [];
  return game.event ? [game.event, ...extra] : extra;
}

/** Events in effect at the current time. */
export function activeEvents(
  game: Pick<GameProgress, "event" | "ext" | "timeMinute">,
): DailyEventDefinition[] {
  return todaysEvents(game).filter(
    (event) =>
      game.timeMinute >= (event.startMinute ?? 0) && game.timeMinute <= (event.endMinute ?? Infinity),
  );
}

export function currentWeather(
  game: Pick<GameProgress, "ext">,
  rules: Ruleset,
): WeatherDefinition | null {
  const id = game.ext?.weatherId;
  return (rules.params.weather.enabled && id && rules.weatherById[id]) || null;
}

export function currentSeason(
  game: Pick<GameProgress, "ext">,
  rules: Ruleset,
): SeasonDefinition | null {
  const id = game.ext?.seasonId;
  return (rules.params.seasons.enabled && id && rules.seasonById[id]) || null;
}

/**
 * Every influence on the current service, one entry per cause. `wholeDay` adds
 * events that start later or are already over.
 */
export function modifierSources(
  game: Pick<GameProgress, "event" | "ext" | "timeMinute">,
  rules: Ruleset,
  wholeDay = false,
): ModifierSource[] {
  const { arrivals, difficulty } = rules.params;
  const events = wholeDay ? todaysEvents(game) : activeEvents(game);
  const sources: ModifierSource[] = events.map((event) => ({
    kind: "event",
    origin: event,
    id: event.id,
    label: rules.text(event.title),
    icon: event.icon,
    accent: event.accent,
    factors: {
      arrivals:
        arrivals.eventInfluence === 1
          ? event.spawnMultiplier
          : Math.max(0.05, 1 + (event.spawnMultiplier - 1) * arrivals.eventInfluence),
      patience: event.patienceMultiplier,
      drain: event.drainMultiplier ?? 1,
      rewards: event.rewardMultiplier,
      tips: event.tipMultiplier ?? 1,
      prices: event.priceMultiplier ?? 1,
      decay: event.decayMultiplier ?? 1,
    },
  }));
  const weather = currentWeather(game, rules);
  if (weather) {
    sources.push({
      kind: "weather",
      origin: weather,
      id: weather.id,
      label: weather.name,
      icon: weather.icon,
      accent: weather.accent,
      factors: {
        arrivals: weather.arrivals,
        patience: weather.patience,
        rewards: weather.rewards,
        prices: weather.prices,
        decay: weather.decay,
      },
    });
  }
  const season = currentSeason(game, rules);
  if (season) {
    sources.push({
      kind: "season",
      origin: season,
      id: season.id,
      label: season.name,
      icon: season.icon,
      accent: season.accent,
      factors: { arrivals: season.arrivals, patience: season.patience, decay: season.decay },
    });
  }
  const pace = game.ext?.pace ?? 0;
  if (difficulty.dynamic && pace !== 0) {
    sources.push({
      kind: "pace",
      id: "pace",
      label: "Adaptive difficulty",
      icon: "bell",
      accent: "#6cc7c3",
      factors: {
        arrivals: 1 + pace * difficulty.dynamicStep,
        patience: 1 - pace * difficulty.dynamicStep,
      },
    });
  }
  return sources;
}

/** The factors of a source that actually change something. */
export function changedFactors(source: ModifierSource): Array<[ModifierKey, number]> {
  return (Object.entries(source.factors) as Array<[ModifierKey, number]>).filter(
    ([, factor]) => Math.abs(factor - 1) > 0.0005,
  );
}

export function serviceModifiers(
  game: Pick<GameProgress, "event" | "ext" | "timeMinute">,
  rules: Ruleset,
  wholeDay = false,
): ServiceModifiers {
  const total: ServiceModifiers = {
    arrivals: 1,
    patience: 1,
    drain: 1,
    rewards: 1,
    tips: 1,
    prices: 1,
    decay: 1,
  };
  for (const { factors } of modifierSources(game, rules, wholeDay)) {
    for (const key of Object.keys(factors) as ModifierKey[]) total[key] *= factors[key] ?? 1;
  }
  return total;
}

/** The season a day falls in. The calendar repeats once every season has passed. */
export function seasonForDay(
  day: number,
  rules: Ruleset,
): { season: SeasonDefinition; dayOfSeason: number } | null {
  if (!rules.params.seasons.enabled || rules.seasons.length === 0) return null;
  const length = rules.seasons.reduce((sum, season) => sum + season.days, 0);
  let offset = (day - 1) % length;
  for (const season of rules.seasons) {
    if (offset < season.days) return { season, dayOfSeason: offset + 1 };
    offset -= season.days;
  }
  return null;
}

/** Weather for a day. It has its own seed stream, so it never shifts other rolls. */
export function weatherForDay(
  eventSeed: number,
  day: number,
  season: SeasonDefinition | null,
  rules: Ruleset,
): WeatherDefinition | null {
  if (!rules.params.weather.enabled) return null;
  const entries = rules.weather
    .map((item) => ({ item, weight: season?.weather[item.id] ?? item.weight }))
    .filter((entry) => entry.weight > 0);
  if (entries.length === 0) return null;
  return weightedPick(mulberry32(makeSeed(eventSeed, day, "weather")), entries);
}

/** Whether service is paused for the daily break. */
export function onBreak(minute: number, rules: Ruleset): boolean {
  const { breakStart, breakEnd } = rules.params.service;
  return minute >= breakStart && minute < breakEnd;
}

/** World state for the flavor engine. The official game has none. */
export function dishWorld(game: GameProgress, rules: Ruleset): DishWorld | undefined {
  if (!game.ext) return undefined;
  const events = activeEvents(game);
  let flavorScale: DishWorld["flavorScale"];
  for (const { flavorScale: scale } of events) {
    if (!scale) continue;
    flavorScale ??= {};
    for (const flavor of FLAVOR_ORDER) {
      if (scale[flavor] !== undefined) {
        flavorScale[flavor] = (flavorScale[flavor] ?? 1) * scale[flavor];
      }
    }
  }
  return {
    day: game.day,
    minute: Math.floor(game.timeMinute),
    level: game.level,
    reputation: game.reputation,
    stars: game.stars,
    coins: game.coins,
    served: game.daily.served,
    waste: game.daily.waste,
    eventIds: events.map((event) => event.id),
    weatherId: currentWeather(game, rules)?.id ?? "",
    seasonId: currentSeason(game, rules)?.id ?? "",
    ...(flavorScale ? { flavorScale } : {}),
    quality: dishQualityBonus(game, rules),
  };
}

/** The same state as rule facts, for market, guest, and daily rules. */
export function gameFacts(game: GameProgress, rules: Ruleset): RuleContext {
  return worldFacts(dishWorld(game, rules));
}
