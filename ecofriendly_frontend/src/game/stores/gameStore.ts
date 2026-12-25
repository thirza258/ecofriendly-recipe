import { create } from "zustand";
import type { GameProgress, NewGameOptions, SaveEnvelope } from "../domain/types";
import { OFFICIAL_RULES, compileRuleset } from "../domain/configuration/configResolver";
import type { GameRun, Ruleset } from "../domain/configuration/configTypes";
import { effectiveGameSpeed } from "../domain/config";
import { applyRulesToRun, createRun, type StartRunOptions, type RuleSource } from "../domain/runs";
import * as service from "../domain/service";
import type {
  Notice,
  NoticeTone,
  ServeOutcome,
  ServiceResult,
  ServiceSession,
  StoryAnswer,
} from "../domain/service";
import { createNewGame, syncSlotCount } from "../domain/simulation";
import { stationCount } from "../domain/upgrades";
import { uid } from "../domain/rng";
import { t } from "../i18n";
import {
  exportSave,
  importSave,
  loadLocalSave,
  saveGameLocal,
  type SaveSlot,
} from "../services/saveService";
import {
  exportRun,
  importRun,
  loadRun,
  saveRun,
  type RunFile,
  type RunVersion,
} from "../services/runSaveService";
import { useSettingsStore } from "./settingsStore";
import { playSfx } from "../services/audio";
import {
  syncOrderToCloud,
  syncReportToCloud,
  syncSaveToCloud,
} from "../services/cloud";
import { currentUsername } from "../services/identity";
import type { IconName } from "../sprites/icons";

export type { ServeOutcome } from "../domain/service";

export type ScreenName =
  | "menu"
  | "newgame"
  | "gameplay"
  | "creative"
  | "challenge"
  | "studio"
  | "scenarios"
  | "custom";
export type ToastTone = NoticeTone;

export interface Toast {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
  icon?: IconName;
}

export interface SaveStatus {
  state: "idle" | "saving" | "saved" | "error";
  at?: string;
  error?: string;
}

interface GameStore {
  progress: GameProgress | null;
  /**
   * Rules of the loaded game, always replaced together with `progress`.
   * The official rules whenever Story Mode or nothing is loaded.
   */
  rules: Ruleset;
  /** Set while a configured game is loaded. Such a game never touches Story saves. */
  run: GameRun | null;
  /** Username of the player whose Story restaurant is loaded, or null for a guest. */
  owner: string | null;
  /**
   * Another device has saved the account's restaurant since. Nothing is uploaded
   * until the player has chosen which one to keep (see accountStore).
   */
  cloudConflict: boolean;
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
  /** A configured game could not be saved on the way out, and the player has to decide. */
  leaveFailed: boolean;

  startNewGame: (options: NewGameOptions) => void;
  continueGame: () => boolean;
  loadEnvelope: (envelope: SaveEnvelope) => boolean;
  loadSlot: (slot: SaveSlot) => boolean;
  importSaveText: (raw: string) => boolean;
  exportCurrentSave: () => string | null;
  saveNow: (silent?: boolean) => boolean;
  /** Save and leave. `anyway` gives up a configured game that cannot be saved. */
  quitToMenu: (anyway?: boolean) => void;
  stayInGame: () => void;
  /** Let go of the Story restaurant without saving, because its save has been replaced. */
  forgetStory: () => void;

  startCustomGame: (options: StartRunOptions) => boolean;
  loadCustomGame: (slotId: string, version?: RunVersion) => boolean;
  /** Swap the rules of the running configured game for newer ones. */
  updateRunRules: (source: RuleSource) => boolean;
  /** Go on after a scenario has been decided. */
  keepPlaying: () => void;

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
  /** Let restaurant minutes pass at once, for turn-based and manual time. */
  passTime: (minutes: number) => void;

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
  sellIngredient: (ingredientId: string, quantity: number) => boolean;
  purchaseUpgrade: (upgradeId: string) => void;
  hireEmployee: (employeeId: string) => void;
  trainEmployee: (employeeId: string) => void;
  learnSkill: (nodeId: string) => void;

