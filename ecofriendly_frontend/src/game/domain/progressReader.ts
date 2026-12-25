/**
 * Reads the progress of a game that may have been written by anybody: configured
 * games from storage or an imported file, and Story Mode games from an account.
 *
 * A configured game brings its rules along, so every ID can be checked against
 * them. Anything damaged is repaired or dropped piece by piece; only a save
 * without its basic numbers is refused.
 */
import type {
  CustomerVisit,
  CustomProgress,
  DailyReport,
  DailyStats,
  EmployeeState,
  FlavorRange,
  FlavorTarget,
  GameProgress,
  Grade,
  GuestHistory,
  LedgerDay,
  LifetimeStats,
  OpenStory,
  Relationship,
  Riddle,
  RiddleHint,
  RunTotals,
  ServedRecord,
  StoryProgress,
  StoryReward,
  StoryVisit,
} from "./types";
import { addToTotals, emptyTotals, LEDGER_DAYS, MAX_INVENTORY_FACTOR } from "./bookkeeping";
import { starsForReputation } from "./config";
import { readEntry } from "./configuration/configReader";
import { entryWithinRanges } from "./configuration/numberRanges";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import {
  amount,
  flag,
  line,
  listOf,
  lookupOf,
  nullable,
  known,
  oneOf,
  optional,
  safeId,
  shape,
  stamp,
  whole,
  type Reader,
} from "./configuration/readers";
import { isPlainRecord, isSafeId, own, type PlainRecord } from "./configuration/safeData";
import { runtimeEvent } from "./events";
import { FLAVOR_ORDER } from "./flavors";
import { createCustomGame, createEmptySlot, createNewGame } from "./simulation";
import { sceneById } from "./stories";
import { stationCount } from "./upgrades";

const COINS = 1e9;
const MINUTES = 3000;
const GRADES: readonly Grade[] = ["perfect", "great", "good", "meh", "poor", "terrible"];
/** Safety bound for lists of things a game owns. The rules in the save decide what exists. */
const MANY = 1000;
const coins = amount(-COINS, COINS, 0);
const count = whole(0, COINS, 0);

/** Read a record of numbers with the same keys as `base`. */
function numbersLike<T extends object>(base: T): Reader<T> {
  return (value) => {
    const source = isPlainRecord(value) ? value : {};
    const result = { ...base } as Record<string, unknown>;
    for (const key of Object.keys(base)) result[key] = coins(own(source, key));
    return result as T;
  };
}

const range: Reader<FlavorRange> = shape<FlavorRange>({
  min: amount(0, 5, 0),
  max: amount(0, 5, 0),
  weight: amount(0, 10, 0),
});

const target: Reader<FlavorTarget> = (value) => {
  if (!isPlainRecord(value)) return undefined;
  const result = {} as FlavorTarget;
  for (const key of FLAVOR_ORDER) result[key] = range(own(value, key)) ?? { min: 0, max: 0, weight: 0 };
  return result;
};

const flavors: Reader<ServedRecord["flavors"]> = (value) => {
  const source = isPlainRecord(value) ? value : {};
  const result = {} as ServedRecord["flavors"];
  for (const key of FLAVOR_ORDER) result[key] = amount(0, 10, 0)(own(source, key)) as number;
  return result;
};

const riddle: Reader<Riddle> = shape<Riddle>({
  text: line(600, ""),
  hints: listOf(
    shape<RiddleHint>({
      flavor: oneOf(FLAVOR_ORDER),
      strength: oneOf(["light", "medium", "strong", "avoid"] as const),
      text: line(300, ""),
    }),
    6,
  ),
});

const ledgerDay: Reader<LedgerDay> = shape<LedgerDay>({
  day: whole(1, 1e6),
  sales: coins,
  tips: coins,
  otherIncome: coins,
  ingredients: coins,
  salaries: coins,
  rent: coins,
  utilities: coins,
  maintenance: coins,
  operating: coins,
  taxes: coins,
  investments: coins,
  wasteCost: coins,
  inventoryValue: coins,
  byGuest: lookupOf(coins as Reader<number>, 200),
  byDish: lookupOf(coins as Reader<number>, 400, isDishKey),
});

/** Dish keys join ingredient IDs with "+", so they are not plain IDs. */
function isDishKey(key: string): boolean {
  return key.length <= 170 && key.split("+").every((part) => part === "*" || isSafeId(part));
}
const dishKey: Reader<string> = (value) => (typeof value === "string" && isDishKey(value) ? value : undefined);

const STAGES = ["offer", "won", "close", "lost", "left"] as const;
const sceneId: Reader<string> = (value) => (typeof value === "string" && sceneById(value) ? value : undefined);
const points = whole(1, 100);

