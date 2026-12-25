/**
 * A deterministic scripted player. It reads only public store state and calls
 * public store actions, so the same script can drive any version of the game.
 */
import type { CustomerVisit, FlavorKey, GameProgress, Ingredient } from "../../src/game/domain/types";

const ORDER: FlavorKey[] = ["salty", "sweet", "sour", "spicy", "bitter", "umami"];

export interface BotStore {
  getState: () => {
    progress: GameProgress | null;
    eventIntroOpen: boolean;
    dismissEventIntro: () => void;
    tick: (delta: number) => void;
    takeOrder: (customerId: string) => void;
    addIngredient: (slotId: string, ingredientId: string) => void;
    startCooking: (slotId: string) => void;
    serveDish: (slotId: string) => void;
    discardSlot: (slotId: string) => void;
    buyIngredient: (ingredientId: string, quantity: number) => boolean;
    purchaseUpgrade: (id: string) => void;
    hireEmployee: (id: string) => void;
    trainEmployee: (id: string) => void;
    closeDay: () => void;
    nextDay: () => void;
    /** Missing in versions of the game without star guests. */
    answerStory?: (answer: "accept") => void;
    finishStory?: () => void;
  };
}

export interface BotOptions {
  ingredients: readonly Ingredient[];
  upgradeIds: readonly string[];
  employeeIds: readonly string[];
  /** Seconds passed to each tick call. */
  step?: number;
}

/** Pick ingredients for the guest's two heaviest flavors, plus an occasional extra. */
function choose(game: GameProgress, visitId: string, options: BotOptions): string[] {
  const visit = game.customers.find((entry) => entry.id === visitId);
  if (!visit) return [];
  const focus = ORDER.filter((flavor) => visit.target[flavor].weight >= 0.8);
  const picks: string[] = [];
  const usable = options.ingredients.filter(
    (entry) =>
      entry.unlockLevel <= game.level && (game.inventory[entry.id]?.quantity ?? 0) > 2,
  );
  for (const flavor of focus) {
    const wanted = (visit.target[flavor].min + visit.target[flavor].max) / 2;
    let best: Ingredient | null = null;
    let bestGap = Infinity;
    for (const entry of usable) {
      if (picks.includes(entry.id)) continue;
      const off = ORDER.reduce(
        (sum, key) => sum + (key !== flavor && !focus.includes(key) ? entry.flavors[key] : 0),
        0,
      );
      const gap = Math.abs(entry.flavors[flavor] - wanted) + off * 0.6;
      if (entry.flavors[flavor] > 0 && gap < bestGap) {
        best = entry;
        bestGap = gap;
      }
    }
    if (best) picks.push(best.id);
  }
  // Vary dish size as the kitchen gets busier so conflicts and quality tiers all occur.
  const cooked = game.stats.dishesCooked;
  const extras = cooked % 5 === 0 ? 4 : cooked % 3 === 0 ? 1 : 0;
  for (let i = 0; i < extras && usable.length > 0; i++) {
    const extra = usable[(cooked * 7 + i * 5) % usable.length];
    if (!picks.includes(extra.id)) picks.push(extra.id);
  }
  return picks;
}

export function morningRoutine(store: BotStore, options: BotOptions) {
  const state = store.getState();
  if (state.eventIntroOpen) state.dismissEventIntro();
  const game = store.getState().progress;
  if (!game) return;
  for (const entry of options.ingredients) {
    const current = store.getState().progress as GameProgress;
    if (entry.unlockLevel > current.level) continue;
    const quantity = current.inventory[entry.id]?.quantity ?? 0;
    if (quantity < 6 && current.coins > 160) {
      store.getState().buyIngredient(entry.id, quantity < 3 ? 10 : 5);
    }
  }
  const day = (store.getState().progress as GameProgress).day;
  store.getState().purchaseUpgrade(options.upgradeIds[day % options.upgradeIds.length]);
  const employeeId = options.employeeIds[day % options.employeeIds.length];
  if ((store.getState().progress as GameProgress).employees[employeeId]) {
    store.getState().trainEmployee(employeeId);
  } else {
    store.getState().hireEmployee(employeeId);
  }
}

type Fate = "serve" | "ignore" | "burn" | "late";

/** A few guests get deliberately bad service so waste and walkouts happen. */
function fateOf(guest: CustomerVisit): Fate {
  switch (Math.floor(guest.seatedAtMinute) % 12) {
    case 0:
      return "ignore";
    case 4:
      return "burn";
    case 8:
      return "late";
    default:
      return "serve";
  }
}

/** One round of kitchen decisions. */
export function serviceRound(store: BotStore, options: BotOptions) {
  const game = store.getState().progress;
  if (!game || game.pendingReport) return;
  for (const slot of game.slots) {
    const guest = game.customers.find((entry) => entry.id === slot.visitId);
    if (slot.phase === "ready") {
      if (guest && fateOf(guest) === "burn") store.getState().discardSlot(slot.id);
      else store.getState().serveDish(slot.id);
    } else if (
      slot.phase === "assembling" &&
      guest?.state === "waiting" &&
      fateOf(guest) === "late" &&
      guest.patience < 5
    ) {
      store.getState().startCooking(slot.id);
    }
  }
  const now = store.getState().progress as GameProgress;
  for (const guest of now.customers) {
    if (guest.state !== "waiting") continue;
    const latest = store.getState().progress as GameProgress;
    if (latest.slots.some((slot) => slot.visitId === guest.id)) continue;
    const fate = fateOf(guest);
    if (fate === "ignore") continue;
    if (!latest.slots.some((slot) => slot.visitId === null)) break;
    store.getState().takeOrder(guest.id);
    const seated = store.getState().progress as GameProgress;
    const slot = seated.slots.find((entry) => entry.visitId === guest.id);
    if (!slot) continue;
    for (const [index, id] of choose(seated, guest.id, options).entries()) {
      const repeats = 1 + ((seated.stats.dishesCooked + index) % 3 === 0 ? 1 : 0);
      for (let i = 0; i < repeats; i++) store.getState().addIngredient(slot.id, id);
    }
    if (fate !== "late") store.getState().startCooking(slot.id);
  }
}

/** Play until the closing report appears. */
export function playDay(store: BotStore, options: BotOptions) {
  morningRoutine(store, options);
  const step = options.step ?? 0.5;
  for (let i = 0; i < 6000; i++) {
    const game = store.getState().progress;
    if (!game || game.pendingReport) return;
    if (game.stories?.open?.stage === "offer") store.getState().answerStory?.("accept");
    else if (game.stories?.open) store.getState().finishStory?.();
    store.getState().tick(step);
    if (i % 4 === 0) serviceRound(store, options);
  }
  throw new Error("The day never closed.");
}
