import { create } from "zustand";
import type {
  CookingSlot,
  CustomerVisit,
  DishEvaluation,
  GameProgress,
  NewGameOptions,
  ServedRecord,
  SlotIngredient,
  SaveEnvelope,
} from "../domain/types";
import {
  GAME_CONFIG,
  cookingDurationForSlots,
  difficultyModifiers,
  levelTitle,
  starsForReputation,
} from "../domain/config";
import {
  INGREDIENTS_BY_ID,
} from "../domain/ingredients";
import { CUSTOMER_BY_ID, pickReaction } from "../domain/customers";
import { getLanguage, t } from "../i18n";
import {
  generateDishNameFromIngredients,
  generateRiddle,
  relationshipGreeting,
} from "../domain/orders";
import { evaluateDish } from "../domain/flavorEngine";
import {
  buildDailyReport,
  calculateOrderReward,
  reputationForGrade,
  reputationPenaltyForLostCustomer,
  starsForDay,
  type RewardResult,
} from "../domain/economy";
import {
  applyLevelUnlocks,
  addDiscovered,
  beginNextDay,
  createEmptySlot,
  createNewGame,
  nextArrivalGap,
  spawnCustomer,
  syncSlotCount,
} from "../domain/simulation";
import {
  patienceDrainMultiplier,
  notebookLevel,
  rewardMultiplier,
  reputationMultiplier,
  staffScoreBonus,
  stationCount,
  stockCap,
  totalDailySalaries,
  wasteMultiplier,
  UPGRADE_BY_ID,
  upgradeCost,
  EMPLOYEE_BY_ID,
  employeeTrainingCost,
} from "../domain/upgrades";
import { unlockedAchievementIds, ACHIEVEMENT_BY_ID } from "../domain/achievements";
import { makeSeed, mulberry32, uid } from "../domain/rng";
import {
  exportSave,
  importSave,
  loadLocalSave,
  saveGameLocal,
  type SaveSlot,
} from "../services/saveService";
import { useSettingsStore } from "./settingsStore";
import { playSfx } from "../services/audio";
import {
  syncOrderToCloud,
  syncReportToCloud,
  syncSaveToCloud,
} from "../services/cloud";
import type { IconName } from "../sprites/icons";

export type ScreenName = "menu" | "newgame" | "gameplay" | "creative" | "challenge";
export type ToastTone = "info" | "success" | "error" | "reward" | "achievement";

export interface Toast {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
  icon?: IconName;
}

export interface ServeOutcome {
  record: ServedRecord;
  evaluation: DishEvaluation;
  reward: RewardResult;
  archetypeId: string;
  customerName: string;
}

export interface SaveStatus {
  state: "idle" | "saving" | "saved" | "error";
  at?: string;
  error?: string;
}

interface GameStore {
  progress: GameProgress | null;
  screen: ScreenName;
  paused: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  creditsOpen: boolean;
  loadOpen: boolean;
  eventIntroOpen: boolean;
  toasts: Toast[];
  lastServe: ServeOutcome | null;
  saveStatus: SaveStatus;
  lastAutosaveMs: number;
  uiModalDepth: number;

  startNewGame: (options: NewGameOptions) => void;
  continueGame: () => boolean;
  loadEnvelope: (envelope: SaveEnvelope) => boolean;
  loadSlot: (slot: SaveSlot) => boolean;
  importSaveText: (raw: string) => boolean;
  exportCurrentSave: () => string | null;
  saveNow: (silent?: boolean) => boolean;
  quitToMenu: () => void;