const storyVisit = shape<StoryVisit>({ scene: sceneId, need: points, raised: optional(flag()) });

/** Star guests of any game. Scenes that this version does not know are forgotten. */
export function readStories(raw: unknown, rules: Ruleset): StoryProgress | undefined {
  const ingredientId = known(rules.ingredientById);
  return shape<StoryProgress>({
    seen: listOf(sceneId, 500),
    met: lookupOf(
      shape<StoryProgress["met"][string]>({ visits: count, won: count, best: amount(0, 100, 0) }),
      200,
      (id) => own(rules.customerById, id) !== undefined,
    ),
    day: whole(0, 1e6, 0),
    used: whole(0, 100, 0),
    open: nullable(
      shape<OpenStory>({
        scene: sceneId,
        stage: oneOf(STAGES),
        need: points,
        stake: optional(points),
        tip: optional((value) => (Array.isArray(value) ? listOf(ingredientId, 5)(value) : undefined)),
        raised: optional(flag()),
        score: optional(amount(0, 100)),
        feedback: optional(line(600)),
        reward: optional(
          shape<StoryReward>({
            coins,
            reputation: coins,
            gift: optional(shape<NonNullable<StoryReward["gift"]>>({ ingredientId, quantity: whole(1, 1e6) })),
          }),
        ),
      }),
    ),
  })(raw);
}

const freshness = amount(0, 100, 100);

const served = shape<ServedRecord>({
  id: safeId,
  day: whole(1, 1e6),
  customerId: safeId,
  customerName: line(60, ""),
  archetypeId: safeId,
  riddle: line(600, ""),
  target,
  ingredients: listOf(
    shape<ServedRecord["ingredients"][number]>({
      ingredientId: safeId,
      name: line(60, ""),
      quantity: whole(1, 12),
      freshness,
    }),
    12,
  ),
  flavors,
  score: amount(0, 100),
  grade: oneOf(GRADES),
  coins,
  feedback: line(600, ""),
  timeTakenMinutes: count,
  patienceRemaining: count,
  patienceMax: count,
  perfect: flag(false),
  quality: amount(0, 3, 0),
  synergies: listOf(line(60), 20),
  conflicts: listOf(line(60), 20),
  sustainable: flag(false),
  servedAtMinute: amount(0, MINUTES, 0),
});

const relationship = shape<Relationship>({
  visits: count,
  totalScore: count,
  lastScore: amount(0, 100, 0),
  lastFeedback: line(600, ""),
  lastDish: line(120, ""),
  lastDay: count,
  loyalty: amount(0, 100, 0),
});

const report = shape<DailyReport>({
  id: line(80, "report"),
  day: whole(1, 1e6),
  revenue: coins,
  expenses: coins,
  ingredientExpenses: coins,
  salaries: coins,
  tips: coins,
  profit: coins,
  served: count,
  failed: count,
  perfect: count,
  avgSatisfaction: amount(0, 100, 0),
  reputationBefore: count,
  reputationAfter: count,
  reputationChange: coins,
  waste: count,
  ecoScore: amount(0, 100, 0),
  eventTitle: line(80, ""),
  notes: listOf(line(400), 12),
  star: whole(1, 5, 1),
  completedAt: stamp,
  finance: optional(ledgerDay),
});

const event: Reader<NonNullable<GameProgress["event"]>> = (value) => {
  const entry = readEntry("events", value);
  return entry ? runtimeEvent(entryWithinRanges("events", entry)) : undefined;
};

const history = shape<GuestHistory>({
  spending: coins,
  dishes: lookupOf(count as Reader<number>, 200, isDishKey),
  bestDish: dishKey,
  bestScore: amount(0, 100, 0),
  worstDish: dishKey,
  worstScore: amount(0, 100, 0),
  requestsMet: count,
  history: listOf(
    shape<GuestHistory["history"][number]>({ day: whole(1, 1e6), dish: dishKey, score: amount(0, 100, 0) }),
    20,
    "last",
  ),
});

const totals = shape<RunTotals>({ days: count, eco: count, green: count, income: coins, profit: coins });

const seedOf = (raw: PlainRecord): number => whole(0, 2 ** 32, 1)(raw.seed) as number;
const namesOf = (raw: PlainRecord) => ({
  chefName: line(24, "")(raw.chefName) as string,
  restaurantName: line(40, "")(raw.restaurantName) as string,
});

/**
 * Everything both kinds of games have. `base` fills the gaps, and `readExt` adds
 * what only configured games have, which decides how many stations there are.
 */