  /** `byHand` marks a day the player ended instead of the clock. */
  closeDay: (byHand?: boolean) => void;
  nextDay: () => void;

  /** Answer the star guest whose scene is on the screen. */
  answerStory: (answer: StoryAnswer) => void;
  finishStory: () => void;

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

const noticeToast = (notice: Notice): Toast =>
  makeToast(notice.title, notice.message, notice.tone, notice.icon);

export const useGameStore = create<GameStore>((set, get) => {
  const session = (): ServiceSession => {
    const { rules, run } = get();
    return run
      ? { rules, goals: run, stories: true }
      : { rules, stories: useSettingsStore.getState().storyScenes };
  };

  /**
   * Publish the result of a game action: state first, then messages, sounds,
   * and storage. Returns whether the action was accepted.
   */
  const commit = (result: ServiceResult): boolean => {
    const { progress, run, rules } = get();
    const changes: Partial<GameStore> = {};
    if (result.game !== progress) changes.progress = result.game;
    // Star guests give their verdict in a scene of their own.
    if (result.served && !result.game.stories?.open) changes.lastServe = result.served;
    if (result.report || result.newDay) changes.lastServe = null;
    if (result.newDay) {
      changes.paused = false;
      // A restaurant that never closes should not stop for the introduction.
      changes.eventIntroOpen =
        Boolean(result.game.event) && rules.params.time.closing !== "continuous";
    }
    if (Object.keys(changes).length > 0) set(changes);
    get().enqueueToasts(result.notices.map(noticeToast));
    for (const sound of result.sounds) playSfx(sound);
    if (result.save) get().saveNow(true);

    if (result.served) {
      const { record } = result.served;
      window.setTimeout(() => {
        if (get().lastServe?.record.id === record.id) set({ lastServe: null });
      }, 9000);
    }
    // Only Story Mode reports to the cloud. Configured games stay on this device.
    if (!run && useSettingsStore.getState().cloudSync) {
      if (result.served) void syncOrderToCloud(result.served.record);
      if (result.report) void syncReportToCloud(result.report);
    }
    return result.ok;
  };

  /** Run an action against the loaded game, if there is one. */
  const act = (
    action: (game: GameProgress, session: ServiceSession) => ServiceResult,
  ): boolean => {
    const { progress } = get();
    return progress ? commit(action(progress, session())) : false;
  };

  const welcomeBack = (game: GameProgress) =>
    makeToast(
      t("Welcome back"),
      t("{chef}, day {day} at {restaurant}.", {
        chef: game.chefName,
        day: game.day,
        restaurant: game.restaurantName,
      }),
      "success",
      "heart",
    );

  /** Store the game that is being played before another one takes its place. */
  const storeOpenGame = (): boolean => {
    const { progress, screen } = get();
    return !progress || screen !== "gameplay" || get().saveNow(true);
  };

  const openRunFile = (file: RunFile): boolean => {
    if (!storeOpenGame()) return false;
    const rules = compileRuleset(file.run.snapshot);
    const { game } = file;
    set({
      progress: game,
      rules,
      run: file.run,
      screen: "gameplay",
      paused: false,
      loadOpen: false,
      eventIntroOpen:
        Boolean(game.event) &&
        game.customers.length === 0 &&
        !game.pendingReport &&
        game.timeMinute <= rules.params.time.openMinute + 40 &&
        rules.params.time.closing !== "continuous",
      toasts: [],
      lastServe: null,
      saveStatus: { state: "saved", at: file.savedAt },
      lastAutosaveMs: Date.now(),
    });
    get().enqueueToasts([welcomeBack(game)]);
    get().refreshGeneratedText();
    get().saveNow(true);
    return true;
  };

  return {
    progress: null,
    rules: OFFICIAL_RULES,
    run: null,
    owner: null,
    cloudConflict: false,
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
    leaveFailed: false,

    startNewGame: (options) => {
      const progress = createNewGame(options, OFFICIAL_RULES);
      set({
        progress,
        rules: OFFICIAL_RULES,
        run: null,
        owner: currentUsername(),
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
      if (get().run && !storeOpenGame()) return false;
      const game = envelope.game;
      const slots = syncSlotCount(game, stationCount(game, OFFICIAL_RULES));
      const nearOpening =
        slots.customers.length === 0 &&
        slots.timeMinute <= OFFICIAL_RULES.params.time.openMinute + 40 &&
        Boolean(slots.event);
      set({
        progress: slots,
        rules: OFFICIAL_RULES,
        run: null,
        owner: currentUsername(),
        screen: "gameplay",
        paused: false,
        loadOpen: false,
        eventIntroOpen: nearOpening,
        toasts: [],
        lastServe: null,
        saveStatus: { state: "saved", at: envelope.savedAt },
        lastAutosaveMs: Date.now(),
      });
      get().enqueueToasts([welcomeBack(game)]);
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
      const custom = importRun(raw);
      if (custom) {
        if (custom.ok) return openRunFile(custom.file);
        get().notify(t("Could not import save"), custom.error, "error");
        return false;
      }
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
      const { progress, run } = get();
      if (!progress) return null;
      return run ? exportRun(run, progress) : exportSave(progress);
    },

    saveNow: (silent = false) => {
      const { progress, run, owner } = get();
      if (!progress) return false;
      // Somebody signed in or out in another tab, and the save belongs to them now.
      if (!run && owner !== currentUsername()) {
        get().forgetStory();
        return false;
      }
      set({ saveStatus: { state: "saving" } });
      const result = run ? saveRun(run, progress) : saveGameLocal(progress);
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
        if (!run && useSettingsStore.getState().cloudSync && !get().cloudConflict) {
          void syncSaveToCloud({ ...progress, lastSavedAt: result.savedAt }).then((uploaded) => {
            if (uploaded === "conflict") set({ cloudConflict: true });
          });
        }
        return true;
      }
      // The next automatic attempt waits for its turn instead of following at once.
      set({ saveStatus: { state: "error", error: result.error }, lastAutosaveMs: Date.now() });
      get().notify(
        t("Save failed"),
        result.error ?? t("Local storage may be full. Export a backup from settings."),
        "error",
        "save",
      );
      return false;
    },

    quitToMenu: (anyway = false) => {
      const { progress, run } = get();
      const saved = !progress || get().saveNow(true);
      if (run && !saved && !anyway) {
        set({ leaveFailed: true });
        return;
      }
      set({
        screen: "menu",
        leaveFailed: false,
        paused: false,
        settingsOpen: false,
        helpOpen: false,
        creditsOpen: false,
        loadOpen: false,
        eventIntroOpen: false,
        lastServe: null,
        // Nothing of a configured game stays behind for the other modes.
        ...(run ? { progress: null, run: null, rules: OFFICIAL_RULES } : {}),
      });
      playSfx("click");
    },

    stayInGame: () => set({ leaveFailed: false }),

    forgetStory: () => {
      if (get().run) return;
      set((state) => ({
        progress: null,
        lastServe: null,
        saveStatus: { state: "idle" },
        ...(state.screen === "gameplay"
          ? { screen: "menu", paused: false, settingsOpen: false, helpOpen: false, loadOpen: false, eventIntroOpen: false }
          : {}),
      }));
    },

    startCustomGame: (options) => {
      const { run, game, notices } = createRun(options);
      const rules = compileRuleset(run.snapshot);
      const saved = saveRun(run, game);
      if (!saved.ok) {
        get().notify(t("Could not start the game"), saved.error, "error", "save");
        return false;
      }
      set({
        progress: game,
        rules,
        run,
        screen: "gameplay",
        paused: false,
        eventIntroOpen: Boolean(game.event) && rules.params.time.closing !== "continuous",
        toasts: [],
        lastServe: null,
        saveStatus: { state: "saved", at: saved.savedAt },
        lastAutosaveMs: Date.now(),
      });
      get().enqueueToasts(notices.map(noticeToast));
      playSfx("click");
      return true;
    },

    loadCustomGame: (slotId, version = "latest") => {
      const loaded = loadRun(slotId, version);
      if (!loaded.ok) {
        get().notify(t("That save is unavailable"), loaded.error, "error", "save");
        return false;
      }
      return openRunFile(loaded.file);
    },

    updateRunRules: (source) => {
      const { run, progress } = get();
      if (!run || !progress) return false;
      const next = applyRulesToRun(run, progress, source);
      set({ run: next.run, progress: next.game, rules: compileRuleset(next.run.snapshot) });
      get().saveNow(true);
      get().notify(
        t("Rules updated"),
        t("This game now follows {name}.", { name: next.run.profileName }),
        "success",
        "gear",
      );
      return true;
    },

    keepPlaying: () => {
      const { progress } = get();
      if (!progress?.ext || service.isRunOpen(progress)) return;
      set({ progress: { ...progress, ext: { ...progress.ext, outcome: "endless" } } });
      get().saveNow(true);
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
      const { progress, rules } = get();
      if (progress) set({ progress: service.retellGuests(progress, rules) });
    },

    changeDifficulty: (difficulty) => {
      const { progress, run } = get();
      // A configured game takes its difficulty from its own rules.
      if (run) return;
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
      const { progress, rules } = state;
      if (!progress || state.paused) return;
      if (
        state.eventIntroOpen ||
        state.settingsOpen ||
        state.helpOpen ||
        state.loadOpen ||
        state.creditsOpen ||
        state.uiModalDepth > 0 ||
        progress.pendingReport ||
        progress.stories?.open ||
        !service.isRunOpen(progress)
      ) {
        return;
      }

      const { gameSpeed, autoSave } = useSettingsStore.getState();
      const { time } = rules.params;
      const delta =
        Math.min(1, Math.max(0, deltaSeconds)) *
        effectiveGameSpeed(gameSpeed, rules) *
        service.flowRate(rules);
      if (delta <= 0) return;

      const result = service.advanceService(progress, session(), delta);
      commit(result);
      if (result.report) return;
      if (autoSave && Date.now() - state.lastAutosaveMs >= time.autosaveSeconds * 1000) {
        get().saveNow(true);
      }
    },

    passTime: (minutes) => {
      if (!get().run) return;
      act((game, current) => service.advanceMinutes(game, current, minutes));
      get().saveNow(true);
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
      act((game, current) => service.takeOrder(game, current, customerId, preferredSlotId));
    },

    addIngredient: (slotId, ingredientId) => {
      act((game, current) => service.addIngredient(game, current, slotId, ingredientId));
    },

    addIngredientToActiveSlot: (ingredientId) => {
      const progress = get().progress;
      if (!progress) return;
      const slotId = service.activeSlotId(progress);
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
      act((game) => service.decreaseIngredient(game, slotId, ingredientId));
    },

    removeIngredient: (slotId, ingredientId) => {
      act((game) => service.removeIngredient(game, slotId, ingredientId));
    },

    discardSlot: (slotId) => {
      act((game, current) => service.discardSlot(game, current, slotId));
    },

    startCooking: (slotId) => {
      act((game, current) => service.startCooking(game, current, slotId));
    },

    serveDish: (slotId) => {
      act((game, current) => service.serveDish(game, current, slotId));
    },

    buyIngredient: (ingredientId, quantity) =>
      act((game, current) => service.buyIngredient(game, current, ingredientId, quantity)),

    sellIngredient: (ingredientId, quantity) =>
      act((game, current) => service.sellIngredient(game, current, ingredientId, quantity)),

    purchaseUpgrade: (upgradeId) => {
      act((game, current) => service.purchaseUpgrade(game, current, upgradeId));
    },

    hireEmployee: (employeeId) => {
      act((game, current) => service.hireEmployee(game, current, employeeId));
    },

    trainEmployee: (employeeId) => {
      act((game, current) => service.trainEmployee(game, current, employeeId));
    },

    learnSkill: (nodeId) => {
      act((game, current) => service.learnSkill(game, current, nodeId));
    },

    closeDay: (byHand = false) => {
      act((game, current) => service.closeDay(game, current, byHand));
    },

    nextDay: () => {
      act((game, current) => service.startNextDay(game, current));
    },

    answerStory: (answer) => {
      act((game, current) => service.answerStory(game, current, answer));
    },

    finishStory: () => {
      act(service.finishStory);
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
  };
});
