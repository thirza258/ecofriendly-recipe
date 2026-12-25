/**
 * Signing up, signing in, and one restaurant on several devices.
 *
 * An account is a username and nothing else. It holds the Story Mode
 * restaurant; custom games and profiles stay in the browser. When the account
 * and this device do not agree, the player decides, unless the account just
 * went on from what is here. The restaurant they do not choose is kept as the
 * account's backup.
 */
import { create } from "zustand";
import { readStoryProgress } from "../domain/progressReader";
import type { SaveEnvelope } from "../domain/types";
import { t } from "../i18n";
import {
  ApiError,
  CLOUD_ENABLED,
  fetchCloudSave,
  fetchUsername,
  signIn,
  signUp,
  storeCloudBackup,
  syncSaveToCloud,
  type CloudSaveResponse,
  type UploadResult,
} from "../services/cloud";
import {
  becomeGuest,
  currentUsername,
  enterAccount,
  getAccount,
  getPlayerToken,
  installAccountSave,
  leaveAccount,
  namePlayer,
  normalizeUsername,
  readSyncCode,
  type AccountSave,
  type SharedSave,
} from "../services/identity";
import { loadLocalSave, repairGame } from "../services/saveService";
import { useGameStore } from "./gameStore";
import { useSettingsStore } from "./settingsStore";

export type AccountProblem =
  | "invalid"
  | "taken"
  | "unknown"
  | "limit"
  | "offline"
  | "storage"
  | "damaged"
  | "unsaved"
  | "code"
  | "empty";

/** Two restaurants for one account. */
export interface SaveChoice {
  here: SaveEnvelope;
  account: AccountSave;
  /** The account's save as the server sent it. */
  original: CloudSaveResponse;
}

interface AccountStore {
  /** Null for a guest. */
  username: string | null;
  /** The guest before had cloud sync switched off. */
  syncWasOff: boolean;
  /** Grows when something other than playing has replaced the Story save of this device. */
  changes: number;
  dialogOpen: boolean;
  busy: boolean;
  problem: AccountProblem | null;
  choice: SaveChoice | null;

  setDialogOpen: (open: boolean) => void;
  clearProblem: () => void;
  signUp: (username: string) => Promise<boolean>;
  signIn: (username: string) => Promise<boolean>;
  signOut: () => Promise<boolean>;
  /** Load the restaurant behind a sync code. */
  openSyncCode: (text: string) => Promise<boolean>;
  /** Fetch what other devices have saved, or upload what the account does not have yet. */
  check: () => Promise<void>;
  keep: (which: "here" | "account") => Promise<boolean>;
  decideLater: () => void;
  /** Go on with the account's backup. The current restaurant takes its place. */
  openBackup: (backup: AccountSave) => Promise<boolean>;
  /** Another tab has saved, or somebody signed in or out there. */
  refresh: () => void;
}

const USERNAME_RE = /^[a-z0-9_-]{3,20}$/;

const PROBLEM_BY_CODE: Record<string, AccountProblem> = {
  invalid_username: "invalid",
  username_taken: "taken",
  unknown_username: "unknown",
};

function problemOf(error: unknown): AccountProblem {
  if (!(error instanceof ApiError)) return "offline";
  return error.status === 429 ? "limit" : (PROBLEM_BY_CODE[error.code] ?? "offline");
}

const onMenu = () => useGameStore.getState().screen === "menu";
const playsStory = () => {
  const { screen, progress, run } = useGameStore.getState();
  return screen === "gameplay" && progress !== null && run === null;
};

function whoPlays(): Pick<AccountStore, "username" | "syncWasOff"> {
  const { username = null, syncWasOff = false } = getAccount() ?? {};
  return { username, syncWasOff };
}

const syncIsOff = () => !useSettingsStore.getState().cloudSync;
const setSync = (on: boolean) => {
  if (syncIsOff() === on) useSettingsStore.getState().toggleCloudSync();
};

/** Nobody has signed in or out in another tab while the server was asked. */
const isGuest = (token: string | null) => getAccount() === null && getPlayerToken() === token;

/** The restaurant on this device, as it is right now. */
function localSave(): SaveEnvelope | null {
  if (playsStory()) useGameStore.getState().saveNow(true);
  return loadLocalSave("auto") ?? loadLocalSave("backup");
}

/** A username is all it takes to write into an account, so nothing in there is trusted. */
function readAccountSave(answer: CloudSaveResponse): AccountSave | null {
  const repaired = repairGame(answer.game);
  const game = repaired && readStoryProgress(repaired);
  return game && { checksum: answer.checksum, envelope: { version: game.version, savedAt: answer.saved_at, game } };
}

export async function fetchAccountBackup(): Promise<AccountSave | null> {
  const answer = await fetchCloudSave("backup");
  return answer && readAccountSave(answer);
}

const upload = ({ game, savedAt }: SaveEnvelope, base?: string) => syncSaveToCloud({ ...game, lastSavedAt: savedAt }, base);

/** Put this device's restaurant in the place of the account's, which becomes the backup. */
async function replaceAccountSave(here: SaveEnvelope, original: CloudSaveResponse): Promise<UploadResult> {
  await storeCloudBackup(original.version, original.game);
  return upload(here, original.checksum);
}