  goToScreen: (screen: ScreenName) => void;
  setPaused: (paused: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setCreditsOpen: (open: boolean) => void;
  setLoadOpen: (open: boolean) => void;
  dismissEventIntro: () => void;
  changeDifficulty: (difficulty: GameProgress["difficulty"]) => void;
  refreshGeneratedText: () => void;

  tick: (deltaSeconds: number) => void;

  selectCustomer: (customerId: string | null) => void;
  selectSlot: (slotId: string | null) => void;
  takeOrder: (customerId: string, preferredSlotId?: string) => void;
  addIngredient: (slotId: string, ingredientId: string) => void;
  addIngredientToActiveSlot: (ingredientId: string) => void;
  increaseIngredient: (slotId: string, ingredientId: string) => void;
  decreaseIngredient: (slotId: string, ingredientId: string) => void;
  removeIngredient: (slotId: string, ingredientId: string) => void;
  discardSlot: (slotId: string) => void;
  startCooking: (slotId: string) => void;
  serveDish: (slotId: string) => void;

  buyIngredient: (ingredientId: string, quantity: number) => boolean;
  purchaseUpgrade: (upgradeId: string) => void;
  hireEmployee: (employeeId: string) => void;
  trainEmployee: (employeeId: string) => void;

  closeDay: () => void;
  nextDay: () => void;

  pushModal: () => void;
  popModal: () => void;
  enqueueToasts: (toasts: Toast[]) => void;
  dismissToast: (id: string) => void;
  notify: (title: string, message?: string, tone?: ToastTone, icon?: IconName) => void;
  clearLastServe: () => void;
}

function makeToast(
  title: string,
  message?: string,
  tone: ToastTone = "info",
  icon?: IconName,
): Toast {
  return { id: uid("toast"), title, message, tone, icon };
}

function recipeFromSlot(slot: CookingSlot) {
  return slot.ingredients.map((item) => ({
    ingredientId: item.ingredientId,
    quantity: item.quantity,
    freshness: item.freshness,
  }));
}

function recipeFromSlotWithNames(slot: CookingSlot) {
  return slot.ingredients.map((item) => ({
    ...item,
    name: INGREDIENTS_BY_ID[item.ingredientId]?.name ?? item.ingredientId,
  }));
}

function mergeSlotIngredient(
  ingredients: SlotIngredient[],
  ingredientId: string,
  freshness: number,
): SlotIngredient[] {
  const existing = ingredients.find((item) => item.ingredientId === ingredientId);
  if (existing) {
    return ingredients.map((item) =>
      item.ingredientId === ingredientId
        ? {
            ...item,
            quantity: Math.min(GAME_CONFIG.maxQuantityPerIngredient, item.quantity + 1),
            freshness: Math.min(item.freshness, freshness),
          }
        : item,
    );
  }
  return [...ingredients, { ingredientId, quantity: 1, freshness }];
}

function activeSlotId(game: GameProgress): string | null {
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

export const useGameStore = create<GameStore>((set, get) => ({
  progress: null,
  screen: "menu",
  paused: false,
  settingsOpen: false,
  helpOpen: false,
  creditsOpen: false,
  loadOpen: false,
  eventIntroOpen: false,
  toasts: [],
  lastServe: null,
  saveStatus: { state: "idle" },
  lastAutosaveMs: 0,
  uiModalDepth: 0,

  startNewGame: (options) => {
    const progress = createNewGame(options);
    set({
      progress,
      screen: "gameplay",
      paused: false,
      eventIntroOpen: Boolean(progress.event),
      toasts: [],
      lastServe: null,
      saveStatus: { state: "idle" },
      lastAutosaveMs: Date.now(),
    });
    get().saveNow(true);
    playSfx("click");
  },

  continueGame: () => {
    const envelope = loadLocalSave("auto") ?? loadLocalSave("backup");
    if (!envelope) {
      get().notify(t("No save found"), t("Start a new restaurant to begin."), "error");
      return false;
    }
    return get().loadEnvelope(envelope);
  },

  loadEnvelope: (envelope) => {
    const game = envelope.game;
    const slots = syncSlotCount(game, stationCount(game));
    const nearOpening =
      slots.customers.length === 0 &&
      slots.timeMinute <= GAME_CONFIG.openMinute + 40 &&
      Boolean(slots.event);
    set({
      progress: slots,
      screen: "gameplay",
      paused: false,
      loadOpen: false,
      eventIntroOpen: nearOpening,
      toasts: [],
      lastServe: null,
      saveStatus: { state: "saved", at: envelope.savedAt },
      lastAutosaveMs: Date.now(),
    });
    get().enqueueToasts([
      makeToast(
        t("Welcome back"),
        t("{chef}, day {day} at {restaurant}.", {
          chef: game.chefName,
          day: game.day,
          restaurant: game.restaurantName,
        }),
        "success",
        "heart",
      ),
    ]);
    // Make generated prose match the active interface language, then persist
    // the loaded state immediately so a refresh cannot fall back to an older
    // local or cloud snapshot.
    get().refreshGeneratedText();
    get().saveNow(true);
    return true;
  },

  loadSlot: (slot) => {
    const envelope = loadLocalSave(slot);
    if (!envelope) {
      get().notify(t("That save is unavailable"), t("Try the other save slot."), "error");
      return false;
    }
    return get().loadEnvelope(envelope);
  },

  importSaveText: (raw) => {
    const result = importSave(raw);
    if (!result.envelope) {
      get().notify(t("Could not import save"), result.error ?? t("Unknown error."), "error");
      return false;
    }
    const loaded = get().loadEnvelope(result.envelope);
    if (loaded) {
      set({ loadOpen: false });
      get().saveNow(true);
    }
    return loaded;
  },

  exportCurrentSave: () => {
    const progress = get().progress;
    if (!progress) return null;
    return exportSave(progress);
  },

  saveNow: (silent = false) => {
    const progress = get().progress;
    if (!progress) return false;
    set({ saveStatus: { state: "saving" } });
    const result = saveGameLocal(progress);
    if (result.ok && result.savedAt) {
      set({
        progress: { ...progress, lastSavedAt: result.savedAt },
        saveStatus: { state: "saved", at: result.savedAt },
        lastAutosaveMs: Date.now(),
      });
      if (!silent) {
        get().enqueueToasts([
          makeToast(t("Game saved"), t("Your kitchen is safe and sound."), "success", "save"),
        ]);
      }
      if (useSettingsStore.getState().cloudSync) {
        void syncSaveToCloud({ ...progress, lastSavedAt: result.savedAt });
      }
      return true;
    }
    set({ saveStatus: { state: "error", error: result.error } });
    get().notify(
      t("Save failed"),
      result.error ?? t("Local storage may be full. Export a backup from settings."),
      "error",
      "save",
    );
    return false;
  },

  quitToMenu: () => {
    const progress = get().progress;
    if (progress) get().saveNow(true);
    set({
      screen: "menu",
      paused: false,
      settingsOpen: false,
      helpOpen: false,
      creditsOpen: false,
      loadOpen: false,
      eventIntroOpen: false,
      lastServe: null,
    });
    playSfx("click");
  },

  goToScreen: (screen) => {
    if (screen === "menu") {
      get().quitToMenu();
      return;
    }
    set({ screen, paused: false });
    playSfx("click");
  },

  setPaused: (paused) => set({ paused }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setHelpOpen: (open) => set({ helpOpen: open }),
  setCreditsOpen: (open) => set({ creditsOpen: open }),
  setLoadOpen: (open) => set({ loadOpen: open }),
  dismissEventIntro: () => {
    set({ eventIntroOpen: false });
    playSfx("click");
  },

  refreshGeneratedText: () => {
    const progress = get().progress;
    if (!progress) return;
    const customers = progress.customers.map((customer) => {
      const archetype = CUSTOMER_BY_ID[customer.archetypeId];
      if (!archetype) return customer;
      const rng = mulberry32(
        makeSeed(customer.id, getLanguage(), "generated-text"),
      );
      const relationship = progress.relationships[customer.archetypeId];
      return {
        ...customer,
        riddle: generateRiddle(customer.target, archetype, rng),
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
    set({ progress: { ...progress, customers } });
  },

  changeDifficulty: (difficulty) => {
    const progress = get().progress;
    useSettingsStore.getState().setGameplayDifficulty(difficulty);
    if (!progress) return;
    const updated = { ...progress, difficulty, updatedAt: new Date().toISOString() };
    set({ progress: updated });
    get().saveNow(true);
    get().notify(
      t("Difficulty changed"),
      t("This affects the patience of guests who arrive from now on."),
      "info",
      "gear",
    );
  },

  tick: (deltaSeconds) => {
    const state = get();
    const progress = state.progress;
    if (!progress) return;
    if (state.paused) {
      return;
    }
    if (
      state.eventIntroOpen ||
      state.settingsOpen ||
      state.helpOpen ||
      state.loadOpen ||
      state.creditsOpen ||
      state.uiModalDepth > 0 ||
      progress.pendingReport
    ) {
      return;
    }

    const speed = useSettingsStore.getState().gameSpeed;
    const delta = Math.min(1, Math.max(0, deltaSeconds)) * speed;
    if (delta <= 0) return;

    const nextTime = Math.min(
      GAME_CONFIG.closeMinute,
      progress.timeMinute + delta * GAME_CONFIG.minutesPerSecond,
    );

    let customers = progress.customers.map((customer) => ({ ...customer }));
    const slots = progress.slots.map((slot) => ({
      ...slot,
      ingredients: slot.ingredients.map((item) => ({ ...item })),
    }));
    let daily = { ...progress.daily };
    let stats = { ...progress.stats };
    let reputation = progress.reputation;
    const coins = progress.coins;
    let selectedCustomerId = progress.selectedCustomerId;
    let selectedSlotId = progress.selectedSlotId;
    let nextArrivalMinute = progress.nextArrivalMinute;
    const toasts: Toast[] = [];
    const sounds: Array<Parameters<typeof playSfx>[0]> = [];
    let waste = 0;

    const clearSlotForVisit = (visitId: string) => {
      const index = slots.findIndex((slot) => slot.visitId === visitId);
      if (index < 0) return null;
      const slot = slots[index];
      const rawWastedQty =
        slot.phase === "assembling"
          ? 0
          : slot.ingredients.reduce((sum, item) => sum + item.quantity, 0);
      const wastedQty =
        rawWastedQty > 0
          ? Math.ceil(rawWastedQty * wasteMultiplier(progress))
          : 0;
      waste += wastedQty;
      const ids = slot.ingredients.map((item) => item.ingredientId);
      slots[index] = createEmptySlot(slot.index);
      if (selectedSlotId === slot.id) selectedSlotId = null;
      return { wastedQty, ids };
    };

    const leavingIds = new Set<string>();

    for (const customer of customers) {
      if (customer.state === "waiting") {
        customer.patience = Math.max(
          0,
          customer.patience - delta * patienceDrainMultiplier(progress),
        );
        if (customer.patience / customer.maxPatience <= 0.3 && customer.mood === "neutral") {
          customer.mood = "sad";
        }
        if (customer.patience <= 0) {
          const archetype = CUSTOMER_BY_ID[customer.archetypeId];
          customer.state = "leaving";
          customer.mood = "angry";
          customer.leavingAtMinute = nextTime + GAME_CONFIG.leavingMinutes;
          customer.reaction =
            "I have waited long enough. I will find somewhere else to eat.";
          customer.reactionGrade = "terrible";
          const slotInfo = clearSlotForVisit(customer.id);
          if (slotInfo && slotInfo.wastedQty > 0) {
            toasts.push(
              makeToast(
                t("Order abandoned"),
                t("{count} ingredients were wasted.", { count: slotInfo.wastedQty }),
                "error",
                "trash",
              ),
            );
          }
          const deltaRep = reputationPenaltyForLostCustomer();
          const beforeRep = reputation;
          reputation = Math.max(0, reputation + deltaRep);
          daily.reputationChange += reputation - beforeRep;
          daily.failed += 1;
          stats.failed += 1;
          if (selectedCustomerId === customer.id) selectedCustomerId = null;
          toasts.push(
            makeToast(
              t("{name} left", { name: archetype?.name ?? t("A guest") }),
              t("Their patience ran out. Reputation −4."),
              "error",
              "clock",
            ),
          );
          sounds.push("error");
        }
      } else if (customer.state === "eating") {
        if (
          customer.leavingAtMinute !== undefined &&
          nextTime >= customer.leavingAtMinute
        ) {
          customer.state = "leaving";
          customer.leavingAtMinute = nextTime + GAME_CONFIG.leavingMinutes;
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
      slot.cookElapsed = Math.min(
        slot.cookDuration,
        slot.cookElapsed + delta,
      );
      if (slot.cookElapsed >= slot.cookDuration) {
        slot.phase = "ready";
        slot.readyAtMinute = nextTime;
        slot.lastAction = "ready";
        const visit = customers.find((customer) => customer.id === slot.visitId);
        const archetype = visit ? CUSTOMER_BY_ID[visit.archetypeId] : null;
        toasts.push(
          makeToast(
            t("Dish ready"),
            t("{name}'s dish is ready to serve.", {
              name: archetype?.name ?? t("A guest"),
            }),
            "success",
            "bell",
          ),
        );
        sounds.push("ready");
      }
    }

    const shouldClose =
      nextTime >= GAME_CONFIG.closeMinute && !progress.pendingReport;

    if (
      !shouldClose &&
      nextTime >= nextArrivalMinute &&
      nextTime < GAME_CONFIG.lastSeatingMinute
    ) {
      const spawnRng = mulberry32(
        makeSeed(progress.seed, progress.day, Math.floor(nextTime * 4), "spawn"),
      );
      const temp: GameProgress = {
        ...progress,
        timeMinute: nextTime,
        customers,
        slots,
        daily,
        stats,
        reputation,
        coins,
        selectedCustomerId,
        selectedSlotId,
        nextArrivalMinute,
      };
      const spawned = spawnCustomer(temp);
      if (spawned.visit) {
        customers = spawned.game.customers;
        daily = spawned.game.daily;
        stats = spawned.game.stats;
        selectedCustomerId = spawned.game.selectedCustomerId;
        nextArrivalMinute = nextTime + nextArrivalGap(spawned.game, spawnRng);
        const archetype = CUSTOMER_BY_ID[spawned.visit.archetypeId];
        if (archetype?.special) {
          toasts.push(
            makeToast(
              t("{name} has arrived", { name: archetype.name }),
              archetype.title,
              "info",
              archetype.sprite === "chef" ? "pot" : "star",
            ),
          );
        }
        sounds.push("customer");
      } else {
        nextArrivalMinute = nextTime + 10;
      }
    }

    if (waste > 0) {
      daily.waste += waste;
      stats.waste += waste;
    }
    if (reputation < 0) reputation = 0;

    const updated: GameProgress = {
      ...progress,
      timeMinute: nextTime,
      coins,
      reputation,
      stars: starsForReputation(reputation),
      customers,
      slots,
      daily,
      stats,
      selectedCustomerId,
      selectedSlotId,
      nextArrivalMinute,
      updatedAt: new Date().toISOString(),
    };

    set({ progress: updated });
    if (toasts.length > 0) get().enqueueToasts(toasts);
    for (const sound of sounds) playSfx(sound);

    if (shouldClose) {
      get().closeDay();
      return;
    }

    const autoSave = useSettingsStore.getState().autoSave;
    if (autoSave && Date.now() - state.lastAutosaveMs >= GAME_CONFIG.autoSaveIntervalMs) {
      get().saveNow(true);
    }
  },

  selectCustomer: (customerId) => {
    const progress = get().progress;
    if (!progress) return;
    if (customerId === null) {
      set({ progress: { ...progress, selectedCustomerId: null } });
      return;
    }
    if (!progress.customers.some((customer) => customer.id === customerId)) return;
    set({ progress: { ...progress, selectedCustomerId: customerId } });
    playSfx("click");
  },

  selectSlot: (slotId) => {
    const progress = get().progress;
    if (!progress) return;
    const slot = progress.slots.find((entry) => entry.id === slotId);
    set({
      progress: {
        ...progress,
        selectedSlotId: slotId,
        selectedCustomerId: slot?.visitId ?? progress.selectedCustomerId,
      },
    });
    playSfx("click");
  },

  takeOrder: (customerId, preferredSlotId) => {
    const progress = get().progress;
    if (!progress) return;
    const customer = progress.customers.find((entry) => entry.id === customerId);
    if (!customer || customer.state !== "waiting") return;
    const existing = progress.slots.find((slot) => slot.visitId === customerId);
    if (existing) {
      set({
        progress: {
          ...progress,
          selectedSlotId: existing.id,
          selectedCustomerId: customerId,
        },
      });
      return;
    }
    const preferred = preferredSlotId
      ? progress.slots.find((slot) => slot.id === preferredSlotId && slot.visitId === null)
      : undefined;
    const available = preferred ?? progress.slots.find((slot) => slot.visitId === null);
    if (!available) {
      get().notify(t("All stations are busy"), t("Finish or discard a dish first."), "error", "station");
      playSfx("error");
      return;
    }
    const slots = progress.slots.map((slot) =>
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
    set({
      progress: {
        ...progress,
        slots,
        selectedCustomerId: customerId,
        selectedSlotId: available.id,
      },
    });
    playSfx("pop");
  },

  addIngredient: (slotId, ingredientId) => {
    const progress = get().progress;
    if (!progress) return;
    const slot = progress.slots.find((entry) => entry.id === slotId);
    if (!slot || !slot.visitId || slot.phase !== "assembling") return;
    const ingredient = INGREDIENTS_BY_ID[ingredientId];
    if (!ingredient) return;
    if (ingredient.unlockLevel > progress.level) {
      get().notify(t("Locked ingredient"), t("Raise your restaurant level to unlock this."), "error");
      return;
    }
    const existing = slot.ingredients.find((item) => item.ingredientId === ingredientId);
    if (!existing && slot.ingredients.length >= GAME_CONFIG.maxIngredientsPerDish) {
      get().notify(
        t("Too many flavors"),
        t("A dish can hold {count} ingredients.", { count: GAME_CONFIG.maxIngredientsPerDish }),
        "error",
        "flame",
      );
      playSfx("error");
      return;
    }
    if (existing && existing.quantity >= GAME_CONFIG.maxQuantityPerIngredient) {
      get().notify(
        t("That is plenty"),
        t("{ingredient} is already at maximum quantity.", { ingredient: ingredient.name }),
        "info",
      );
      return;
    }
    const stock = progress.inventory[ingredientId];
    if (!stock || stock.quantity <= 0) {
      get().notify(t("Out of stock"), t("Buy more {ingredient} in the market.", { ingredient: ingredient.name }), "error", "cart");
      playSfx("error");
      return;
    }
    const slots = progress.slots.map((entry) =>
      entry.id === slotId
        ? {
            ...entry,
            ingredients: mergeSlotIngredient(
              entry.ingredients,
              ingredientId,
              stock.freshness,
            ),
          }
        : entry,
    );
    set({
      progress: {
        ...progress,
        slots,
        selectedSlotId: slotId,
        selectedCustomerId: slot.visitId,
      },
    });
    playSfx("pop");
  },

  addIngredientToActiveSlot: (ingredientId) => {
    const progress = get().progress;
    if (!progress) return;
    const slotId = activeSlotId(progress);
    if (!slotId) {
      get().notify(
        t("Pick a station first"),
        t("Choose a waiting guest to start an order, then add ingredients."),
        "info",
        "station",
      );
      playSfx("error");
      return;
    }
    get().addIngredient(slotId, ingredientId);
  },

  increaseIngredient: (slotId, ingredientId) => {
    get().addIngredient(slotId, ingredientId);
  },

  decreaseIngredient: (slotId, ingredientId) => {
    const progress = get().progress;
    if (!progress) return;
    const slots = progress.slots.map((slot) => {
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
    set({ progress: { ...progress, slots } });
    playSfx("remove");
  },

  removeIngredient: (slotId, ingredientId) => {
    const progress = get().progress;
    if (!progress) return;
    const slots = progress.slots.map((slot) =>
      slot.id === slotId
        ? {
            ...slot,
            ingredients: slot.ingredients.filter(
              (item) => item.ingredientId !== ingredientId,
            ),
          }
        : slot,
    );
    set({ progress: { ...progress, slots } });
    playSfx("remove");
  },

  discardSlot: (slotId) => {
    const progress = get().progress;
    if (!progress) return;
    const slot = progress.slots.find((entry) => entry.id === slotId);
    if (!slot) return;
    let daily = { ...progress.daily };
    let stats = { ...progress.stats };
    if (slot.phase !== "assembling") {
      const rawWaste = slot.ingredients.reduce((sum, item) => sum + item.quantity, 0);
      const waste = Math.ceil(rawWaste * wasteMultiplier(progress));
      daily = { ...daily, waste: daily.waste + waste };
      stats = { ...stats, waste: stats.waste + waste };
      if (waste > 0) {
        get().notify(
          t("Dish discarded"),
          t("{count} ingredients went to the compost bin.", { count: waste }),
          "error",
          "trash",
        );
      }
    }
    const slots = progress.slots.map((entry) =>
      entry.id === slotId ? createEmptySlot(entry.index) : entry,
    );
    set({
      progress: {
        ...progress,
        slots,
        daily,
        stats,
        selectedSlotId: null,
        updatedAt: new Date().toISOString(),
      },
    });
    playSfx("remove");
    get().saveNow(true);
  },

  startCooking: (slotId) => {
    const progress = get().progress;
    if (!progress) return;
    const slot = progress.slots.find((entry) => entry.id === slotId);
    if (!slot || slot.phase !== "assembling" || !slot.visitId) return;
    if (slot.ingredients.length === 0) {
      get().notify(t("Empty pot"), t("Add at least one ingredient first."), "error", "pot");
      playSfx("error");
      return;
    }
    const customer = progress.customers.find((entry) => entry.id === slot.visitId);
    if (!customer || customer.state !== "waiting") {
      get().notify(t("Too late"), t("That guest is no longer waiting."), "error", "clock");
      return;
    }
    const inventory = { ...progress.inventory };
    for (const item of slot.ingredients) {
      const stock = inventory[item.ingredientId];
      if (!stock || stock.quantity < item.quantity) {
        get().notify(
          t("Not enough stock"),
          t("There is not enough {ingredient}.", {
            ingredient: INGREDIENTS_BY_ID[item.ingredientId]?.name ?? t("ingredient"),
          }),
          "error",
          "cart",
        );
        return;
      }
    }
    for (const item of slot.ingredients) {
      const stock = inventory[item.ingredientId];
      inventory[item.ingredientId] = {
        ...stock,
        quantity: Math.max(0, stock.quantity - item.quantity),
      };
    }
    const totalQty = slot.ingredients.reduce((sum, item) => sum + item.quantity, 0);
    const stoveLevel = progress.upgrades.better_stove ?? 0;
    const duration = cookingDurationForSlots(
      slot.ingredients.length,
      totalQty,
      stoveLevel,
    );
    const recipe = recipeFromSlot(slot);
    const preview = evaluateDish(recipe, {
      archetype: CUSTOMER_BY_ID[customer.archetypeId],
      target: customer.target,
      patienceRemaining: customer.patience,
      patienceMax: customer.maxPatience,
      loyalty: progress.relationships[customer.archetypeId]?.loyalty ?? 0,
      event: progress.event,
      notebookLevel: notebookLevel(progress),
      difficultyTolerance: difficultyModifiers(progress.difficulty).tolerance,
      staffBonus: 0,
    });
    const slots = progress.slots.map((entry) =>
      entry.id === slotId
        ? {
            ...entry,
            phase: "cooking" as const,
            cookElapsed: 0,
            cookDuration: duration,
            quality: preview.calculation.quality,
            lastAction: "started" as const,
            readyAtMinute: null,
          }
        : entry,
    );
    const discovered = addDiscovered(
      progress,
      slot.ingredients.map((item) => item.ingredientId),
    );
    set({
      progress: {
        ...discovered.game,
        coins: progress.coins,
        inventory,
        slots,
        daily: {
          ...progress.daily,
          dishesCooked: progress.daily.dishesCooked + 1,
        },
        stats: {
          ...progress.stats,
          dishesCooked: progress.stats.dishesCooked + 1,
        },
        selectedSlotId: slotId,
        updatedAt: new Date().toISOString(),
      },
    });
    if (discovered.newlyDiscovered.length > 0) {
      get().enqueueToasts([
        makeToast(
          t("New flavor discovered"),
          discovered.newlyDiscovered
            .map((id) => INGREDIENTS_BY_ID[id]?.name)
            .filter(Boolean)
            .join(", "),
          "achievement",
          "sparkle",
        ),
      ]);
    }
    playSfx("startCook");
    get().saveNow(true);
  },

  serveDish: (slotId) => {
    const progress = get().progress;
    if (!progress) return;
    const slot = progress.slots.find((entry) => entry.id === slotId);
    if (!slot || slot.phase !== "ready" || !slot.visitId) return;
    const customer = progress.customers.find((entry) => entry.id === slot.visitId);
    if (!customer || customer.state !== "waiting") {
      get().notify(t("Nobody to serve"), t("That guest has already left."), "error");
      get().discardSlot(slotId);
      return;
    }
    const archetype = CUSTOMER_BY_ID[customer.archetypeId];
    if (!archetype) return;

    const recipe = recipeFromSlot(slot);
    const context = {
      archetype,
      target: customer.target,
      patienceRemaining: customer.patience,
      patienceMax: customer.maxPatience,
      loyalty: progress.relationships[archetype.id]?.loyalty ?? 0,
      event: progress.event,
      notebookLevel: notebookLevel(progress),
      difficultyTolerance: difficultyModifiers(progress.difficulty).tolerance,
      staffBonus: staffScoreBonus(progress),
    };
    const evaluation = evaluateDish(recipe, context);
    const reward = calculateOrderReward(recipe, evaluation, {
      archetype,
      event: progress.event,
      rewardMultiplier: rewardMultiplier(progress),
      difficultyReward: difficultyModifiers(progress.difficulty).reward,
      patienceRemaining: customer.patience,
      patienceMax: customer.maxPatience,
      seasonalIngredientIds: progress.seasonal,
    });

    const ingredients = recipeFromSlotWithNames(slot);
    const dishName = generateDishNameFromIngredients(
      ingredients.map((item) => item.name),
    );
    const timeTakenMinutes = Math.max(
      0,
      Math.round(progress.timeMinute - customer.seatedAtMinute),
    );
    const record: ServedRecord = {
      id: uid("served"),
      day: progress.day,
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
      sustainable: evaluation.calculation.sustainableCount >= 2,
      servedAtMinute: progress.timeMinute,
    };

    const repDelta = reputationForGrade(
      evaluation.grade,
      archetype,
      reputationMultiplier(progress),
    );
    const beforeRep = progress.reputation;
    const newRep = Math.max(0, beforeRep + repDelta);
    const actualRepDelta = newRep - beforeRep;

    const patienceRatio =
      customer.maxPatience > 0 ? customer.patience / customer.maxPatience : 0;
    const special = archetype.id === "critic_vivienne";
    const fastServe = patienceRatio >= 0.8;

    const daily = {
      ...progress.daily,
      revenue: progress.daily.revenue + reward.coins,
      tips: progress.daily.tips + reward.tip,
      served: progress.daily.served + 1,
      perfect: progress.daily.perfect + (evaluation.grade === "perfect" ? 1 : 0),
      satisfactionSum: progress.daily.satisfactionSum + evaluation.score,
      satisfactionCount: progress.daily.satisfactionCount + 1,
      returningServed:
        progress.daily.returningServed + (customer.returning ? 1 : 0),
      criticsServed: progress.daily.criticsServed + (special ? 1 : 0),
      fastServes: progress.daily.fastServes + (fastServe ? 1 : 0),
      maxSynergies: Math.max(
        progress.daily.maxSynergies,
        evaluation.calculation.synergies.length,
      ),
      totalCoinsEarned: progress.daily.totalCoinsEarned + reward.coins,
      reputationChange: progress.daily.reputationChange + actualRepDelta,
    };
    const stats = {
      ...progress.stats,
      served: progress.stats.served + 1,
      perfect: progress.stats.perfect + (evaluation.grade === "perfect" ? 1 : 0),
      satisfactionSum: progress.stats.satisfactionSum + evaluation.score,
      satisfactionCount: progress.stats.satisfactionCount + 1,
      returningServed:
        progress.stats.returningServed + (customer.returning ? 1 : 0),
      criticsServed: progress.stats.criticsServed + (special ? 1 : 0),
      fastServes: progress.stats.fastServes + (fastServe ? 1 : 0),
      maxSynergies: Math.max(
        progress.stats.maxSynergies,
        evaluation.calculation.synergies.length,
      ),
      totalCoinsEarned: progress.stats.totalCoinsEarned + reward.coins,
      mysteryGreat:
        progress.stats.mysteryGreat +
        (archetype.id === "mystery_veil" && evaluation.score >= 80 ? 1 : 0),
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
    const customers = progress.customers.map((entry) =>
      entry.id === customer.id
        ? {
            ...entry,
            state: rejected ? ("leaving" as const) : ("eating" as const),
            mood,
            reaction: evaluation.customerReaction,
            reactionGrade: evaluation.grade,
            servedRecordId: record.id,
            leavingAtMinute:
              progress.timeMinute +
              (rejected ? GAME_CONFIG.leavingMinutes : GAME_CONFIG.eatingMinutes),
          }
        : entry,
    );

    const slots = progress.slots.map((entry) =>
      entry.id === slotId ? createEmptySlot(entry.index) : entry,
    );
    const dishNameForRelationship = dishName;
    const relationships = {
      ...progress.relationships,
      [archetype.id]: {
        ...(progress.relationships[archetype.id] ?? {
          visits: 0,
          totalScore: 0,
          lastScore: 0,
          lastFeedback: "",
          lastDish: "",
          lastDay: 0,
          loyalty: 0,
        }),
        visits: (progress.relationships[archetype.id]?.visits ?? 0) + 1,
        totalScore:
          (progress.relationships[archetype.id]?.totalScore ?? 0) + evaluation.score,
        lastScore: evaluation.score,
        lastFeedback: evaluation.feedback,
        lastDish: dishNameForRelationship,
        lastDay: progress.day,
        loyalty: Math.max(
          0,
          Math.min(
            5,
            (progress.relationships[archetype.id]?.loyalty ?? 0) +
              (evaluation.score >= 95
                ? 2
                : evaluation.score >= 80
                  ? 1
                  : evaluation.score < 45
                    ? -2
                    : 0),
          ),
        ),
      },
    };

    let updated: GameProgress = {
      ...progress,
      coins: progress.coins + reward.coins,
      reputation: newRep,
      customers,
      slots,
      daily,
      stats,
      relationships,
      servedLog: [...progress.servedLog, record].slice(-250),
      selectedSlotId: null,
      selectedCustomerId: null,
      dailySpecialsServed:
        archetype.special && !progress.dailySpecialsServed.includes(archetype.id)
          ? [...progress.dailySpecialsServed, archetype.id]
          : progress.dailySpecialsServed,
      updatedAt: new Date().toISOString(),
    };

    const previousLevel = updated.level;
    const levelResult = applyLevelUnlocks(updated, previousLevel);
    updated = levelResult.game;
    updated.stars = starsForReputation(updated.reputation);

    const newAchievements = unlockedAchievementIds(updated).filter(
      (id) => !updated.achievements.includes(id),
    );
    if (newAchievements.length > 0) {
      updated = {
        ...updated,
        achievements: [...updated.achievements, ...newAchievements],
      };
    }

    set({
      progress: updated,
      lastServe: {
        record,
        evaluation,
        reward,
        archetypeId: archetype.id,
        customerName: archetype.name,
      },
    });

    const resultToasts: Toast[] = [];
    if (evaluation.grade === "perfect") {
      resultToasts.push(
        makeToast(
          t("Perfect dish! +{coins} coins", { coins: reward.coins }),
          t("{name} could not be happier.", { name: archetype.name }),
          "reward",
          "star",
        ),
      );
    } else if (reward.coins > 0) {
      resultToasts.push(
        makeToast(
          t("Served {name}", { name: archetype.name }),
          t("{score}/100 · +{coins} coins", {
            score: evaluation.score,
            coins: reward.coins,
          }),
          "success",
          "coin",
        ),
      );
    } else {
      resultToasts.push(
        makeToast(
          t("Dish rejected"),
          t("{name} could not eat it. No payment.", { name: archetype.name }),
          "error",
          "close",
        ),
      );
    }
    if (updated.level > previousLevel) {
      const unlockedNames = levelResult.unlockedIngredientIds
        .map((id) => INGREDIENTS_BY_ID[id]?.name)
        .filter(Boolean)
        .join(", ");
      resultToasts.push(
        makeToast(
          t("Level {level}: {title}", {
            level: updated.level,
            title: levelTitle(updated.level),
          }),
          unlockedNames
            ? t("New ingredients unlocked: {names}", { names: unlockedNames })
            : t("The neighborhood is starting to notice."),
          "achievement",
          "star",
        ),
      );
    }
    if (
      starsForReputation(newRep) > starsForReputation(progress.reputation)
    ) {
      resultToasts.push(
        makeToast(
          t("A new star!"),
          t("Your restaurant now has {stars} stars.", {
            stars: starsForReputation(newRep),
          }),
          "achievement",
          "star",
        ),
      );
    }
    for (const id of newAchievements) {
      const achievement = ACHIEVEMENT_BY_ID[id];
      if (achievement) {
        resultToasts.push(
          makeToast(
            t("Achievement: {name}", { name: achievement.name }),
            achievement.description,
            "achievement",
            achievement.icon,
          ),
        );
      }
    }
    get().enqueueToasts(resultToasts);
    if (newAchievements.length > 0) playSfx("achievement");
    else if (evaluation.grade === "perfect") playSfx("perfect");
    else if (rejected) playSfx("error");
    else playSfx("serve");
    if (reward.coins > 0) playSfx("coin");

    const recordId = record.id;
    window.setTimeout(() => {
      if (get().lastServe?.record.id === recordId) set({ lastServe: null });
    }, 9000);

    get().saveNow(true);
    if (useSettingsStore.getState().cloudSync) {
      void syncOrderToCloud(record);
    }
  },

  buyIngredient: (ingredientId, quantity) => {
    const progress = get().progress;
    if (!progress) return false;
    const ingredient = INGREDIENTS_BY_ID[ingredientId];
    if (!ingredient) return false;
    if (ingredient.unlockLevel > progress.level) {
      get().notify(
        t("Locked ingredient"),
        t("Reach level {level} to stock this.", { level: ingredient.unlockLevel }),
        "error",
      );
      return false;
    }
    const cap = stockCap(progress);
    const existing = progress.inventory[ingredientId] ?? {
      quantity: 0,
      freshness: 100,
    };
    if (existing.quantity >= cap) {
      get().notify(t("Pantry full"), t("{ingredient} is already fully stocked.", { ingredient: ingredient.name }), "info");
      return false;
    }
    const actualQuantity = Math.min(
      Math.max(1, Math.round(quantity)),
      cap - existing.quantity,
    );
    const cost = Math.round(
      ingredient.cost *
        actualQuantity *
        (actualQuantity >= 10 ? 0.9 : actualQuantity >= 5 ? 0.95 : 1),
    );
    if (progress.coins < cost) {
      get().notify(
        t("Not enough coins"),
        t("You need {cost} coins for that purchase.", { cost }),
        "error",
        "coin",
      );
      playSfx("error");
      return false;
    }
    const newQuantity = existing.quantity + actualQuantity;
    const newFreshness =
      (existing.freshness * existing.quantity + 100 * actualQuantity) / newQuantity;
    const inventory = {
      ...progress.inventory,
      [ingredientId]: {
        quantity: newQuantity,
        freshness: Math.round(newFreshness * 10) / 10,
      },
    };
    set({
      progress: {
        ...progress,
        inventory,
        coins: progress.coins - cost,
        daily: {
          ...progress.daily,
          ingredientExpenses: progress.daily.ingredientExpenses + cost,
          expenses: progress.daily.expenses + cost,
        },
        updatedAt: new Date().toISOString(),
      },
    });
    playSfx("coin");
    get().notify(
      t("Pantry restocked"),
      t("{quantity}× {ingredient} for {cost} coins.", {
        quantity: actualQuantity,
        ingredient: ingredient.name,
        cost,
      }),
      "success",
      "cart",
    );
    get().saveNow(true);
    return true;
  },

  purchaseUpgrade: (upgradeId) => {
    const progress = get().progress;
    if (!progress) return;
    const upgrade = UPGRADE_BY_ID[upgradeId];
    if (!upgrade) return;
    const current = progress.upgrades[upgradeId] ?? 0;
    if (current >= upgrade.maxLevel) {
      get().notify(t("Fully upgraded"), t("{upgrade} is already at max level.", { upgrade: upgrade.name }), "info");
      return;
    }
    if (progress.level < upgrade.prerequisiteLevel) {
      get().notify(
        t("Not available yet"),
        t("Reach restaurant level {level} to buy this.", { level: upgrade.prerequisiteLevel }),
        "error",
      );
      return;
    }
    const cost = upgradeCost(upgrade, current);
    if (progress.coins < cost) {
      get().notify(
        t("Not enough coins"),
        t("{upgrade} costs {cost} coins.", { upgrade: upgrade.name, cost }),
        "error",
        "coin",
      );
      playSfx("error");
      return;
    }
    let updated: GameProgress = {
      ...progress,
      coins: progress.coins - cost,
      upgrades: { ...progress.upgrades, [upgradeId]: current + 1 },
      updatedAt: new Date().toISOString(),
    };
    if (upgradeId === "extra_station") {
      updated = syncSlotCount(updated, stationCount(updated));
    }
    set({ progress: updated });
    playSfx("upgrade");
    get().notify(
      t("{upgrade} upgraded", { upgrade: upgrade.name }),
      upgrade.effectText,
      "reward",
      upgrade.icon,
    );
    get().saveNow(true);
  },

  hireEmployee: (employeeId) => {
    const progress = get().progress;
    if (!progress) return;
    const employee = EMPLOYEE_BY_ID[employeeId];
    if (!employee) return;
    if (progress.employees[employeeId]) {
      get().notify(t("Already hired"), t("{employee} is already on your team.", { employee: employee.name }), "info");
      return;
    }
    if (progress.level < employee.prerequisiteLevel) {
      get().notify(
        t("Not available yet"),
        t("Reach restaurant level {level} to hire a {role}.", {
          level: employee.prerequisiteLevel,
          role: employee.role,
        }),
        "error",
      );
      return;
    }
    if (progress.coins < employee.hireCost) {
      get().notify(
        t("Not enough coins"),
        t("{employee} asks for {cost} coins up front.", {
          employee: employee.name,
          cost: employee.hireCost,
        }),
        "error",
        "coin",
      );
      playSfx("error");
      return;
    }
    set({
      progress: {
        ...progress,
        coins: progress.coins - employee.hireCost,
        employees: {
          ...progress.employees,
          [employeeId]: { level: 1 },
        },
        updatedAt: new Date().toISOString(),
      },
    });
    playSfx("upgrade");
    get().notify(
      t("{employee} joined the team", { employee: employee.name }),
      employee.ability,
      "reward",
      "people",
    );
    get().saveNow(true);
  },

  trainEmployee: (employeeId) => {
    const progress = get().progress;
    if (!progress) return;
    const employee = EMPLOYEE_BY_ID[employeeId];
    const state = progress.employees[employeeId];
    if (!employee || !state) return;
    if (state.level >= employee.maxLevel) {
      get().notify(t("Fully trained"), t("{employee} has mastered their role.", { employee: employee.name }), "info");
      return;
    }
    const cost = employeeTrainingCost(employee, state.level);
    if (progress.coins < cost) {
      get().notify(
        t("Not enough coins"),
        t("Training {employee} costs {cost} coins.", { employee: employee.name, cost }),
        "error",
        "coin",
      );
      playSfx("error");
      return;
    }
    set({
      progress: {
        ...progress,
        coins: progress.coins - cost,
        employees: {
          ...progress.employees,
          [employeeId]: { level: state.level + 1 },
        },
        updatedAt: new Date().toISOString(),
      },
    });
    playSfx("upgrade");
    get().notify(
      t("{employee} trained", { employee: employee.name }),
      t("Now level {level}. {ability}", {
        level: state.level + 1,
        ability: employee.ability,
      }),
      "success",
      "people",
    );
    get().saveNow(true);
  },

  closeDay: () => {
    const state = get();
    const progress = state.progress;
    if (!progress || progress.pendingReport) return;
    const daily = { ...progress.daily };
    const stats = { ...progress.stats };
    let reputation = progress.reputation;
    let coins = progress.coins;

    const unserved = progress.customers.filter(
      (customer) => customer.state === "waiting",
    );
    if (unserved.length > 0) {
      daily.failed += unserved.length;
      stats.failed += unserved.length;
      const beforeRep = reputation;
      reputation = Math.max(
        0,
        reputation + unserved.length * reputationPenaltyForLostCustomer(),
      );
      daily.reputationChange += reputation - beforeRep;
    }

    let rawWaste = 0;
    const slots = progress.slots.map((slot) => {
      if (slot.phase !== "assembling" && slot.ingredients.length > 0) {
        rawWaste += slot.ingredients.reduce((sum, item) => sum + item.quantity, 0);
      }
      return createEmptySlot(slot.index);
    });
    const waste = rawWaste > 0 ? Math.ceil(rawWaste * wasteMultiplier(progress)) : 0;
    if (waste > 0) {
      daily.waste += waste;
      stats.waste += waste;
    }

    const salaries = totalDailySalaries(progress);
    coins = Math.max(0, coins - salaries);
    daily.salaries = salaries;
    daily.expenses = daily.ingredientExpenses + salaries;

    if (daily.served >= 5 && daily.waste === 0) {
      stats.cleanDays += 1;
    }

    const avgSatisfaction =
      daily.satisfactionCount > 0
        ? daily.satisfactionSum / daily.satisfactionCount
        : 0;
    const report = buildDailyReport({
      day: progress.day,
      daily,
      reputationBefore: reputation - daily.reputationChange,
      reputationAfter: reputation,
      eventTitle: progress.event?.title ?? t("Ordinary Service"),
      stars: starsForDay(avgSatisfaction, reputation),
    });

    let updated: GameProgress = {
      ...progress,
      coins,
      reputation,
      stars: starsForReputation(reputation),
      daily,
      stats,
      customers: [],
      slots,
      selectedCustomerId: null,
      selectedSlotId: null,
      pendingReport: report,
      reports: [...progress.reports, report].slice(-40),
      updatedAt: new Date().toISOString(),
    };

    const newAchievements = unlockedAchievementIds(updated).filter(
      (id) => !updated.achievements.includes(id),
    );
    if (newAchievements.length > 0) {
      updated = {
        ...updated,
        achievements: [...updated.achievements, ...newAchievements],
      };
    }

    set({ progress: updated, lastServe: null });
    playSfx("dayEnd");
    const toasts: Toast[] = [];
    if (newAchievements.length > 0) {
      for (const id of newAchievements) {
        const achievement = ACHIEVEMENT_BY_ID[id];
        if (achievement) {
          toasts.push(
            makeToast(
              t("Achievement: {name}", { name: achievement.name }),
              achievement.description,
              "achievement",
              achievement.icon,
            ),
          );
        }
      }
      playSfx("achievement");
    }
    if (unserved.length > 0) {
      toasts.push(
        makeToast(
          t("Guests turned away"),
          t("{count} waiting guests were not served before closing.", {
            count: unserved.length,
          }),
          "error",
          "clock",
        ),
      );
    }
    if (toasts.length > 0) get().enqueueToasts(toasts);
    get().saveNow(true);
    if (useSettingsStore.getState().cloudSync) {
      void syncReportToCloud(report);
    }
  },

  nextDay: () => {
    const state = get();
    const progress = state.progress;
    if (!progress || !progress.pendingReport) return;
    let next = beginNextDay(progress);
    next = syncSlotCount(next, stationCount(next));
    const newAchievements = unlockedAchievementIds(next).filter(
      (id) => !next.achievements.includes(id),
    );
    if (newAchievements.length > 0) {
      next = {
        ...next,
        achievements: [...next.achievements, ...newAchievements],
      };
    }
    set({
      progress: next,
      eventIntroOpen: Boolean(next.event),
      lastServe: null,
      paused: false,
    });
    const toasts: Toast[] = [];
    toasts.push(
      makeToast(
        t("Day {day} begins", { day: next.day }),
        next.event
          ? t(next.event.title)
          : t("The kitchen is warm and the door is open."),
        "info",
        next.event?.icon ?? "sun",
      ),
    );
    for (const id of newAchievements) {
      const achievement = ACHIEVEMENT_BY_ID[id];
      if (achievement) {
        toasts.push(
          makeToast(
            t("Achievement: {name}", { name: achievement.name }),
            achievement.description,
            "achievement",
            achievement.icon,
          ),
        );
      }
    }
    get().enqueueToasts(toasts);
    playSfx("click");
    get().saveNow(true);
  },

  pushModal: () =>
    set((state) => ({ uiModalDepth: state.uiModalDepth + 1 })),
  popModal: () =>
    set((state) => ({ uiModalDepth: Math.max(0, state.uiModalDepth - 1) })),

  enqueueToasts: (toasts) => {
    if (toasts.length === 0) return;
    set((state) => ({
      toasts: [...state.toasts, ...toasts].slice(-6),
    }));
    for (const toast of toasts) {
      window.setTimeout(
        () => get().dismissToast(toast.id),
        toast.tone === "achievement" ? 7200 : 5000,
      );
    }
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),

  notify: (title, message, tone = "info", icon) => {
    get().enqueueToasts([makeToast(title, message, tone, icon)]);
  },

  clearLastServe: () => set({ lastServe: null }),
}));
