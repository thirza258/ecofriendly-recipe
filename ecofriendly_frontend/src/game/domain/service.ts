/**
 * Everything a player or the clock can do to a running restaurant.
 *
 * Each function takes the current progress and returns the next one together
 * with the messages and sounds it calls for. Nothing here touches storage,
 * settings, or the interface: the store applies the result, and a headless
 * caller such as the Studio preview keeps only the progress.
 *
 * Story Mode and configured games run through the same code. They differ only
 * in the ruleset and in `progress.ext`, the extra state Story never has.
 */
import type {
  AchievementDefinition,
  CookingSlot,
  CustomerArchetype,
  CustomerVisit,
  CustomProgress,
  DailyEventDefinition,
  DailyReport,
  DishEvaluation,
  EmployeeState,
  GameProgress,
  GuestHistory,
  Ingredient,
  IngredientStock,
  LedgerDay,
  ServedRecord,
  SlotIngredient,
  StoryOutcome,
  StoryReward,
  StoryVisit,
  UpgradeDefinition,
} from "./types";
import { unlockedAchievementIds } from "./achievements";
import {
  addToTotals,
  appendLedgerDay,
  inventoryValue,
  MAX_INVENTORY_FACTOR,
  runningCosts,
  sumCosts,
  taxFor,
  unitCost,
} from "./bookkeeping";
import { cookingDurationForSlots, difficultyFor, levelTitle, starsForReputation } from "./config";
import type { Ruleset } from "./configuration/configTypes";
import { applyTally, runRules, type EffectTally } from "./configuration/ruleEngine";
import { combinedTraits, isCritic, isMystery, pickReaction } from "./customers";
import {
  buildDailyReport,
  calculateOrderReward,
  ledgerTotals,
  reputationForGrade,
  reputationPenaltyForLostCustomer,
  starsForDay,
  type RewardResult,
} from "./economy";
import { employeeAbilityText, skillDescription, skillSummary, upgradeEffectText } from "./effectText";
import { computeDish, dishFacts, evaluateDish, guestFacts } from "./flavorEngine";
import { applyGoals, describeObjective, type RunGoals } from "./goals";
import { boughtFreshness, ingredientUnlocked } from "./ingredients";
import { canAfford, marketQuote, marketStatus, roomFor, sellQuote, storageOf } from "./market";
import {
  dishKey,
  generateDishNameFromIngredients,
  generateRiddle,
  relationshipGreeting,
} from "./orders";
import { makeSeed, mulberry32 } from "./rng";
import {
  closeScene,
  concludeStory,
  dueScene,
  judgeDish,
  openOffer,
  sceneById,
  seatStar,
  storyReward,
  withTip,
} from "./stories";
import {
  addDiscovered,
  applyLevelUnlocks,
  beginNextDay,
  createEmptySlot,
  issueId,
  newlyUnlocked,
  nextArrivalGap,
  relationshipAfterVisit,
  spawnCustomer,
  stockNewIngredients,
  syncSlotCount,
} from "./simulation";
import {
  cookingSpeedBonus,
  employeeHireCost,
  employeeTrainingCost,
  greenReputationMultiplier,
  ingredientLevel,
  loyaltyMultiplier,
  notebookLevel,
  patienceDrainMultiplier,
  reputationMultiplier,
  rewardMultiplier,
  staffScoreBonus,
  stationCount,
  tipSkillMultiplier,
  trainingDaysLeft,
  upgradeCost,
  wasteMultiplier,
} from "./upgrades";
import { dishWorld, gameFacts, onBreak, serviceModifiers, todaysEvents } from "./world";
import { getLanguage, t } from "../i18n";

export type NoticeTone = "info" | "success" | "error" | "reward" | "achievement";

export type NoticeIcon =
  | "trash"
  | "clock"
  | "bell"
  | "pot"
  | "star"
  | "station"
  | "flame"
  | "cart"
  | "coin"
  | "close"
  | "people"
  | "sparkle"
  | "heart"
  | "sun"
  | "trophy"
  | DailyEventDefinition["icon"]
  | AchievementDefinition["icon"]
  | UpgradeDefinition["icon"];

/** A message for the player. The store turns it into a toast. */
export interface Notice {
  title: string;
  message?: string;
  tone: NoticeTone;
  icon?: NoticeIcon;
}

export type ServiceSound =
  | "error"
  | "ready"
  | "customer"
  | "pop"
  | "remove"
  | "startCook"
  | "serve"
  | "perfect"
  | "achievement"
  | "coin"
  | "upgrade"
  | "dayEnd"
  | "click";

export interface ServeOutcome {
  record: ServedRecord;
  evaluation: DishEvaluation;
  reward: RewardResult;
  archetypeId: string;
  customerName: string;
}

export interface ServiceSession {
  rules: Ruleset;
  /** Objectives and failure conditions, for scenario runs. */
  goals?: RunGoals;
  /** Star guests may look in. Off for previews and other games nobody watches. */
  stories?: boolean;
}

export interface ServiceResult {
  game: GameProgress;
  notices: Notice[];
  sounds: ServiceSound[];
  /** The change is worth writing to the save immediately. */
  save: boolean;
  /** False when the action was refused. */
  ok: boolean;
  served?: ServeOutcome;
  report?: DailyReport;
  newDay?: boolean;
}

/** Length of one simulation step in configured games. */
export const STEP_SECONDS = 0.25;
/** Hard stop for profiles that stay open until the player closes. */
const OVERTIME_MINUTES = 240;

function done(
  game: GameProgress,
  extra: Partial<Omit<ServiceResult, "game">> = {},
): ServiceResult {
  return { game, notices: [], sounds: [], save: false, ok: true, ...extra };
}

function refused(game: GameProgress, notice?: Notice, sound?: ServiceSound): ServiceResult {
  return done(game, {
    ok: false,
    notices: notice ? [notice] : [],
    sounds: sound ? [sound] : [],
  });
}

