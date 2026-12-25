import type { DailyEventDefinition, EventDefinition } from "./types";
import { EVENT_DATA } from "./content/eventData";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { conditionsHold, type RuleContext } from "./configuration/ruleEngine";
import { chance, makeSeed, mulberry32, pick, weightedPick, type Rng } from "./rng";
import { localizeRecord, t } from "../i18n";

export const EVENTS: DailyEventDefinition[] = EVENT_DATA.map((event) =>
  localizeRecord(event, ["title", "description", "hint"]),
);

export const EVENT_BY_ID: Record<string, DailyEventDefinition> = Object.fromEntries(
  EVENTS.map((event) => [event.id, event]),
);

/** Fields that decide when an event is rolled. A running event does not carry them. */
const ROLL_FIELDS = new Set(["enabled", "weight", "minLevel", "days", "durationDays", "conditions"]);

/** The event as it is stored in a running game: a plain clone without roll settings. */
export function runtimeEvent(definition: EventDefinition): DailyEventDefinition {
  return structuredClone(
    Object.fromEntries(Object.entries(definition).filter(([field]) => !ROLL_FIELDS.has(field))),
  ) as unknown as DailyEventDefinition;
}

export interface EventRollContext {
  /** Values for events with required conditions. */
  facts?: RuleContext;
  /** Combined weather and season factor. */
  chance?: number;
  /** Events that last more than a day and are still running. */
  running?: readonly DailyEventDefinition[];
}

/** Events allowed on a day, whether or not they are picked. */
function possibleEvents(level: number, rules: Ruleset, facts: RuleContext = {}): EventDefinition[] {
  return rules.events.filter(
    (event) => level >= (event.minLevel ?? 1) && conditionsHold(event.conditions, facts),
  );
}

function scheduledEvents(
  day: number,
  level: number,
  rules: Ruleset,
  facts?: RuleContext,
): EventDefinition[] {
  if (!rules.params.events.scheduled) return [];
  return possibleEvents(level, rules, facts).filter((event) => event.days?.includes(day));
}

function randomEvent(
  rng: Rng,
  level: number,
  rules: Ruleset,
  context: EventRollContext,
  taken: ReadonlySet<string>,
): EventDefinition | null {
  if (!chance(rng, eventChance(rules, context.chance))) return null;
  const pool = possibleEvents(level, rules, context.facts).filter(
    (event) => (event.weight ?? 1) > 0 && !taken.has(event.id),
  );
  if (pool.length === 0) return null;
  const weights = pool.map((event) => event.weight ?? 1);
  if (weights.every((weight) => weight === weights[0])) return pick(rng, pool);
  return weightedPick(
    rng,
    pool.map((event, index) => ({ item: event, weight: weights[index] })),
  );
}

/** Pick one event for the day, or none. Scheduled days never consume randomness. */
export function rollDailyEvent(
  rng: Rng,
  day: number,
  level: number,
  rules: Ruleset,
): DailyEventDefinition | null {
  rules ??= OFFICIAL_RULES;
  if (!rules.params.events.enabled) return null;
  const event =
    scheduledEvents(day, level, rules)[0] ?? randomEvent(rng, level, rules, {}, new Set());
  return event ? runtimeEvent(event) : null;
}

/**
 * Every event of a day, headline first: scheduled ones, then those still
 * running, then random ones until the daily limit or an unlucky roll.
 */
export function eventsForDay(
  seed: number,
  day: number,
  level: number,
  rules: Ruleset,
  context: EventRollContext = {},
): DailyEventDefinition[] {
  const { events, limits } = rules.params;
  if (!events.enabled || limits.dailyEvents === 0) return [];
  const today = scheduledEvents(day, level, rules, context.facts).map(runtimeEvent);
  const taken = new Set(today.map((event) => event.id));
  for (const event of context.running ?? []) {
    if (taken.has(event.id)) continue;
    today.push(event);
    taken.add(event.id);
  }
  const rng = mulberry32(makeSeed(seed, day, "event"));
  while (today.length < limits.dailyEvents) {
    const event = randomEvent(rng, level, rules, context, taken);
    if (!event) break;
    today.push(runtimeEvent(event));
    taken.add(event.id);
  }
  return today.slice(0, limits.dailyEvents);
}

/** Chance that an unscheduled day has an event, after difficulty and weather. */
export function eventChance(rules: Ruleset, factor = 1): number {
  const { events, difficulty } = rules.params;
  return Math.min(1, events.chance * difficulty.eventFrequency * factor);
}

export function pickSeasonalIngredients(
  rng: Rng,
  unlocked: string[],
  count = 3,
): string[] {
  const pool = [...unlocked];
  const chosen: string[] = [];
  while (pool.length > 0 && chosen.length < count) {
    const index = Math.floor(rng() * pool.length);
    chosen.push(pool.splice(index, 1)[0]);
  }
  return chosen;
}

export function eventIconLabel(icon: DailyEventDefinition["icon"]): string {
  switch (icon) {
    case "rain":
      return t("Rain");
    case "sun":
      return t("Sun");
    case "star":
      return t("Stars");
    case "leaf":
      return t("Harvest");
    case "bell":
      return t("Opening");
    case "fire":
      return t("Fire");
    case "moon":
      return t("Night");
    case "heart":
      return t("Celebration");
    case "coin":
      return t("Market");
    default:
      return t("Event");
  }
}