function readGame(
  raw: PlainRecord,
  rules: Ruleset,
  base: GameProgress,
  readExt?: (day: number, reports: readonly DailyReport[]) => CustomProgress,
): GameProgress | null {
  const day = whole(1, 1e6)(raw.day);
  const timeMinute = amount(0, MINUTES)(raw.timeMinute);
  if (day === undefined || timeMinute === undefined || !isPlainRecord(raw.inventory)) return null;

  const guestId = known(rules.customerById);
  const ingredientId = known(rules.ingredientById);

  const visit = shape<CustomerVisit>({
    id: safeId,
    archetypeId: guestId,
    seatIndex: whole(0, 60),
    state: oneOf(["arriving", "waiting", "eating", "leaving"] as const),
    patience: amount(0, 1e5),
    maxPatience: amount(1, 1e5),
    seatedAtMinute: amount(0, MINUTES, 0),
    target,
    riddle,
    returning: flag(false),
    relationshipNote: optional(line(400)),
    reaction: optional(line(400)),
    reactionGrade: optional(oneOf(GRADES)),
    mood: oneOf(["neutral", "happy", "sad", "angry"] as const, "neutral"),
    servedRecordId: optional(safeId),
    leavingAtMinute: optional(amount(0, MINUTES * 2)),
    request: optional(ingredientId),
    story: optional(storyVisit),
  });
  const seats = new Set<number>();
  const customers = (listOf(visit, 60)(raw.customers) ?? []).filter((customer) => {
    if (seats.has(customer.seatIndex)) return false;
    seats.add(customer.seatIndex);
    return true;
  });
  const present = new Set(customers.map((customer) => customer.id));

  const reports = listOf(report, 40, "last")(raw.reports) ?? [];
  const reputation = count(raw.reputation) as number;
  const stories = readStories(raw.stories, rules);
  const game: GameProgress = {
    ...base,
    id: safeId(raw.id) ?? base.id,
    createdAt: stamp(raw.createdAt) as string,
    updatedAt: stamp(raw.updatedAt) as string,
    day,
    timeMinute,
    coins: coins(raw.coins) as number,
    reputation,
    level: whole(1, 8, 1)(raw.level) as number,
    stars: starsForReputation(reputation, rules),
    inventory:
      lookupOf(
        shape<GameProgress["inventory"][string]>({
          quantity: whole(0, 1e6, 0),
          freshness,
          paid: optional(amount(0, COINS)),
        }),
        MANY,
        (id) => own(rules.ingredientById, id) !== undefined,
      )(raw.inventory) ?? {},
    discovered: listOf(ingredientId, MANY)(raw.discovered) ?? [],
    customers,
    servedLog: listOf(served, 250, "last")(raw.servedLog) ?? [],
    relationships: lookupOf(relationship, 200)(raw.relationships) ?? {},
    upgrades: lookupOf(whole(0, 10) as Reader<number>, MANY, (id) => own(rules.upgradeById, id) !== undefined)(raw.upgrades) ?? {},
    employees:
      lookupOf(
        shape<EmployeeState>({ level: whole(1, 10), days: optional(whole(0, COINS)) }),
        MANY,
        (id) => own(rules.employeeById, id) !== undefined,
      )(raw.employees) ?? {},
    achievements: listOf(safeId, 200)(raw.achievements) ?? [],
    stats: numbersLike<LifetimeStats>(base.stats)(raw.stats) as LifetimeStats,
    daily: numbersLike<DailyStats>(base.daily)(raw.daily) as DailyStats,
    reports,
    nextArrivalMinute: amount(0, MINUTES * 2, base.nextArrivalMinute)(raw.nextArrivalMinute) as number,
    visitCounter: count(raw.visitCounter) as number,
    selectedCustomerId: nullable(safeId)(raw.selectedCustomerId) ?? null,
    selectedSlotId: nullable(safeId)(raw.selectedSlotId) ?? null,
    event: nullable(event)(raw.event) ?? null,
    seasonal: listOf(ingredientId, 20)(raw.seasonal) ?? [],
    pendingReport: nullable(report)(raw.pendingReport) ?? null,
    dailySpecialsServed: listOf(safeId, 120)(raw.dailySpecialsServed) ?? [],
    ...(stories ? { stories } : {}),
    ...(readExt ? { ext: readExt(day, reports) } : {}),
  };

  const slot = shape<GameProgress["slots"][number]>({
    id: safeId,
    index: whole(0, 20),
    visitId: nullable(safeId),
    ingredients: listOf(
      shape<GameProgress["slots"][number]["ingredients"][number]>({
        ingredientId,
        quantity: whole(1, 12),
        freshness,
      }),
      12,
    ),
    phase: oneOf(["assembling", "cooking", "ready"] as const),
    cookElapsed: amount(0, 1e5, 0),
    cookDuration: amount(0, 1e5, 0),
    readyAtMinute: nullable(amount(0, MINUTES)),
    quality: nullable(amount(0, 3)),
    lastAction: nullable(oneOf(["started", "ready"] as const)),
  });
  // Stations are numbered by position. One that lost its guest is emptied.
  const saved = listOf(slot, 20)(raw.slots) ?? [];
  const stations = Math.max(stationCount(game, rules), Math.min(20, saved.length));
  game.slots = Array.from({ length: stations }, (_, index) => {
    const found = saved.find((entry) => entry.index === index);
    return found && (found.visitId === null || present.has(found.visitId))
      ? { ...found, id: `station_${index + 1}` }
      : createEmptySlot(index);
  });
  if (game.selectedCustomerId && !present.has(game.selectedCustomerId)) game.selectedCustomerId = null;
  if (game.selectedSlotId && !game.slots.some((entry) => entry.id === game.selectedSlotId)) game.selectedSlotId = null;
  return game;
}