function merge(first: ServiceResult, second: ServiceResult): ServiceResult {
  return {
    ...first,
    ...second,
    notices: [...first.notices, ...second.notices],
    sounds: [...first.sounds, ...second.sounds],
    save: first.save || second.save,
    served: second.served ?? first.served,
    report: second.report ?? first.report,
    newDay: second.newDay ?? first.newDay,
  };
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

const WASTE_WEIGHT = { standard: 1, compost: 0.5, landfill: 1.5 } as const;

/** Units and value lost when cooked food is thrown away. */
function wasteOf(
  ingredients: readonly SlotIngredient[],
  game: GameProgress,
  rules: Ruleset,
): { units: number; cost: number } {
  if (ingredients.length === 0) return { units: 0, cost: 0 };
  let weight = 0;
  let cost = 0;
  for (const item of ingredients) {
    const ingredient = rules.ingredientById[item.ingredientId];
    weight += item.quantity * WASTE_WEIGHT[ingredient?.wasteClass ?? "standard"];
    cost += item.quantity * (ingredient?.cost ?? 0);
  }
  const share = wasteMultiplier(game, rules);
  return { units: Math.ceil(weight * share), cost: Math.round(cost * share) };
}

function addToLedger(
  ext: CustomProgress,
  changes: Partial<Pick<LedgerDay, "sales" | "tips" | "otherIncome" | "ingredients" | "investments" | "wasteCost">>,
): CustomProgress {
  const today = { ...ext.today };
  for (const key of Object.keys(changes) as Array<keyof typeof changes>) {
    today[key] += changes[key] ?? 0;
  }
  return { ...ext, today };
}

function recipeFromSlot(slot: CookingSlot) {
  return slot.ingredients.map((item) => ({
    ingredientId: item.ingredientId,
    quantity: item.quantity,
    freshness: item.freshness,
  }));
}

function awardAchievements(
  game: GameProgress,
  rules: Ruleset,
): { game: GameProgress; notices: Notice[] } {
  const ids = unlockedAchievementIds(game, rules).filter((id) => !game.achievements.includes(id));
  if (ids.length === 0) return { game, notices: [] };
  return {
    game: { ...game, achievements: [...game.achievements, ...ids] },
    notices: ids.flatMap((id): Notice[] => {
      const achievement = rules.achievementById[id];
      return achievement
        ? [
            {
              title: t("Achievement: {name}", { name: achievement.name }),
              message: achievement.description,
              tone: "achievement",
              icon: achievement.icon,
            },
          ]
        : [];
    }),
  };
}

/** Apply the unlock and message effects of a set of rules. */
function applyRuleExtras(
  game: GameProgress,
  tally: EffectTally,
  rules: Ruleset,
): { game: GameProgress; notices: Notice[] } {
  const notices: Notice[] = tally.notices.map((message) => ({
    title: rules.text(message),
    tone: "info",
    icon: "bell",
  }));
  const { ext } = game;
  if (!ext || tally.unlocks.length === 0) return { game, notices };
  const ingredients: string[] = [];
  const guests: string[] = [];
  for (const { kind, id } of tally.unlocks) {
    if (ext.unlockedByRule.includes(id) || ingredients.includes(id) || guests.includes(id)) continue;
    const ingredient = kind === "ingredient" ? rules.ingredientById[id] : undefined;
    const customer = kind === "customer" ? rules.customerById[id] : undefined;
    if (ingredient && !ingredientUnlocked(ingredient, game, rules)) ingredients.push(id);
    if (customer && customer.unlockLevel > game.level) guests.push(id);
  }
  if (ingredients.length + guests.length === 0) return { game, notices };
  const names = [
    ...ingredients.map((id) => rules.ingredientById[id].name),
    ...guests.map((id) => rules.customerById[id].name),
  ];
  notices.push({
    title: t("Something new"),
    message: t("Now available: {names}", { names: names.join(", ") }),
    tone: "achievement",
    icon: "sparkle",
  });
  return {
    game: {
      ...game,
      inventory: stockNewIngredients(game, ingredients, rules),
      ext: { ...ext, unlockedByRule: [...ext.unlockedByRule, ...ingredients, ...guests] },
    },
    notices,
  };
}

function levelUpNotice(game: GameProgress, unlockedIds: readonly string[], rules: Ruleset): Notice {
  const names = unlockedIds
    .map((id) => rules.ingredientById[id]?.name)
    .filter(Boolean)
    .join(", ");
  return {
    title: t("Level {level}: {title}", {
      level: game.level,
      title: levelTitle(game.level, rules),
    }),
    message: names
      ? t("New ingredients unlocked: {names}", { names })
      : t("The neighborhood is starting to notice."),
    tone: "achievement",
    icon: "star",
  };
}

/** Re-check a scenario's goals after anything that could have changed them. */
function settleGoals(result: ServiceResult, session: ServiceSession): ServiceResult {
  const { ext } = result.game;
  if (!ext) return result;
  let { game } = result;
  if (game.reputation > ext.peakReputation) {
    game = { ...game, ext: { ...ext, peakReputation: game.reputation } };
  }
  if (!session.goals) return { ...result, game };
  const update = applyGoals(game, session.goals);
  return {
    ...result,
    game: update.game,
    save: result.save || update.decided,
    notices: [
      ...result.notices,
      ...update.completed.map(
        (objective): Notice => ({
          title: t("Goal reached"),
          message: describeObjective(objective, session.rules),
          tone: "achievement",
          icon: "trophy",
        }),
      ),
    ],
  };
}

/** In turn-based games, every kitchen action lets some time pass. */
function passTurn(result: ServiceResult, session: ServiceSession): ServiceResult {
  const { time } = session.rules.params;
  if (time.flow !== "turns" || !result.game.ext || !result.ok) return result;
  return merge(result, advanceMinutes(result.game, session, time.turnMinutes));
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** How fast the clock runs by itself. Zero when it only moves on request. */
export function flowRate(rules: Ruleset): number {
  switch (rules.params.time.flow) {
    case "slow":
      return 0.5;
    case "accelerated":
      return 2;
    case "turns":
    case "manual":
      return 0;
    default:
      return 1;
  }
}

function closingMinute(rules: Ruleset): number {
  const { closing, closeMinute } = rules.params.time;
  return closing === "manual" ? closeMinute + OVERTIME_MINUTES : closeMinute;
}

/** Let some seconds of service pass. */
export function advanceService(
  game: GameProgress,
  session: ServiceSession,
  seconds: number,
): ServiceResult {
  if (game.pendingReport || game.stories?.open || seconds <= 0 || !isRunOpen(game)) return done(game);
  if (!game.ext) {
    const { closing, ...result } = step(game, session, seconds);
    return closing ? merge(result, closeDay(result.game, session)) : result;
  }

  // Configured games always advance in equal steps, so the outcome does not
  // depend on how fast the browser happens to call this function.
  let result = done(game);
  let carry = game.ext.carry + seconds;
  while (carry >= STEP_SECONDS - 1e-6) {
    carry -= STEP_SECONDS;
    const { closing, ...stepped } = step(result.game, session, STEP_SECONDS);
    result = merge(result, stepped);
    if (closing) {
      result = merge(result, closeDay(result.game, session));
      if (session.rules.params.time.closing === "continuous" && isRunOpen(result.game)) {
        result = merge(result, startNextDay(result.game, session));
      }
    }
    if (result.game.pendingReport || result.game.stories?.open || !isRunOpen(result.game)) {
      carry = 0;
      break;
    }
  }
  const ext = result.game.ext as CustomProgress;
  return {
    ...result,
    game: {
      ...result.game,
      ext: { ...ext, carry: Math.max(0, Math.round(carry * 1e6) / 1e6) },
    },
  };
}

/** False once a scenario is won or lost, until the player chooses to go on. */
export function isRunOpen(game: GameProgress): boolean {
  const outcome = game.ext?.outcome;
  return outcome !== "won" && outcome !== "lost";
}

/** Move the clock by a number of restaurant minutes, for turns and waiting. */
export function advanceMinutes(
  game: GameProgress,
  session: ServiceSession,
  minutes: number,
): ServiceResult {
  return advanceService(game, session, minutes / session.rules.params.time.minutesPerSecond);
}

/** Minutes a guest has stood in line. The daily break does not wear out their patience. */
function minutesInLine(since: number, now: number, rules: Ruleset): number {
  const { breakStart, breakEnd } = rules.params.service;
  return now - since - Math.max(0, Math.min(now, breakEnd) - Math.max(since, breakStart));
}

function step(
  progress: GameProgress,
  session: ServiceSession,
  delta: number,
): ServiceResult & { closing: boolean } {
  const { rules } = session;
  const { time, service, limits } = rules.params;
  const nextTime = Math.min(
    closingMinute(rules),
    progress.timeMinute + delta * time.minutesPerSecond,
  );

  let customers = progress.customers.map((customer) => ({ ...customer }));
  const slots = progress.slots.map((slot) => ({
    ...slot,
    ingredients: slot.ingredients.map((item) => ({ ...item })),
  }));
  let daily = { ...progress.daily };
  let stats = { ...progress.stats };
  let reputation = progress.reputation;
  let selectedCustomerId = progress.selectedCustomerId;
  let selectedSlotId = progress.selectedSlotId;
  let nextArrivalMinute = progress.nextArrivalMinute;
  let visitCounter = progress.visitCounter;
  let dailySpecialsServed = progress.dailySpecialsServed;
  let ext = progress.ext;
  const notices: Notice[] = [];
  const sounds: ServiceSound[] = [];
  let waste = 0;
  let walkedOut: StoryVisit | undefined;

  const clearSlotForVisit = (visitId: string) => {
    const index = slots.findIndex((slot) => slot.visitId === visitId);
    if (index < 0) return 0;
    const slot = slots[index];
    const wasted = wasteOf(slot.phase === "assembling" ? [] : slot.ingredients, progress, rules);
    waste += wasted.units;
    if (ext) ext = addToLedger(ext, { wasteCost: wasted.cost });
    slots[index] = createEmptySlot(slot.index);
    if (selectedSlotId === slot.id) selectedSlotId = null;
    return wasted.units;
  };

  const resting = onBreak(progress.timeMinute, rules);
  const drain =
    patienceDrainMultiplier(progress, rules) * serviceModifiers(progress, rules).drain;
  const leavingIds = new Set<string>();

  for (const customer of customers) {
    if (customer.state === "waiting") {
      if (resting) continue;
      const archetype = rules.customerById[customer.archetypeId];
      customer.patience = Math.max(
        0,
        customer.patience - delta * drain * (archetype?.drain ?? 1),
      );
      if (customer.patience / customer.maxPatience <= 0.3 && customer.mood === "neutral") {
        customer.mood = "sad";
      }
      if (customer.patience <= 0) {
        customer.state = "leaving";
        customer.mood = "angry";
        customer.leavingAtMinute = nextTime + service.leavingMinutes;
        customer.reaction =
          "I have waited long enough. I will find somewhere else to eat.";
        customer.reactionGrade = "terrible";
        walkedOut = customer.story ?? walkedOut;
        const wasted = clearSlotForVisit(customer.id);
        if (wasted > 0) {
          notices.push({
            title: t("Order abandoned"),
            message: t("{count} ingredients were wasted.", { count: wasted }),
            tone: "error",
            icon: "trash",
          });
        }
        const deltaRep = reputationPenaltyForLostCustomer(rules);
        const beforeRep = reputation;
        reputation = Math.max(0, reputation + deltaRep);
        daily.reputationChange += reputation - beforeRep;
        daily.failed += 1;
        stats.failed += 1;
        if (selectedCustomerId === customer.id) selectedCustomerId = null;
        notices.push({
          title: t("{name} left", { name: archetype?.name ?? t("A guest") }),
          message: patienceRanOut(-deltaRep),
          tone: "error",
          icon: "clock",
        });
        sounds.push("error");
      }
    } else if (customer.state === "eating") {
      if (
        customer.leavingAtMinute !== undefined &&
        nextTime >= customer.leavingAtMinute
      ) {
        customer.state = "leaving";
        customer.leavingAtMinute = nextTime + service.leavingMinutes;
      }
    } else if (customer.state === "leaving") {
      if (
        customer.leavingAtMinute !== undefined &&
        nextTime >= customer.leavingAtMinute
      ) {
        leavingIds.add(customer.id);
      }
    }
  }
  if (leavingIds.size > 0) {
    customers = customers.filter((customer) => !leavingIds.has(customer.id));
    if (selectedCustomerId && leavingIds.has(selectedCustomerId)) {
      selectedCustomerId = null;
    }
  }

  for (const slot of slots) {
    if (slot.phase !== "cooking") continue;
    slot.cookElapsed = Math.min(slot.cookDuration, slot.cookElapsed + delta);
    if (slot.cookElapsed >= slot.cookDuration) {
      slot.phase = "ready";
      slot.readyAtMinute = nextTime;
      slot.lastAction = "ready";
      const visit = customers.find((customer) => customer.id === slot.visitId);
      const archetype = visit ? rules.customerById[visit.archetypeId] : null;
      notices.push({
        title: t("Dish ready"),
        message: t("{name}'s dish is ready to serve.", {
          name: archetype?.name ?? t("A guest"),
        }),
        tone: "success",
        icon: "bell",
      });
      sounds.push("ready");
    }
  }

  const closing = nextTime >= closingMinute(rules);

  /** Seat the next guest. Returns the room afterwards, or null if nobody came in. */
  const seatGuest = () => {
    const spawned = spawnCustomer(
      {
        ...progress,
        timeMinute: nextTime,
        customers,
        slots,
        daily,
        stats,
        reputation,
        visitCounter,
        dailySpecialsServed,
        selectedCustomerId,
        selectedSlotId,
        nextArrivalMinute,
        ...(ext ? { ext } : {}),
      },
      rules,
    );
    if (!spawned.visit) return null;
    customers = spawned.game.customers;
    daily = spawned.game.daily;
    stats = spawned.game.stats;
    selectedCustomerId = spawned.game.selectedCustomerId;
    // Every guest gets a seed of their own. Without this, one day repeats the same few cravings.
    visitCounter = spawned.game.visitCounter;
    if (ext) {
      dailySpecialsServed = spawned.game.dailySpecialsServed;
      ext = spawned.game.ext;
    }
    const archetype = rules.customerById[spawned.visit.archetypeId];
    if (archetype?.special) {
      notices.push({
        title: t("{name} has arrived", { name: archetype.name }),
        message: archetype.title,
        tone: "info",
        icon: archetype.sprite === "chef" ? "pot" : "star",
      });
    }
    sounds.push("customer");
    return spawned.game;
  };

  if (ext && ext.queue.length > 0 && !closing) {
    const patient = ext.queue.filter((since) => minutesInLine(since, nextTime, rules) < limits.queuePatience);
    const gaveUp = ext.queue.length - patient.length;
    if (gaveUp > 0) {
      ext = { ...ext, queue: patient, turnedAway: ext.turnedAway + gaveUp };
      notices.push({
        title: t("Tired of waiting outside"),
        message: t("{count} guests left the line.", { count: gaveUp }),
        tone: "info",
        icon: "clock",
      });
    }
    if (patient.length > 0 && !resting && seatGuest()) {
      ext = { ...ext, queue: patient.slice(1) };
    }
  }

  const fullForToday =
    ext !== undefined && limits.dailyOrders > 0 && ext.guestsToday >= limits.dailyOrders;
  if (
    !closing &&
    !resting &&
    !fullForToday &&
    nextTime >= nextArrivalMinute &&
    nextTime < time.lastSeatingMinute
  ) {
    const gapRng = mulberry32(
      ext
        ? makeSeed(progress.seed, progress.day, ext.guestsToday, "gap")
        : makeSeed(progress.seed, progress.day, Math.floor(nextTime * 4), "spawn"),
    );
    const linedUp = Boolean(ext && ext.queue.length > 0);
    const room = linedUp ? null : seatGuest();
    if (room) {
      const newest = room.customers[room.customers.length - 1];
      nextArrivalMinute =
        nextTime + nextArrivalGap(room, gapRng, rules, rules.customerById[newest.archetypeId]);
      if (ext) ext = { ...ext, guestsToday: ext.guestsToday + 1 };
    } else if (ext && limits.queue > 0) {
      const joins = ext.queue.length < limits.queue;
      ext = {
        ...ext,
        guestsToday: ext.guestsToday + 1,
        queue: joins ? [...ext.queue, nextTime] : ext.queue,
        turnedAway: ext.turnedAway + (joins ? 0 : 1),
      };
      nextArrivalMinute =
        nextTime + nextArrivalGap({ ...progress, timeMinute: nextTime, ext }, gapRng, rules);
    } else {
      nextArrivalMinute = nextTime + 10;
    }
  }

  if (waste > 0) {
    daily.waste += waste;
    stats.waste += waste;
  }
  if (reputation < 0) reputation = 0;

  let updated: GameProgress = {
    ...progress,
    timeMinute: nextTime,
    reputation,
    stars: starsForReputation(reputation, rules),
    customers,
    slots,
    daily,
    stats,
    visitCounter,
    dailySpecialsServed,
    selectedCustomerId,
    selectedSlotId,
    nextArrivalMinute,
    updatedAt: new Date().toISOString(),
    ...(ext ? { ext } : {}),
  };
  if (walkedOut) updated = endStory(updated, walkedOut, { stage: "left" }, rules);
  const scene = session.stories && !closing && !resting ? dueScene(updated, rules) : null;
  if (scene) {
    updated = openOffer(updated, scene, rules);
    sounds.push("customer");
  }
  const result = done(updated, { notices, sounds, save: Boolean(updated.stories?.open) });
  const lost = daily.failed !== progress.daily.failed;
  return { ...(lost ? settleGoals(result, session) : result), closing };
}

function patienceRanOut(penalty: number): string {
  if (penalty === 4) return t("Their patience ran out. Reputation −4.");
  if (penalty <= 0) return t("Their patience ran out.");
  return t("Their patience ran out. Reputation −{count}.", { count: penalty });
}

// ---------------------------------------------------------------------------
// Orders and cooking
// ---------------------------------------------------------------------------

export function takeOrder(
  game: GameProgress,
  session: ServiceSession,
  customerId: string,
  preferredSlotId?: string,
): ServiceResult {
  const customer = game.customers.find((entry) => entry.id === customerId);
  if (!customer || customer.state !== "waiting") return refused(game);
  const existing = game.slots.find((slot) => slot.visitId === customerId);
  if (existing) {
    return done({ ...game, selectedSlotId: existing.id, selectedCustomerId: customerId });
  }
  const preferred = preferredSlotId
    ? game.slots.find((slot) => slot.id === preferredSlotId && slot.visitId === null)
    : undefined;
  const available = preferred ?? game.slots.find((slot) => slot.visitId === null);
  if (!available) {
    return refused(
      game,
      {
        title: t("All stations are busy"),
        message: t("Finish or discard a dish first."),
        tone: "error",
        icon: "station",
      },
      "error",
    );
  }
  const slots = game.slots.map((slot) =>
    slot.id === available.id
      ? {
          ...slot,
          visitId: customerId,
          ingredients: [],
          phase: "assembling" as const,
          cookElapsed: 0,
          cookDuration: 0,
          readyAtMinute: null,
          quality: null,
          lastAction: null,
        }
      : slot,
  );
  return passTurn(
    done(
      { ...game, slots, selectedCustomerId: customerId, selectedSlotId: available.id },
      { sounds: ["pop"] },
    ),
    session,
  );
}

function mergeSlotIngredient(
  ingredients: SlotIngredient[],
  ingredientId: string,
  freshness: number,
  most: number,
): SlotIngredient[] {
  const existing = ingredients.find((item) => item.ingredientId === ingredientId);
  if (existing) {
    return ingredients.map((item) =>
      item.ingredientId === ingredientId
        ? {
            ...item,
            quantity: Math.min(most, item.quantity + 1),
            freshness: Math.min(item.freshness, freshness),
          }
        : item,
    );
  }
  return [...ingredients, { ingredientId, quantity: 1, freshness }];
}

export function addIngredient(
  game: GameProgress,
  { rules }: ServiceSession,
  slotId: string,
  ingredientId: string,
): ServiceResult {
  const { limits } = rules.params;
  const slot = game.slots.find((entry) => entry.id === slotId);
  if (!slot || !slot.visitId || slot.phase !== "assembling") return refused(game);
  const ingredient = rules.ingredientById[ingredientId];
  if (!ingredient) return refused(game);
  if (!ingredientUnlocked(ingredient, game, rules)) {
    return refused(game, {
      title: t("Locked ingredient"),
      message: t("Raise your restaurant level to unlock this."),
      tone: "error",
    });
  }
  const existing = slot.ingredients.find((item) => item.ingredientId === ingredientId);
  if (!existing && slot.ingredients.length >= limits.ingredientsPerDish) {
    return refused(
      game,
      {
        title: t("Too many flavors"),
        message: t("A dish can hold {count} ingredients.", { count: limits.ingredientsPerDish }),
        tone: "error",
        icon: "flame",
      },
      "error",
    );
  }
  if (existing && existing.quantity >= limits.unitsPerIngredient) {
    return refused(game, {
      title: t("That is plenty"),
      message: t("{ingredient} is already at maximum quantity.", { ingredient: ingredient.name }),
      tone: "info",
    });
  }
  const stock = game.inventory[ingredientId];
  if (!stock || stock.quantity <= 0) {
    return refused(
      game,
      {
        title: t("Out of stock"),
        message: t("Buy more {ingredient} in the market.", { ingredient: ingredient.name }),
        tone: "error",
        icon: "cart",
      },
      "error",
    );
  }
  const slots = game.slots.map((entry) =>
    entry.id === slotId
      ? {
          ...entry,
          ingredients: mergeSlotIngredient(
            entry.ingredients,
            ingredientId,
            stock.freshness,
            limits.unitsPerIngredient,
          ),
        }
      : entry,
  );
  return done(
    { ...game, slots, selectedSlotId: slotId, selectedCustomerId: slot.visitId },
    { sounds: ["pop"] },
  );
}

/** The station new ingredients go to when the player just clicks the pantry. */
export function activeSlotId(game: GameProgress): string | null {
  if (game.selectedSlotId) {
    const selected = game.slots.find((slot) => slot.id === game.selectedSlotId);
    if (selected && selected.phase === "assembling" && selected.visitId) {
      return selected.id;
    }
  }
  return (
    game.slots.find((slot) => slot.phase === "assembling" && slot.visitId)?.id ?? null
  );
}

export function decreaseIngredient(
  game: GameProgress,
  slotId: string,
  ingredientId: string,
): ServiceResult {
  const slots = game.slots.map((slot) => {
    if (slot.id !== slotId) return slot;
    const existing = slot.ingredients.find((item) => item.ingredientId === ingredientId);
    if (!existing) return slot;
    const ingredients =
      existing.quantity <= 1
        ? slot.ingredients.filter((item) => item.ingredientId !== ingredientId)
        : slot.ingredients.map((item) =>
            item.ingredientId === ingredientId
              ? { ...item, quantity: item.quantity - 1 }
              : item,
          );
    return { ...slot, ingredients };
  });
  return done({ ...game, slots }, { sounds: ["remove"] });
}

export function removeIngredient(
  game: GameProgress,
  slotId: string,
  ingredientId: string,
): ServiceResult {
  const slots = game.slots.map((slot) =>
    slot.id === slotId
      ? {
          ...slot,
          ingredients: slot.ingredients.filter((item) => item.ingredientId !== ingredientId),
        }
      : slot,
  );
  return done({ ...game, slots }, { sounds: ["remove"] });
}

export function discardSlot(
  game: GameProgress,
  session: ServiceSession,
  slotId: string,
): ServiceResult {
  const slot = game.slots.find((entry) => entry.id === slotId);
  if (!slot) return refused(game);
  let daily = { ...game.daily };
  let stats = { ...game.stats };
  let { ext } = game;
  const notices: Notice[] = [];
  if (slot.phase !== "assembling") {
    const { units, cost } = wasteOf(slot.ingredients, game, session.rules);
    daily = { ...daily, waste: daily.waste + units };
    stats = { ...stats, waste: stats.waste + units };
    if (ext) ext = addToLedger(ext, { wasteCost: cost });
    if (units > 0) {
      notices.push({
        title: t("Dish discarded"),
        message: t("{count} ingredients went to the compost bin.", { count: units }),
        tone: "error",
        icon: "trash",
      });
    }
  }
  const slots = game.slots.map((entry) =>
    entry.id === slotId ? createEmptySlot(entry.index) : entry,
  );
  return settleGoals(
    done(
      {
        ...game,
        slots,
        daily,
        stats,
        selectedSlotId: null,
        updatedAt: new Date().toISOString(),
        ...(ext ? { ext } : {}),
      },
      { notices, sounds: ["remove"], save: true },
    ),
    session,
  );
}

/** Seconds a dish would take on a station right now. */
export function cookingSeconds(
  game: GameProgress,
  ingredients: readonly SlotIngredient[],
  rules: Ruleset,
  slotId?: string,
): number {
  const units = ingredients.reduce((sum, item) => sum + item.quantity, 0);
  const busy = game.slots.filter((slot) => slot.phase === "cooking" && slot.id !== slotId).length;
  const modifiers = ingredients.map(
    (item) => rules.ingredientById[item.ingredientId]?.cookTime ?? 1,
  );
  const average =
    modifiers.length > 0
      ? modifiers.reduce((sum, value) => sum + value, 0) / modifiers.length
      : 1;
  return cookingDurationForSlots(
    ingredients.length,
    units,
    game.upgrades.better_stove ?? 0,
    cookingSpeedBonus(game, rules),
    rules,
    average * (1 + rules.params.service.workload * busy),
  );
}

export function startCooking(
  game: GameProgress,
  session: ServiceSession,
  slotId: string,
): ServiceResult {
  const { rules } = session;
  const slot = game.slots.find((entry) => entry.id === slotId);
  if (!slot || slot.phase !== "assembling" || !slot.visitId) return refused(game);
  if (slot.ingredients.length === 0) {
    return refused(
      game,
      {
        title: t("Empty pot"),
        message: t("Add at least one ingredient first."),
        tone: "error",
        icon: "pot",
      },
      "error",
    );
  }
  const customer = game.customers.find((entry) => entry.id === slot.visitId);
  if (!customer || customer.state !== "waiting") {
    return refused(game, {
      title: t("Too late"),
      message: t("That guest is no longer waiting."),
      tone: "error",
      icon: "clock",
    });
  }
  const inventory = { ...game.inventory };
  for (const item of slot.ingredients) {
    const stock = inventory[item.ingredientId];
    if (!stock || stock.quantity < item.quantity) {
      return refused(game, {
        title: t("Not enough stock"),
        message: t("There is not enough {ingredient}.", {
          ingredient: rules.ingredientById[item.ingredientId]?.name ?? t("ingredient"),
        }),
        tone: "error",
        icon: "cart",
      });
    }
  }
  for (const item of slot.ingredients) {
    const stock = inventory[item.ingredientId];
    inventory[item.ingredientId] = {
      ...stock,
      quantity: Math.max(0, stock.quantity - item.quantity),
    };
  }
  const duration = cookingSeconds(game, slot.ingredients, rules, slotId);
  const { quality } = computeDish(recipeFromSlot(slot), rules, dishWorld(game, rules));
  const slots = game.slots.map((entry) =>
    entry.id === slotId
      ? {
          ...entry,
          phase: "cooking" as const,
          cookElapsed: 0,
          cookDuration: duration,
          quality,
          lastAction: "started" as const,
          readyAtMinute: null,
        }
      : entry,
  );
  const discovered = addDiscovered(
    game,
    slot.ingredients.map((item) => item.ingredientId),
  );
  const notices: Notice[] =
    discovered.newlyDiscovered.length > 0
      ? [
          {
            title: t("New flavor discovered"),
            message: discovered.newlyDiscovered
              .map((id) => rules.ingredientById[id]?.name)
              .filter(Boolean)
              .join(", "),
            tone: "achievement",
            icon: "sparkle",
          },
        ]
      : [];
  const result = done(
    {
      ...discovered.game,
      inventory,
      slots,
      daily: { ...game.daily, dishesCooked: game.daily.dishesCooked + 1 },
      stats: { ...game.stats, dishesCooked: game.stats.dishesCooked + 1 },
      selectedSlotId: slotId,
      updatedAt: new Date().toISOString(),
      ...(game.ext ? { ext: recordCooking(game.ext, slot.ingredients, rules) } : {}),
    },
    { notices, sounds: ["startCook"], save: true },
  );
  return passTurn(settleGoals(result, session), session);
}

/** Note what went into a pot, for goals and the eco score. */
function recordCooking(
  ext: CustomProgress,
  ingredients: readonly SlotIngredient[],
  rules: Ruleset,
): CustomProgress {
  const next = { ...ext, ingredientsUsed: { ...ext.ingredientsUsed } };
  for (const { ingredientId, quantity } of ingredients) {
    const ingredient = rules.ingredientById[ingredientId];
    next.ingredientsUsed[ingredientId] = (next.ingredientsUsed[ingredientId] ?? 0) + quantity;
    next.impactToday += (ingredient?.impact ?? 0) * quantity;
    next.localToday += ingredient?.local ? quantity : 0;
    next.itemsToday += quantity;
  }
  return next;
}

export function serveDish(
  game: GameProgress,
  session: ServiceSession,
  slotId: string,
): ServiceResult {
  const { rules } = session;
  const { scoring, service, economy } = rules.params;
  const slot = game.slots.find((entry) => entry.id === slotId);
  if (!slot || slot.phase !== "ready" || !slot.visitId) return refused(game);
  const customer = game.customers.find((entry) => entry.id === slot.visitId);
  if (!customer || customer.state !== "waiting") {
    return merge(
      refused(game, {
        title: t("Nobody to serve"),
        message: t("That guest has already left."),
        tone: "error",
      }),
      discardSlot(game, session, slotId),
    );
  }
  const archetype = rules.customerById[customer.archetypeId];
  if (!archetype) return refused(game);

  const recipe = recipeFromSlot(slot);
  const loyalty = game.relationships[archetype.id]?.loyalty ?? 0;
  const difficulty = difficultyFor(game, rules);
  const world = dishWorld(game, rules);
  const evaluation = evaluateDish(
    recipe,
    {
      archetype,
      target: customer.target,
      patienceRemaining: customer.patience,
      patienceMax: customer.maxPatience,
      loyalty,
      event: game.event,
      notebookLevel: notebookLevel(game),
      difficultyTolerance: difficulty.tolerance,
      staffBonus: staffScoreBonus(
        game,
        rules,
        new Set(recipe.map((item) => rules.ingredientById[item.ingredientId]?.category ?? "")),
      ),
      ...(world ? { world } : {}),
      ...(customer.request ? { request: customer.request } : {}),
    },
    rules,
  );
  const modifiers = serviceModifiers(game, rules);
  let reward = calculateOrderReward(
    recipe,
    evaluation,
    {
      archetype,
      event: game.event,
      rewardMultiplier: rewardMultiplier(game, rules),
      difficultyReward: difficulty.reward,
      patienceRemaining: customer.patience,
      patienceMax: customer.maxPatience,
      seasonalIngredientIds: game.seasonal,
      modifiers: {
        rewards: modifiers.rewards,
        tips: modifiers.tips * tipSkillMultiplier(game, rules),
      },
      loyalty,
      ...(customer.request ? { request: customer.request } : {}),
    },
    rules,
  );

  const orderRules = rules.rules.some((rule) => rule.trigger === "order")
    ? runRules(rules.rules, "order", {
        ...gameFacts(game, rules),
        ...guestFacts(archetype, loyalty, rules),
        ...dishFacts(recipe, evaluation.calculation, rules),
        "order.score": evaluation.score,
      })
    : null;
  if (orderRules && !reward.rejected) {
    reward = {
      ...reward,
      coins: Math.max(0, Math.round(applyTally(orderRules, "order.pay", reward.coins))),
      tip: Math.max(0, Math.round(applyTally(orderRules, "order.tip", reward.tip))),
    };
  }
  const paidTip = economy.tipsPaid ? reward.tip : 0;
  const earned = reward.coins + paidTip;

  const ingredients = slot.ingredients.map((item) => ({
    ...item,
    name: rules.ingredientById[item.ingredientId]?.name ?? item.ingredientId,
  }));
  const dishName = generateDishNameFromIngredients(ingredients.map((item) => item.name));
  const timeTakenMinutes = Math.max(0, Math.round(game.timeMinute - customer.seatedAtMinute));
  const served = issueId(game, "served");
  const record: ServedRecord = {
    id: served.id,
    day: game.day,
    customerId: customer.id,
    customerName: archetype.name,
    archetypeId: archetype.id,
    riddle: customer.riddle.text,
    target: customer.target,
    ingredients: ingredients.map((item) => ({
      ingredientId: item.ingredientId,
      name: item.name,
      quantity: item.quantity,
      freshness: item.freshness,
    })),
    flavors: evaluation.calculation.flavors,
    score: evaluation.score,
    grade: evaluation.grade,
    coins: reward.coins,
    feedback: evaluation.feedback,
    timeTakenMinutes,
    patienceRemaining: Math.round(customer.patience),
    patienceMax: Math.round(customer.maxPatience),
    perfect: evaluation.grade === "perfect",
    quality: evaluation.calculation.quality,
    synergies: evaluation.calculation.synergies.map((synergy) => synergy.label),
    conflicts: evaluation.calculation.conflicts.map((conflict) => conflict.label),
    sustainable: evaluation.calculation.sustainableCount >= scoring.ecoCount,
    servedAtMinute: game.timeMinute,
  };

  let repDelta = reputationForGrade(
    evaluation.grade,
    archetype,
    reputationMultiplier(game, rules) *
      (game.ext && record.sustainable ? greenReputationMultiplier(game, rules) : 1),
    rules,
  );
  if (orderRules) repDelta = Math.round(applyTally(orderRules, "order.reputation", repDelta));
  const beforeRep = game.reputation;
  const newRep = Math.max(0, beforeRep + repDelta);
  const actualRepDelta = newRep - beforeRep;

  const patienceRatio =
    customer.maxPatience > 0 ? customer.patience / customer.maxPatience : 0;
  const special = isCritic(archetype);
  const fastServe = patienceRatio >= service.fastServe;

  const daily = {
    ...game.daily,
    revenue: game.daily.revenue + reward.coins,
    tips: game.daily.tips + reward.tip,
    served: game.daily.served + 1,
    perfect: game.daily.perfect + (evaluation.grade === "perfect" ? 1 : 0),
    satisfactionSum: game.daily.satisfactionSum + evaluation.score,
    satisfactionCount: game.daily.satisfactionCount + 1,
    returningServed: game.daily.returningServed + (customer.returning ? 1 : 0),
    criticsServed: game.daily.criticsServed + (special ? 1 : 0),
    fastServes: game.daily.fastServes + (fastServe ? 1 : 0),
    maxSynergies: Math.max(
      game.daily.maxSynergies,
      evaluation.calculation.synergies.length,
    ),
    totalCoinsEarned: game.daily.totalCoinsEarned + earned,
    reputationChange: game.daily.reputationChange + actualRepDelta,
  };
  const stats = {
    ...game.stats,
    served: game.stats.served + 1,
    perfect: game.stats.perfect + (evaluation.grade === "perfect" ? 1 : 0),
    satisfactionSum: game.stats.satisfactionSum + evaluation.score,
    satisfactionCount: game.stats.satisfactionCount + 1,
    returningServed: game.stats.returningServed + (customer.returning ? 1 : 0),
    criticsServed: game.stats.criticsServed + (special ? 1 : 0),
    fastServes: game.stats.fastServes + (fastServe ? 1 : 0),
    maxSynergies: Math.max(
      game.stats.maxSynergies,
      evaluation.calculation.synergies.length,
    ),
    totalCoinsEarned: game.stats.totalCoinsEarned + earned,
    mysteryGreat:
      game.stats.mysteryGreat +
      (isMystery(archetype) && evaluation.score >= scoring.great ? 1 : 0),
  };

  const mood: CustomerVisit["mood"] =
    evaluation.grade === "perfect" || evaluation.grade === "great"
      ? "happy"
      : evaluation.grade === "good"
        ? "neutral"
        : evaluation.grade === "meh"
          ? "sad"
          : "angry";
  const rejected = evaluation.grade === "terrible";
  const customers = game.customers.map((entry) =>
    entry.id === customer.id
      ? {
          ...entry,
          state: rejected ? ("leaving" as const) : ("eating" as const),
          mood,
          reaction: evaluation.customerReaction,
          reactionGrade: evaluation.grade,
          servedRecordId: record.id,
          leavingAtMinute:
            game.timeMinute + (rejected ? service.leavingMinutes : service.eatingMinutes),
        }
      : entry,
  );

  const slots = game.slots.map((entry) =>
    entry.id === slotId ? createEmptySlot(entry.index) : entry,
  );
  const relationships = {
    ...game.relationships,
    [archetype.id]: relationshipAfterVisit(
      game.relationships[archetype.id],
      {
        score: evaluation.score,
        feedback: evaluation.feedback,
        dishName,
        day: game.day,
        archetype,
        bonus: orderRules?.add["order.loyalty"],
        ...(game.ext ? { growth: loyaltyMultiplier(game, rules) } : {}),
      },
      rules,
    ),
  };

  let updated: GameProgress = {
    ...game,
    coins: game.coins + earned,
    reputation: newRep,
    customers,
    slots,
    daily,
    stats,
    relationships,
    servedLog: [...game.servedLog, record].slice(-250),
    selectedSlotId: null,
    selectedCustomerId: null,
    dailySpecialsServed:
      archetype.special && !game.dailySpecialsServed.includes(archetype.id)
        ? [...game.dailySpecialsServed, archetype.id]
        : game.dailySpecialsServed,
    updatedAt: new Date().toISOString(),
    ...(served.ext
      ? { ext: recordServing(served.ext, archetype, customer, record, evaluation, reward.coins, paidTip) }
      : {}),
  };

  if (customer.story) {
    const stage = judgeDish(customer.story, evaluation.score, recipe);
    updated = endStory(updated, customer.story, { stage, score: evaluation.score, feedback: evaluation.feedback }, rules);
  }

  const previousLevel = updated.level;
  const levelResult = applyLevelUnlocks(updated, previousLevel, rules);
  updated = levelResult.game;
  updated.stars = starsForReputation(updated.reputation, rules);

  const extras = orderRules
    ? applyRuleExtras(updated, orderRules, rules)
    : { game: updated, notices: [] };
  const awarded = awardAchievements(extras.game, rules);
  updated = awarded.game;

  const notices: Notice[] = [];
  if (updated.stories?.open) {
    // The scene tells how the dish went down.
  } else if (evaluation.grade === "perfect") {
    notices.push({
      title: t("Perfect dish! +{coins} coins", { coins: earned }),
      message: t("{name} could not be happier.", { name: archetype.name }),
      tone: "reward",
      icon: "star",
    });
  } else if (reward.coins > 0) {
    notices.push({
      title: t("Served {name}", { name: archetype.name }),
      message: t("{score}/100 · +{coins} coins", {
        score: evaluation.score,
        coins: earned,
      }),
      tone: "success",
      icon: "coin",
    });
  } else {
    notices.push({
      title: t("Dish rejected"),
      message: t("{name} could not eat it. No payment.", { name: archetype.name }),
      tone: "error",
      icon: "close",
    });
  }
  if (updated.level > previousLevel) {
    notices.push(levelUpNotice(updated, levelResult.unlockedIngredientIds, rules));
  }
  if (updated.stars > starsForReputation(game.reputation, rules)) {
    notices.push({
      title: t("A new star!"),
      message: t("Your restaurant now has {stars} stars.", {
        stars: updated.stars,
      }),
      tone: "achievement",
      icon: "star",
    });
  }
  notices.push(...extras.notices, ...awarded.notices);

  const sounds: ServiceSound[] = [
    awarded.notices.length > 0
      ? "achievement"
      : evaluation.grade === "perfect"
        ? "perfect"
        : rejected
          ? "error"
          : "serve",
  ];
  if (reward.coins > 0) sounds.push("coin");

  return passTurn(
    settleGoals(
      done(updated, {
        notices,
        sounds,
        save: true,
        served: {
          record,
          evaluation,
          reward,
          archetypeId: archetype.id,
          customerName: archetype.name,
        },
      }),
      session,
    ),
    session,
  );
}

/** Guest history, discoveries, and books for one served dish. */
function recordServing(
  ext: CustomProgress,
  archetype: CustomerArchetype,
  customer: CustomerVisit,
  record: ServedRecord,
  evaluation: DishEvaluation,
  sales: number,
  tip: number,
): CustomProgress {
  const key = dishKey(record.ingredients.map((item) => item.ingredientId));
  const known = ext.guests[archetype.id];
  const granted =
    customer.request !== undefined &&
    record.ingredients.some((item) => item.ingredientId === customer.request);
  const history: GuestHistory = {
    spending: (known?.spending ?? 0) + sales + tip,
    dishes: { ...known?.dishes, [key]: (known?.dishes[key] ?? 0) + 1 },
    bestDish: !known || record.score >= known.bestScore ? key : known.bestDish,
    bestScore: Math.max(known?.bestScore ?? 0, record.score),
    worstDish: !known || record.score <= known.worstScore ? key : known.worstDish,
    worstScore: Math.min(known?.worstScore ?? 100, record.score),
    requestsMet: (known?.requestsMet ?? 0) + (granted ? 1 : 0),
    history: [...(known?.history ?? []), { day: record.day, dish: key, score: record.score }].slice(-20),
  };
  const booked = addToLedger(ext, { sales, tips: tip });
  return {
    ...booked,
    today: {
      ...booked.today,
      byGuest: {
        ...booked.today.byGuest,
        [archetype.id]: (booked.today.byGuest[archetype.id] ?? 0) + sales,
      },
      byDish: { ...booked.today.byDish, [key]: (booked.today.byDish[key] ?? 0) + sales },
    },
    guests: { ...ext.guests, [archetype.id]: history },
    synergiesFound: [
      ...new Set([
        ...ext.synergiesFound,
        ...evaluation.calculation.synergies.map((synergy) => synergy.id),
      ]),
    ],
  };
}

// ---------------------------------------------------------------------------
// Star guests
// ---------------------------------------------------------------------------

export type StoryAnswer = "accept" | "raise" | "tip" | "decline";

/** Answer a star guest who is standing at the door. */
export function answerStory(
  game: GameProgress,
  { rules }: ServiceSession,
  answer: StoryAnswer,
): ServiceResult {
  if (game.stories?.open?.stage !== "offer") return refused(game);
  if (answer === "tip") return done(withTip(game, rules), { sounds: ["pop"], save: true });
  const seated = answer === "decline" ? null : seatStar(game, rules, answer === "raise");
  return done(seated ?? closeScene(game), { sounds: ["pop"], save: true });
}

/** Close the last scene of a story and let the day go on. */
export function finishStory(game: GameProgress): ServiceResult {
  const { open } = game.stories ?? {};
  if (!open || open.stage === "offer") return refused(game);
  return done(closeScene(game), { sounds: ["click"], save: true });
}

/** Settle what a star guest had promised, and open the scene that tells about it. */
function endStory(
  game: GameProgress,
  story: StoryVisit,
  ending: { stage: StoryOutcome; score?: number; feedback?: string },
  rules: Ruleset,
): GameProgress {
  const scene = sceneById(story.scene);
  if (!scene) return game;
  const { gift, ...promised } = storyReward(scene, ending.stage, Boolean(story.raised), game.level, rules);
  const reputation = Math.max(0, game.reputation + promised.reputation);
  const reward: StoryReward = { ...promised, reputation: reputation - game.reputation };
  let { inventory } = game;
  const ingredient = gift && rules.ingredientById[gift.ingredientId];
  const quantity = ingredient ? Math.min(gift.quantity, roomFor(game, ingredient, rules)) : 0;
  if (ingredient && quantity > 0) {
    reward.gift = { ingredientId: ingredient.id, quantity };
    const stock = inventory[ingredient.id] ?? { quantity: 0, freshness: 0 };
    inventory = { ...inventory, [ingredient.id]: addStock(stock, quantity, boughtFreshness(ingredient)) };
  }
  const paid: GameProgress = {
    ...game,
    coins: game.coins + reward.coins,
    reputation,
    stars: starsForReputation(reputation, rules),
    inventory,
    daily: {
      ...game.daily,
      // The books of configured games list it as other income instead.
      revenue: game.daily.revenue + (game.ext ? 0 : reward.coins),
      totalCoinsEarned: game.daily.totalCoinsEarned + reward.coins,
      reputationChange: game.daily.reputationChange + reward.reputation,
    },
    stats: { ...game.stats, totalCoinsEarned: game.stats.totalCoinsEarned + reward.coins },
    ...(game.ext ? { ext: addToLedger(game.ext, { otherIncome: reward.coins }) } : {}),
  };
  return concludeStory(paid, story, { ...ending, reward }, rules);
}

// ---------------------------------------------------------------------------
// Market, upgrades, and staff
// ---------------------------------------------------------------------------

/** A shelf after new units join it. All units of an ingredient share one average freshness. */
function addStock(stock: IngredientStock, added: number, freshness: number): IngredientStock {
  const quantity = stock.quantity + added;
  if (quantity === 0) return stock;
  const average = (stock.freshness * stock.quantity + freshness * added) / quantity;
  return { ...stock, quantity, freshness: Math.round(average * 10) / 10 };
}

/** Why no more units of an ingredient fit. */
function noRoomText(game: GameProgress, ingredient: Ingredient, rules: Ruleset): string {
  const stock = game.inventory[ingredient.id];
  const shelfFull = roomFor({ ...game, inventory: stock ? { [ingredient.id]: stock } : {} }, ingredient, rules) <= 0;
  if (shelfFull) return t("{ingredient} is already fully stocked.", { ingredient: ingredient.name });
  return storageOf(ingredient, rules) === "cold"
    ? t("The cold storage is full. Use something up first.")
    : t("The dry pantry is full. Use something up first.");
}

export function buyIngredient(
  game: GameProgress,
  { rules }: ServiceSession,
  ingredientId: string,
  quantity: number,
): ServiceResult {
  const ingredient = rules.ingredientById[ingredientId];
  if (!ingredient) return refused(game);
  const status = marketStatus(game, ingredient, rules);
  if (status === "locked") {
    return refused(game, {
      title: t("Locked ingredient"),
      message: t("Reach level {level} to stock this.", { level: ingredientLevel(ingredient, game, rules) }),
      tone: "error",
    });
  }
  if (status !== "available") {
    return refused(game, {
      title: t("Not for sale today"),
      message:
        status === "offSeason"
          ? t("{ingredient} is out of season.", { ingredient: ingredient.name })
          : status === "shortage"
            ? t("{ingredient} was not delivered.", { ingredient: ingredient.name })
            : t("The market does not sell {ingredient}.", { ingredient: ingredient.name }),
      tone: "info",
    });
  }
  const existing = game.inventory[ingredientId] ?? {
    quantity: 0,
    freshness: 100,
  };
  const room = roomFor(game, ingredient, rules);
  if (room <= 0) {
    return refused(game, {
      title: t("Pantry full"),
      message: noRoomText(game, ingredient, rules),
      tone: "info",
    });
  }
  const actualQuantity = Math.min(Math.max(1, Math.round(quantity)), room);
  const cost = marketQuote(game, ingredient, actualQuantity, rules).total;
  if (!canAfford(game, cost, rules)) {
    return refused(
      game,
      {
        title: t("Not enough coins"),
        message: t("You need {cost} coins for that purchase.", { cost }),
        tone: "error",
        icon: "coin",
      },
      "error",
    );
  }
  let stocked = addStock(existing, actualQuantity, boughtFreshness(ingredient));
  const { ext } = game;
  let nextExt = ext;
  if (ext) {
    const spent = unitCost(existing, ingredient) * existing.quantity + cost;
    stocked = { ...stocked, paid: Math.floor((spent / stocked.quantity) * 100) / 100 };
    // New stock is worth its full price, so it dilutes any earlier loss of value.
    const stored = inventoryValue({ inventory: game.inventory }, rules);
    nextExt = {
      ...addToLedger(ext, { ingredients: cost }),
      inventoryFactor: (stored * ext.inventoryFactor + cost) / Math.max(1, stored + cost),
    };
  }
  return done(
    {
      ...game,
      inventory: {
        ...game.inventory,
        [ingredientId]: stocked,
      },
      coins: game.coins - cost,
      daily: {
        ...game.daily,
        ingredientExpenses: game.daily.ingredientExpenses + cost,
        expenses: game.daily.expenses + cost,
      },
      updatedAt: new Date().toISOString(),
      ...(nextExt ? { ext: nextExt } : {}),
    },
    {
      notices: [
        {
          title: t("Pantry restocked"),
          message: t("{quantity}× {ingredient} for {cost} coins.", {
            quantity: actualQuantity,
            ingredient: ingredient.name,
            cost,
          }),
          tone: "success",
          icon: "cart",
        },
      ],
      sounds: ["coin"],
      save: true,
    },
  );
}

/** Sell surplus stock back to the market, where the profile allows it. */
export function sellIngredient(
  game: GameProgress,
  { rules }: ServiceSession,
  ingredientId: string,
  quantity: number,
): ServiceResult {
  const ingredient = rules.ingredientById[ingredientId];
  const stock = game.inventory[ingredientId];
  if (!game.ext || !rules.params.market.selling || !ingredient || !stock) return refused(game);
  // Ingredients already waiting at a station stay reserved for that dish.
  const reserved = game.slots.reduce(
    (sum, slot) =>
      slot.phase === "assembling"
        ? sum + (slot.ingredients.find((item) => item.ingredientId === ingredientId)?.quantity ?? 0)
        : sum,
    0,
  );
  const amount = Math.min(Math.max(1, Math.round(quantity)), stock.quantity - reserved);
  if (amount <= 0) return refused(game);
  const income = sellQuote(game, ingredient, amount, rules);
  return done(
    {
      ...game,
      inventory: { ...game.inventory, [ingredientId]: { ...stock, quantity: stock.quantity - amount } },
      coins: game.coins + income,
      updatedAt: new Date().toISOString(),
      ext: addToLedger(game.ext, { otherIncome: income }),
    },
    {
      notices: [
        {
          title: t("Stock sold"),
          message: t("{quantity}× {ingredient} sold for {cost} coins.", {
            quantity: amount,
            ingredient: ingredient.name,
            cost: income,
          }),
          tone: "success",
          icon: "coin",
        },
      ],
      sounds: ["coin"],
      save: true,
    },
  );
}

function notReachedYet(level: number, game: GameProgress, rules: Ruleset): boolean {
  return game.level < level && !rules.params.progression.unlockEverything;
}

/** Book a one-off payment. Story Mode only subtracts it from the till. */
function payInvestment(game: GameProgress, cost: number): Pick<GameProgress, "coins" | "ext"> {
  return {
    coins: game.coins - cost,
    ...(game.ext ? { ext: addToLedger(game.ext, { investments: cost }) } : {}),
  };
}

export function purchaseUpgrade(
  game: GameProgress,
  { rules }: ServiceSession,
  upgradeId: string,
): ServiceResult {
  const upgrade = rules.upgradeById[upgradeId];
  if (!upgrade || upgrade.enabled === false) return refused(game);
  const current = game.upgrades[upgradeId] ?? 0;
  if (current >= upgrade.maxLevel) {
    return refused(game, {
      title: t("Fully upgraded"),
      message: t("{upgrade} is already at max level.", { upgrade: upgrade.name }),
      tone: "info",
    });
  }
  if (notReachedYet(upgrade.prerequisiteLevel, game, rules)) {
    return refused(game, {
      title: t("Not available yet"),
      message: t("Reach restaurant level {level} to buy this.", { level: upgrade.prerequisiteLevel }),
      tone: "error",
    });
  }
  const cost = upgradeCost(upgrade, current, rules);
  if (!canAfford(game, cost, rules)) {
    return refused(
      game,
      {
        title: t("Not enough coins"),
        message: t("{upgrade} costs {cost} coins.", { upgrade: upgrade.name, cost }),
        tone: "error",
        icon: "coin",
      },
      "error",
    );
  }
  let updated: GameProgress = {
    ...game,
    ...payInvestment(game, cost),
    upgrades: { ...game.upgrades, [upgradeId]: current + 1 },
    updatedAt: new Date().toISOString(),
  };
  if (upgradeId === "extra_station") {
    updated = syncSlotCount(updated, stationCount(updated, rules));
  }
  return done(updated, {
    notices: [
      {
        title: t("{upgrade} upgraded", { upgrade: upgrade.name }),
        message: upgradeEffectText(upgrade, rules),
        tone: "reward",
        icon: upgrade.icon,
      },
    ],
    sounds: ["upgrade"],
    save: true,
  });
}

/** New stations and ingredients that a hire, a training, or a learned skill brings along. */
function withNewAbilities(
  before: GameProgress,
  after: GameProgress,
  rules: Ruleset,
): { game: GameProgress; notices: Notice[] } {
  if (!after.ext) return { game: after, notices: [] };
  // Stations never disappear here: one may be busy although the rules no longer pay for it.
  let game = syncSlotCount(after, Math.max(after.slots.length, stationCount(after, rules)));
  const fresh = newlyUnlocked(before, after, rules);
  if (fresh.length === 0) return { game, notices: [] };
  game = { ...game, inventory: stockNewIngredients(game, fresh, rules) };
  const names = fresh.map((id) => rules.ingredientById[id].name).join(", ");
  return {
    game,
    notices: [
      {
        title: t("Something new"),
        message: t("Now available: {names}", { names }),
        tone: "achievement",
        icon: "sparkle",
      },
    ],
  };
}

function newEmployeeState(game: GameProgress, level: number): EmployeeState {
  return game.ext ? { level, days: 0 } : { level };
}

export function hireEmployee(
  game: GameProgress,
  { rules }: ServiceSession,
  employeeId: string,
): ServiceResult {
  const employee = rules.employeeById[employeeId];
  if (!employee || employee.enabled === false) return refused(game);
  if (game.employees[employeeId]) {
    return refused(game, {
      title: t("Already hired"),
      message: t("{employee} is already on your team.", { employee: employee.name }),
      tone: "info",
    });
  }
  if (notReachedYet(employee.prerequisiteLevel, game, rules)) {
    return refused(game, {
      title: t("Not available yet"),
      message: t("Reach restaurant level {level} to hire a {role}.", {
        level: employee.prerequisiteLevel,
        role: employee.role,
      }),
      tone: "error",
    });
  }
  const { staffCapacity } = rules.params.restaurant;
  if (Object.keys(game.employees).length >= staffCapacity) {
    return refused(game, {
      title: t("The team is full"),
      message: t("This restaurant has room for {count} employees.", { count: staffCapacity }),
      tone: "info",
      icon: "people",
    });
  }
  const cost = employeeHireCost(employee, rules);
  if (!canAfford(game, cost, rules)) {
    return refused(
      game,
      {
        title: t("Not enough coins"),
        message: t("{employee} asks for {cost} coins up front.", { employee: employee.name, cost }),
        tone: "error",
        icon: "coin",
      },
      "error",
    );
  }
  const hired = withNewAbilities(
    game,
    {
      ...game,
      ...payInvestment(game, cost),
      employees: { ...game.employees, [employeeId]: newEmployeeState(game, 1) },
      updatedAt: new Date().toISOString(),
    },
    rules,
  );
  return done(
    hired.game,
    {
      notices: [
        {
          title: t("{employee} joined the team", { employee: employee.name }),
          message: employeeAbilityText(employee, rules),
          tone: "reward",
          icon: "people",
        },
        ...hired.notices,
      ],
      sounds: ["upgrade"],
      save: true,
    },
  );
}

export function trainEmployee(
  game: GameProgress,
  { rules }: ServiceSession,
  employeeId: string,
): ServiceResult {
  const employee = rules.employeeById[employeeId];
  const state = game.employees[employeeId];
  if (!employee || !state) return refused(game);
  if (state.level >= employee.maxLevel) {
    return refused(game, {
      title: t("Fully trained"),
      message: t("{employee} has mastered their role.", { employee: employee.name }),
      tone: "info",
    });
  }
  const daysLeft = trainingDaysLeft(employee, state);
  if (daysLeft > 0) {
    return refused(game, {
      title: t("Not enough experience"),
      message: t("{employee} can train again after {count} more days of work.", {
        employee: employee.name,
        count: daysLeft,
      }),
      tone: "info",
      icon: "clock",
    });
  }
  const cost = employeeTrainingCost(employee, state.level, rules);
  if (!canAfford(game, cost, rules)) {
    return refused(
      game,
      {
        title: t("Not enough coins"),
        message: t("Training {employee} costs {cost} coins.", { employee: employee.name, cost }),
        tone: "error",
        icon: "coin",
      },
      "error",
    );
  }
  const trained = withNewAbilities(
    game,
    {
      ...game,
      ...payInvestment(game, cost),
      employees: { ...game.employees, [employeeId]: newEmployeeState(game, state.level + 1) },
      updatedAt: new Date().toISOString(),
    },
    rules,
  );
  return done(
    trained.game,
    {
      notices: [
        {
          title: t("{employee} trained", { employee: employee.name }),
          message: t("Now level {level}. {ability}", {
            level: state.level + 1,
            ability: employeeAbilityText(employee, rules),
          }),
          tone: "success",
          icon: "people",
        },
        ...trained.notices,
      ],
      sounds: ["upgrade"],
      save: true,
    },
  );
}

export type SkillStatus = "learned" | "available" | "locked" | "expensive";

/** Whether a skill can be learned now. "locked" means a prerequisite is missing. */
export function skillStatus(game: GameProgress, nodeId: string, rules: Ruleset): SkillStatus {
  const node = rules.nodeById[nodeId];
  const { ext } = game;
  if (!node || !ext) return "locked";
  if (ext.skills.includes(nodeId)) return "learned";
  if (!rules.trees.some((tree) => tree.id === node.treeId)) return "locked";
  if (!node.requires.every((id) => ext.skills.includes(id))) return "locked";
  return ext.skillPoints >= node.cost ? "available" : "expensive";
}

export function learnSkill(
  game: GameProgress,
  { rules }: ServiceSession,
  nodeId: string,
): ServiceResult {
  const node = rules.nodeById[nodeId];
  const { ext } = game;
  if (!ext || !rules.params.progression.trees || skillStatus(game, nodeId, rules) !== "available") {
    return refused(game, undefined, "error");
  }
  const learned = withNewAbilities(
    game,
    {
      ...game,
      updatedAt: new Date().toISOString(),
      ext: { ...ext, skills: [...ext.skills, nodeId], skillPoints: ext.skillPoints - node.cost },
    },
    rules,
  );
  return done(
    learned.game,
    {
      notices: [
        {
          title: t("Learned: {name}", { name: node.name }),
          message: skillDescription(node, rules) || skillSummary(node.skills),
          tone: "reward",
          icon: "sparkle",
        },
        ...learned.notices,
      ],
      sounds: ["upgrade"],
      save: true,
    },
  );
}

// ---------------------------------------------------------------------------
// Closing and opening
// ---------------------------------------------------------------------------

/** Step of the adaptive difficulty after a day. It never leaves -3 to 3. */
export function nextPace(pace: number, served: number, failed: number, satisfaction: number): number {
  if (served + failed === 0) return pace;
  const change =
    satisfaction >= 85 && failed <= 1 ? 1 : satisfaction < 55 || failed >= 4 ? -1 : 0;
  return Math.max(-3, Math.min(3, pace + change));
}

export function closeDay(
  game: GameProgress,
  session: ServiceSession,
  /** Set when the player closes, rather than the clock. */
  byHand = false,
): ServiceResult {
  if (game.pendingReport) return refused(game);
  const { rules } = session;
  const daily = { ...game.daily };
  const stats = { ...game.stats };
  let reputation = game.reputation;

  const unserved = game.customers.filter((customer) => customer.state === "waiting");
  if (unserved.length > 0) {
    daily.failed += unserved.length;
    stats.failed += unserved.length;
    const beforeRep = reputation;
    reputation = Math.max(
      0,
      reputation + unserved.length * reputationPenaltyForLostCustomer(rules),
    );
    daily.reputationChange += reputation - beforeRep;
  }

  const abandoned = game.slots.flatMap((slot) =>
    slot.phase !== "assembling" ? slot.ingredients : [],
  );
  const waste = wasteOf(abandoned, game, rules);
  if (waste.units > 0) {
    daily.waste += waste.units;
    stats.waste += waste.units;
  }
  if (daily.served >= 5 && daily.waste === 0) {
    stats.cleanDays += 1;
  }

  const closed: GameProgress = {
    ...closeScene(game),
    reputation,
    daily,
    stats,
    customers: [],
    slots: game.slots.map((slot) => createEmptySlot(slot.index)),
    selectedCustomerId: null,
    selectedSlotId: null,
    ...(game.ext
      ? {
          ext: {
            ...addToLedger(game.ext, { wasteCost: waste.cost }),
            queue: [],
            daysClosedEarly:
              game.ext.daysClosedEarly +
              (byHand && game.timeMinute < rules.params.time.lastSeatingMinute ? 1 : 0),
          },
        }
      : {}),
  };
  const settled = settleBooks(closed, rules);
  const { daily: finalDaily } = settled.game;

  const avgSatisfaction =
    finalDaily.satisfactionCount > 0
      ? finalDaily.satisfactionSum / finalDaily.satisfactionCount
      : 0;
  const { ext } = settled.game;
  const finance = ext ? { ...ext.today, byGuest: {}, byDish: {} } : undefined;
  const report = buildDailyReport(
    {
      day: game.day,
      daily: finalDaily,
      reputationBefore: settled.game.reputation - finalDaily.reputationChange,
      reputationAfter: settled.game.reputation,
      eventTitle: game.event?.title ?? t("Ordinary Service"),
      stars: starsForDay(avgSatisfaction, settled.game.reputation, rules),
      ...(ext && finance
        ? {
            finance,
            sourcing: {
              averageImpact: ext.itemsToday > 0 ? ext.impactToday / ext.itemsToday : 0,
              localShare: ext.itemsToday > 0 ? ext.localToday / ext.itemsToday : 0,
            },
          }
        : {}),
    },
    rules,
  );

  const updated: GameProgress = {
    ...settled.game,
    stars: starsForReputation(settled.game.reputation, rules),
    pendingReport: report,
    reports: [...game.reports, report].slice(-40),
    updatedAt: new Date().toISOString(),
    ...(ext
      ? {
          ext: {
            ...ext,
            totals: addToTotals(ext.totals, report),
            pace: rules.params.difficulty.dynamic
              ? nextPace(ext.pace, finalDaily.served, finalDaily.failed, avgSatisfaction)
              : 0,
          },
        }
      : {}),
  };

  const awarded = awardAchievements(updated, rules);
  const notices = [...settled.notices, ...awarded.notices];
  if (unserved.length > 0) {
    notices.push({
      title: t("Guests turned away"),
      message: t("{count} waiting guests were not served before closing.", {
        count: unserved.length,
      }),
      tone: "error",
      icon: "clock",
    });
  }
  return settleGoals(
    done(awarded.game, {
      notices,
      sounds: awarded.notices.length > 0 ? ["dayEnd", "achievement"] : ["dayEnd"],
      save: true,
      report,
    }),
    session,
  );
}

/** Pay the evening's bills, and in configured games hand out rewards. */
function settleBooks(
  game: GameProgress,
  rules: Ruleset,
): { game: GameProgress; notices: Notice[] } {
  if (!game.ext) {
    const { salaries } = runningCosts(game, rules);
    return {
      game: {
        ...game,
        coins: Math.max(0, game.coins - salaries),
        daily: {
          ...game.daily,
          salaries,
          expenses: game.daily.ingredientExpenses + salaries,
        },
      },
      notices: [],
    };
  }

  const notices: Notice[] = [];
  let current = game;
  let { ext } = game;
  let reputationGain = 0;
  let bonusCoins = 0;

  for (const { title, reward } of todaysEvents(game)) {
    if (!reward || game.daily.served < reward.minServed) continue;
    bonusCoins += reward.coins;
    reputationGain += reward.reputation;
    const parts = [
      reward.coins > 0 ? t("{count} coins", { count: reward.coins }) : "",
      reward.reputation > 0 ? t("{count} reputation", { count: reward.reputation }) : "",
    ];
    const ingredient = rules.ingredientById[reward.ingredientId];
    if (ingredient && reward.quantity > 0) {
      const freshness = boughtFreshness(ingredient);
      const added = Math.min(reward.quantity, roomFor(current, ingredient, rules));
      const held = current.inventory[ingredient.id];
      const stocked = addStock(held?.quantity ? held : { quantity: 0, freshness }, added, freshness);
      if (added > 0) {
        parts.push(`${added}× ${ingredient.name}`);
        current = { ...current, inventory: { ...current.inventory, [ingredient.id]: stocked } };
      }
      if (added < reward.quantity) parts.push(noRoomText(current, ingredient, rules));
    }
    if (parts.some(Boolean)) {
      notices.push({
        title: t("Reward: {event}", { event: rules.text(title) }),
        message: parts.filter(Boolean).join(" · "),
        tone: "reward",
        icon: "trophy",
      });
    }
  }

  // Day-end rules see the result before their own adjustments.
  const planned = { ...ext.today, ...runningCosts(game, rules), otherIncome: ext.today.otherIncome + bonusCoins };
  const tally = runRules(rules.rules, "dayEnd", {
    ...gameFacts(game, rules),
    "day.profit": ledgerTotals(planned).profit,
    "day.sales": ext.today.sales,
    "day.satisfaction":
      game.daily.satisfactionCount > 0
        ? Math.round(game.daily.satisfactionSum / game.daily.satisfactionCount)
        : 0,
  });
  const costs = runningCosts(game, rules, tally);
  const ruleCoins = Math.round(tally.add["game.coins"] ?? 0);
  bonusCoins += Math.max(0, ruleCoins);
  costs.operating += Math.max(0, -ruleCoins);
  reputationGain += Math.round(tally.add["game.reputation"] ?? 0);

  const inventoryFactor = Math.min(MAX_INVENTORY_FACTOR, applyTally(tally, "inventory.value", ext.inventoryFactor));
  ext = { ...addToLedger(ext, { otherIncome: bonusCoins }), inventoryFactor };
  const today: LedgerDay = { ...ext.today, ...costs };
  today.taxes = taxFor(today, rules);
  today.inventoryValue = inventoryValue({ inventory: current.inventory, ext }, rules);

  // Bills that cannot be paid stay unpaid. A debt from before is never forgiven,
  // even when newer rules allow less of it.
  const lowest = 0 - rules.params.economy.overdraft;
  const due = game.coins + bonusCoins - sumCosts(costs) - today.taxes;
  const insolvent = due < lowest;
  if (insolvent && !ext.insolvent) {
    notices.push({
      title: t("The till is empty"),
      message: t("Tonight's bills could not be paid in full."),
      tone: "error",
      icon: "coin",
    });
  }
  const reputation = Math.max(0, current.reputation + reputationGain);
  const profit = ledgerTotals(today).profit;
  current = {
    ...current,
    coins: Math.max(Math.min(lowest, game.coins), due),
    reputation,
    daily: {
      ...current.daily,
      salaries: costs.salaries,
      expenses: ledgerTotals(today).costs,
      reputationChange: current.daily.reputationChange + (reputation - current.reputation),
    },
    ext: {
      ...ext,
      insolvent: ext.insolvent || insolvent,
      today,
      ledger: appendLedgerDay(ext.ledger, today),
      lossStreak: profit < 0 ? ext.lossStreak + 1 : 0,
    },
  };

  const previousLevel = current.level;
  const levelled = applyLevelUnlocks(current, previousLevel, rules);
  if (levelled.game.level > previousLevel) {
    notices.push(levelUpNotice(levelled.game, levelled.unlockedIngredientIds, rules));
  }
  const extras = applyRuleExtras(levelled.game, tally, rules);
  return { game: extras.game, notices: [...notices, ...extras.notices] };
}

export function startNextDay(game: GameProgress, session: ServiceSession): ServiceResult {
  if (!game.pendingReport) return refused(game);
  const { rules } = session;
  const { game: opened, spoiled } = beginNextDay(game, rules);
  const next = syncSlotCount(opened, stationCount(opened, rules));
  const morning = next.ext ? openMorning(next, spoiled, rules) : { game: next, notices: [] };
  const awarded = awardAchievements(morning.game, rules);
  const { event, day } = awarded.game;
  return settleGoals(
    done(awarded.game, {
      notices: [
        {
          title: t("Day {day} begins", { day }),
          message: event
            ? rules.text(event.title)
            : t("The kitchen is warm and the door is open."),
          tone: "info",
          icon: event?.icon ?? "sun",
        },
        ...morning.notices,
        ...awarded.notices,
      ],
      sounds: ["click"],
      save: true,
      newDay: true,
    }),
    session,
  );
}

/** First morning of a configured game: its rules apply from day one. */
export function openFirstDay(game: GameProgress, session: ServiceSession): ServiceResult {
  const { game: opened, notices } = openMorning(game, [], session.rules);
  return settleGoals(done(opened, { notices, save: true }), session);
}

function openMorning(
  game: GameProgress,
  spoiled: Array<{ ingredientId: string; quantity: number }>,
  rules: Ruleset,
): { game: GameProgress; notices: Notice[] } {
  const { progression } = rules.params;
  const notices: Notice[] = [];
  let current = game;
  let ext = game.ext as CustomProgress;

  if (spoiled.length > 0) {
    const units = spoiled.reduce((sum, item) => sum + item.quantity, 0);
    const cost = spoiled.reduce(
      (sum, item) => sum + item.quantity * (rules.ingredientById[item.ingredientId]?.cost ?? 0),
      0,
    );
    ext = addToLedger(ext, { wasteCost: cost });
    current = {
      ...current,
      daily: { ...current.daily, waste: current.daily.waste + units },
      stats: { ...current.stats, waste: current.stats.waste + units },
    };
    notices.push({
      title: t("Spoiled overnight"),
      message: spoiled
        .map((item) => `${item.quantity}× ${rules.ingredientById[item.ingredientId]?.name ?? item.ingredientId}`)
        .join(", "),
      tone: "error",
      icon: "trash",
    });
  }

  const tally = runRules(rules.rules, "dayStart", gameFacts(current, rules));
  // Day one already comes with the starting coins and reputation.
  const reward = game.day > 1 ? progression : { dailyCoins: 0, dailyReputation: 0 };
  const coins = reward.dailyCoins + Math.round(tally.add["game.coins"] ?? 0);
  const reputation = reward.dailyReputation + Math.round(tally.add["game.reputation"] ?? 0);
  if (coins !== 0 || reputation !== 0) {
    const reached = Math.max(0, current.reputation + reputation);
    // A morning charge can empty the till but never push it into debt.
    const received = Math.max(coins, Math.min(0, -current.coins));
    ext = addToLedger(ext, { otherIncome: received });
    current = {
      ...current,
      coins: current.coins + received,
      reputation: reached,
      daily: {
        ...current.daily,
        reputationChange: current.daily.reputationChange + (reached - current.reputation),
      },
    };
    const parts = [
      received !== 0 ? t("{count} coins", { count: signed(received) }) : "",
      reputation !== 0 ? t("{count} reputation", { count: signed(reputation) }) : "",
    ].filter(Boolean);
    notices.push({
      title: t("This morning"),
      message: parts.join(" · "),
      tone: received >= 0 && reputation >= 0 ? "reward" : "info",
      icon: "coin",
    });
  }
  current = { ...current, ext };

  const previousLevel = current.level;
  const levelled = applyLevelUnlocks(current, previousLevel, rules);
  if (levelled.game.level > previousLevel) {
    notices.push(levelUpNotice(levelled.game, levelled.unlockedIngredientIds, rules));
  }
  const extras = applyRuleExtras(levelled.game, tally, rules);
  return { game: extras.game, notices: [...notices, ...extras.notices] };
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/** Rewrite generated lines after a language change. Scores and targets stay put. */
export function retellGuests(game: GameProgress, rules: Ruleset): GameProgress {
  const customers = game.customers.map((customer) => {
    const archetype = rules.customerById[customer.archetypeId];
    if (!archetype) return customer;
    const rng = mulberry32(makeSeed(customer.id, getLanguage(), "generated-text"));
    const relationship = game.relationships[customer.archetypeId];
    return {
      ...customer,
      riddle: generateRiddle(customer.target, archetype, rng, rules),
      reaction: customer.reactionGrade
        ? pickReaction(archetype, customer.reactionGrade, rng)
        : customer.reaction,
      relationshipNote:
        customer.returning && relationship
          ? relationshipGreeting(
              archetype,
              relationship.lastScore,
              relationship.lastDish,
              rng,
            )
          : customer.relationshipNote,
    };
  });
  return { ...game, customers };
}

/** Whether a guest keeps their flavor chips to themselves. */
export function hidesCraving(archetype: CustomerArchetype, rules: Ruleset): boolean {
  return combinedTraits(archetype, rules).hidesCraving;
}