/** Make sure that the server knows the account, and introduce it again if it does not. */
async function confirmAccount(username: string): Promise<boolean> {
  return (await fetchUsername()) === username || (await signUp(username)).username === username;
}

/** Whether another device just went on from what is on this one, so that taking it over loses nothing. */
function wentOn(there: SaveEnvelope, here: SaveEnvelope, shared: SharedSave | null): boolean {
  const { game } = here;
  // The clock also runs while nothing happens, for example until the browser closes.
  const uploaded =
    shared !== null &&
    (here.savedAt === shared.savedAt ||
      (game.day === shared.day && game.stats.served === shared.served && game.coins === shared.coins));
  const later = there.game.day - game.day || there.game.timeMinute - game.timeMinute;
  return uploaded && there.game.id === game.id && later >= 0;
}

export const useAccountStore = create<AccountStore>((set, get) => {
  const attempt = async (work: () => Promise<AccountProblem | null>): Promise<boolean> => {
    if (get().busy) return false;
    set({ busy: true, problem: null });
    const problem = await work().catch(problemOf);
    set({ busy: false, problem });
    return problem === null;
  };

  const attemptWith = (text: string, work: (name: string) => Promise<AccountProblem | null>) => {
    const name = normalizeUsername(text);
    return attempt(async () => (USERNAME_RE.test(name) ? work(name) : "invalid"));
  };

  /** The Story save of this device, or its owner, is another one now. */
  const storyReplaced = () => {
    useGameStore.getState().forgetStory();
    useGameStore.setState({ cloudConflict: false });
    const before = get();
    const now = whoPlays();
    // An account is of no use without uploads. A guest who had switched them off gets that back.
    if (now.username === null) {
      if (before.syncWasOff) setSync(false);
    } else if (now.username !== before.username) setSync(true);
    set({ ...now, changes: before.changes + 1 });
  };

  /** The player has this name now. The restaurant stays, even while it is played. */
  const become = (username: string): boolean => {
    if (!namePlayer(username, syncIsOff()).ok) return false;
    useGameStore.setState({ owner: username });
    setSync(true);
    set(whoPlays());
    return true;
  };

  const notify = (title: string, message?: string) => useGameStore.getState().notify(title, message, "success", "user");

  /** The restaurant on this device is the account's from now on. */
  const settleIn = (username: string, asked: string) => {
    const here = localSave();
    if (here) void upload(here);
    notify(
      t("Welcome, {name}", { name: username }),
      username === asked
        ? t("Sign in with this name on any device to continue there.")
        : t("This restaurant already had a username: “{name}”.", { name: username }),
    );
  };

  const readyFor = ({ game }: SaveEnvelope) =>
    t("{restaurant} is ready for day {day}.", { restaurant: game.restaurantName, day: game.day });

  /** Bring the account and this device together again. */
  const reconcile = async (): Promise<void> => {
    const token = getPlayerToken();
    const { screen } = useGameStore.getState();
    const [answer, known] = await Promise.all([fetchCloudSave(), fetchUsername()]).catch(() => [undefined, null]);
    // Offline, or something has changed while the server was asked.
    if (answer === undefined || getPlayerToken() !== token) return;
    if (useGameStore.getState().screen !== screen || get().choice) return;
    // A guest gets a username in another browser that has the same sync code.
    const username = known ?? currentUsername();
    if (!username || (username !== currentUsername() && !become(username))) return;
    // The server has lost the account, for example with its database.
    if (!known) void signUp(username).catch(() => undefined);

    const here = localSave();
    if (!here && !onMenu()) return;
    const { device, shared } = getAccount() ?? { device: "", shared: null };
    // Only a guest saves without a device, and that was this browser before it had a username.
    const elsewhere = answer !== null && !["", device].includes(answer.device) && answer.checksum !== shared?.checksum;
    const there = answer && (elsewhere || !here) ? readAccountSave(answer) : null;
    if (answer && there && here && !(onMenu() && wentOn(there.envelope, here, shared))) {
      set({ choice: { here, account: there, original: answer } });
      useGameStore.setState({ cloudConflict: true });
      return;
    }
    if (there) {
      if (!installAccountSave(there).ok) return;
      storyReplaced();
      notify(t("Welcome back, {name}", { name: username }), readyFor(there.envelope));
      return;
    }
    if (!here) return;
    if (answer && elsewhere) {
      // Nobody can go on with a damaged save. One from a newer version of the game is not damaged.
      if (answer.version > here.version) return;
      const replaced = await replaceAccountSave(here, answer).catch((): UploadResult => "failed");
      useGameStore.setState({ cloudConflict: replaced !== "stored" });
      return;
    }
    useGameStore.setState({ cloudConflict: false });
    if (here.savedAt !== shared?.savedAt) void upload(here, answer?.checksum);
  };

  useGameStore.subscribe((state, before) => {
    if (!state.cloudConflict || before.cloudConflict || get().choice) return;
    // On other screens there is nothing to decide yet. The main menu asks later.
    if (onMenu() || playsStory()) void reconcile();
  });

  return {
    ...whoPlays(),
    changes: 0,
    dialogOpen: false,
    busy: false,
    problem: null,
    choice: null,

    setDialogOpen: (open) => set({ dialogOpen: open, problem: null }),
    clearProblem: () => set({ problem: null }),

    signUp: (text) =>
      attemptWith(text, async (name) => {
        const guest = getPlayerToken();
        const username = await signUp(name).then(
          (answer) => answer.username,
          (error: unknown) => {
            // The answer to an earlier try may have been lost on the way.
            if (error instanceof ApiError && error.code === "already_signed_up") return fetchUsername();
            throw error;
          },
        );
        if (!isGuest(guest)) {
          get().refresh();
          return null;
        }
        if (!username) return "offline";
        if (!become(username)) return "storage";
        settleIn(username, name);
        return null;
      }),

    signIn: (text) =>
      attemptWith(text, async (name) => {
        const guest = getPlayerToken();
        const { token, username, save: answer } = await signIn(name);
        if (!isGuest(guest) || !onMenu()) {
          get().refresh();
          return null;
        }
        if (token === guest) {
          // It is the restaurant on this device that has the name.
          if (!become(username)) return "storage";
          settleIn(username, name);
          return null;
        }
        const save = answer && readAccountSave(answer);
        if (answer && !save) return "damaged";
        if (!enterAccount(token, username, save, syncIsOff()).ok) return "storage";
        storyReplaced();
        const here = localSave();
        if (here && !save) void upload(here);
        notify(t("Welcome, {name}", { name: username }), here ? readyFor(here) : t("Start a new restaurant to begin."));
        return null;
      }),

    signOut: () =>
      attempt(async () => {
        const account = getAccount();
        const here = localSave();
        if (account && here) {
          // From now on the restaurant only exists in the account.
          const uploaded = await upload(here);
          if (uploaded === "conflict") await reconcile();
          if (uploaded !== "stored" || !(await confirmAccount(account.username).catch(() => false))) return "unsaved";
        }
        if (currentUsername() !== account?.username || !onMenu()) {
          get().refresh();
          return null;
        }
        if (!leaveAccount().ok) return "storage";
        storyReplaced();
        notify(t("Signed out"), here ? t("Your restaurant is safe in your account.") : undefined);
        return null;
      }),

    openSyncCode: (text) =>
      attempt(async () => {
        const token = readSyncCode(text);
        if (!token) return "code";
        const guest = getPlayerToken();
        const [answer, username] = await Promise.all([fetchCloudSave("auto", token), fetchUsername(token)]);
        if (!answer) return "empty";
        const save = readAccountSave(answer);
        if (!save) return "damaged";
        if (!isGuest(guest) || !onMenu()) {
          get().refresh();
          return null;
        }
        if (!username) {
          if (!becomeGuest(token).ok) return "storage";
        } else {
          // Whoever has the code of an account may as well sign in.
          const entered =
            token === guest
              ? namePlayer(username, syncIsOff()).ok && installAccountSave(save).ok
              : enterAccount(token, username, save, syncIsOff()).ok;
          if (!entered) return "storage";
        }
        storyReplaced();
        useGameStore.getState().loadEnvelope(save.envelope);
        return null;
      }),

    check: async () => {
      if (CLOUD_ENABLED && getAccount() && useSettingsStore.getState().cloudSync && onMenu() && !get().busy) {
        await reconcile();
      }
    },

    keep: (which) =>
      attempt(async () => {
        const { choice } = get();
        // The game may have gone on since the question came up.
        const here = choice && (localSave() ?? choice.here);
        if (!choice || !here) return null;
        if (which === "here") {
          const uploaded = await replaceAccountSave(here, choice.original);
          if (uploaded === "failed") return "offline";
          set({ choice: null });
          useGameStore.setState({ cloudConflict: false });
          // The other device has saved once more in between, so ask again.
          if (uploaded === "conflict") useGameStore.setState({ cloudConflict: true });
          return null;
        }
        await storeCloudBackup(here.version, here.game);
        if (!installAccountSave(choice.account).ok) return "storage";
        const playing = playsStory();
        set({ choice: null });
        storyReplaced();
        if (playing) useGameStore.getState().loadEnvelope(choice.account.envelope);
        return null;
      }),

    decideLater: () => set({ choice: null, problem: null }),

    openBackup: (backup) =>
      attempt(async () => {
        const here = localSave();
        if (here) await storeCloudBackup(here.version, here.game);
        useGameStore.getState().loadEnvelope(backup.envelope);
        return null;
      }),

    refresh: () => {
      if (currentUsername() === get().username) {
        set((state) => ({ changes: state.changes + 1 }));
        return;
      }
      const playing = playsStory();
      set({ choice: null, problem: null });
      storyReplaced();
      if (playing) {
        useGameStore
          .getState()
          .notify(
            t("Another player uses this browser now"),
            t("Somebody signed in or out in another tab. The restaurant that was open here is safe."),
            "info",
            "user",
          );
      }
    },
  };
});