export function readProgress(raw: unknown, rules: Ruleset): GameProgress | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.ext)) return null;
  const savedExt = raw.ext;
  const seed = seedOf(raw);
  const base = createCustomGame({ ...namesOf(raw), seed, eventSeed: whole(0, 2 ** 32, seed)(savedExt.eventSeed) }, rules);
  const baseExt = base.ext as CustomProgress;
  return readGame(raw, rules, base, (day, reports) => ({
    carry: amount(0, 1, 0)(savedExt.carry) as number,
    issued: count(savedExt.issued) as number,
    guestsToday: count(savedExt.guestsToday) as number,
    queue: listOf(amount(0, MINUTES) as Reader<number>, 60)(savedExt.queue) ?? [],
    turnedAway: count(savedExt.turnedAway) as number,
    weatherId: nullable(known(rules.weatherById))(savedExt.weatherId) ?? null,
    seasonId: nullable(known(rules.seasonById))(savedExt.seasonId) ?? null,
    seasonDay: count(savedExt.seasonDay) as number,
    eventSeed: baseExt.eventSeed,
    extraEvents: listOf(event, 10)(savedExt.extraEvents) ?? [],
    eventDays: lookupOf(whole(0, 365) as Reader<number>, 40)(savedExt.eventDays) ?? {},
    pace: whole(-3, 3, 0)(savedExt.pace) as number,
    impactToday: amount(0, COINS, 0)(savedExt.impactToday) as number,
    localToday: count(savedExt.localToday) as number,
    itemsToday: count(savedExt.itemsToday) as number,
    today: ledgerDay(savedExt.today) ?? { ...baseExt.today, day },
    ledger: listOf(ledgerDay, LEDGER_DAYS, "last")(savedExt.ledger) ?? [],
    // A save without totals gets them from the days it still lists.
    totals: totals(savedExt.totals) ?? reports.reduce(addToTotals, emptyTotals()),
    inventoryFactor: amount(0, MAX_INVENTORY_FACTOR, 1)(savedExt.inventoryFactor) as number,
    guests: lookupOf(history, 200)(savedExt.guests) ?? {},
    synergiesFound: listOf(safeId, MANY)(savedExt.synergiesFound) ?? [],
    unlockedByRule: listOf(safeId, MANY)(savedExt.unlockedByRule) ?? [],
    skillPoints: whole(0, 1000, 0)(savedExt.skillPoints) as number,
    skills: listOf(known(rules.nodeById), MANY)(savedExt.skills) ?? [],
    lossStreak: count(savedExt.lossStreak) as number,
    insolvent: flag(false)(savedExt.insolvent) as boolean,
    peakReputation: count(savedExt.peakReputation) as number,
    daysClosedEarly: count(savedExt.daysClosedEarly) as number,
    ingredientsUsed: lookupOf(count as Reader<number>, MANY)(savedExt.ingredientsUsed) ?? {},
    goals:
      listOf(
        shape<CustomProgress["goals"][number]>({
          id: safeId,
          done: flag(false),
          failed: flag(false),
          day: nullable(whole(1, 1e6)),
        }),
        40,
      )(savedExt.goals) ?? [],
    outcome: oneOf(["playing", "won", "lost", "endless"] as const, "playing")(savedExt.outcome) as CustomProgress["outcome"],
    outcomeReason: line(40, "")(savedExt.outcomeReason) as string,
  }));
}

/**
 * A Story Mode game that comes from an account. It has no password, so anybody
 * may have written what is in there.
 */
export function readStoryProgress(raw: GameProgress): GameProgress | null {
  const record = raw as unknown as PlainRecord;
  const base = createNewGame({ ...namesOf(record), difficulty: raw.difficulty, seed: seedOf(record) }, OFFICIAL_RULES);
  return readGame(record, OFFICIAL_RULES, base);
}
