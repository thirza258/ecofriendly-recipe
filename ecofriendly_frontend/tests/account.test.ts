import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetBrowserEnv, storage } from "./support/browserEnv";
import { FakeCloud } from "./support/fakeCloud";
import { options } from "./support/customGame";
import { baseSnapshot } from "../src/game/domain/configuration/configDefaults";
import { OFFICIAL_RULES } from "../src/game/domain/configuration/configResolver";
import type { GameProgress } from "../src/game/domain/types";
import { setLanguage } from "../src/game/i18n";
import { ACCOUNT_KEY, currentUsername, getAccount, getPlayerToken } from "../src/game/services/identity";
import { RUN_SAVE_KEYS } from "../src/game/services/runSaveService";
import { SAVE_KEYS, loadLocalSave } from "../src/game/services/saveService";
import { fetchAccountBackup, useAccountStore as accounts } from "../src/game/stores/accountStore";
import { useGameStore as store } from "../src/game/stores/gameStore";
import { useSettingsStore as settings } from "../src/game/stores/settingsStore";

let cloud: FakeCloud;
let devices: Record<string, Record<string, string>>;
let current: string;
/** Answers of the server wait for this. */
let line: Promise<void>;

/** Keep the answers of the server back until the returned function is called. */
function holdAnswers(): () => Promise<void> {
  let release = () => {};
  line = new Promise((resolve) => (release = resolve));
  return async () => {
    release();
    line = Promise.resolve();
    await settle();
  };
}

/** The page as it is after loading. */
function openPage() {
  store.setState({
    progress: null,
    run: null,
    owner: null,
    cloudConflict: false,
    rules: OFFICIAL_RULES,
    screen: "menu",
    toasts: [],
    lastServe: null,
    eventIntroOpen: false,
  });
  accounts.setState({
    username: currentUsername(),
    syncWasOff: getAccount()?.syncWasOff ?? false,
    dialogOpen: false,
    busy: false,
    problem: null,
    choice: null,
  });
}

function fill(records: Record<string, string>) {
  storage.clear();
  for (const [key, text] of Object.entries(records)) storage.setItem(key, text);
}

/** Close the page here and open it on another device. */
function moveTo(device: string) {
  devices[current] = storage.dump();
  fill(devices[device] ?? {});
  current = device;
  openPage();
}

/** Let everything that is on its way to the server arrive, and the answers too. */
const settle = async () => {
  for (let round = 0; round < 5; round++) await new Promise((resolve) => setTimeout(resolve, 0));
};

const open = async (restaurantName: string) => {
  store.getState().startNewGame({ chefName: "Chef Test", restaurantName, difficulty: "cozy", seed: 7 });
  await settle();
};

/** Play until the restaurant has reached a day. */
const play = async (changes: Partial<GameProgress>) => {
  if (!store.getState().progress) store.getState().continueGame();
  store.setState((state) => ({ screen: "gameplay", progress: state.progress && { ...state.progress, ...changes } }));
  store.getState().saveNow(true);
  await settle();
};

const toMenu = async () => {
  store.getState().quitToMenu();
  await accounts.getState().check();
  await settle();
};

const here = () => loadLocalSave("auto")?.game;
const inAccount = (username: string, slot = "auto") => cloud.player(username)?.saves[slot]?.game as GameProgress | undefined;
const titles = () => store.getState().toasts.map((toast) => toast.title);

beforeEach(() => {
  resetBrowserEnv();
  setLanguage("en");
  cloud = new FakeCloud();
  devices = {};
  current = "laptop";
  line = Promise.resolve();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (!cloud.online) throw new TypeError("Failed to fetch");
    const headers = init.headers as Record<string, string>;
    const { status, body } = cloud.handle(
      init.method ?? "GET",
      url.replace("/api/v1", ""),
      headers["X-Player-Token"],
      init.body ? JSON.parse(String(init.body)) : undefined,
    );
    await line;
    return { ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(body)) };
  });
  settings.setState({ cloudSync: true });
  openPage();
});

describe("signing up", () => {
  it("gives the restaurant on this device a username", async () => {
    await open("The Copper Ladle");
    await toMenu();
    const token = getPlayerToken();
    expect(await accounts.getState().signUp("  Lena-1 ")).toBe(true);
    await settle();
    expect(accounts.getState().username).toBe("lena-1");
    expect(currentUsername()).toBe("lena-1");
    expect(getPlayerToken()).toBe(token);
    expect(here()?.restaurantName).toBe("The Copper Ladle");
    expect(inAccount("lena-1")?.restaurantName).toBe("The Copper Ladle");
  });

  it("asks nothing while the first upload is still on its way", async () => {
    await open("Slow Line");
    await play({ day: 2 });
    cloud.online = false;
    await play({ day: 3 });
    await toMenu();
    cloud.online = true;
    // The server answers the check with what the guest had uploaded before.
    const earlier = cloud.handle("GET", "/game/save/?slot=auto", getPlayerToken() as string);
    const handle = cloud.handle.bind(cloud);
    vi.spyOn(cloud, "handle").mockImplementation((method, path, token, body) =>
      method === "GET" && path.startsWith("/game/save/") ? earlier : handle(method, path, token, body),
    );
    await accounts.getState().signUp("lena");
    await accounts.getState().check();
    await settle();
    expect(accounts.getState().choice).toBeNull();
    expect(here()?.day).toBe(3);
    expect(inAccount("lena")?.day).toBe(3);
  });

  it("works without a restaurant, and turns cloud sync on", async () => {
    settings.setState({ cloudSync: false });
    expect(await accounts.getState().signUp("lena")).toBe(true);
    expect(settings.getState().cloudSync).toBe(true);
    await open("First One");
    expect(inAccount("lena")?.restaurantName).toBe("First One");
  });

  it("finds the name again when an earlier answer was lost", async () => {
    cloud.handle("POST", "/game/account/sign-up/", getPlayerToken() as string, { username: "lena" });
    expect(await accounts.getState().signUp("lena")).toBe(true);
    moveTo("phone");
    cloud.handle("POST", "/game/account/sign-up/", getPlayerToken() as string, { username: "mira" });
    expect(await accounts.getState().signUp("other-name")).toBe(true);
    expect(currentUsername()).toBe("mira");
    expect(cloud.player("other-name")).toBeNull();
  });

  it("keeps a game going that is played meanwhile", async () => {
    await open("Busy Kitchen");
    const progress = store.getState().progress;
    expect(await accounts.getState().signUp("lena")).toBe(true);
    expect(store.getState().screen).toBe("gameplay");
    expect(store.getState().progress?.id).toBe(progress?.id);
    await play({ day: 2 });
    expect(inAccount("lena")?.day).toBe(2);
  });
});

describe("signing in", () => {
  const lenaPlays = async () => {
    await open("Lena's Place");
    await toMenu();
    await accounts.getState().signUp("lena");
    await play({ day: 5, coins: 432 });
    await toMenu();
  };

  it("opens the restaurant on another device, which goes on with it", async () => {
    await lenaPlays();
    moveTo("phone");
    expect(await accounts.getState().signIn("LENA")).toBe(true);
    expect(here()).toMatchObject({ restaurantName: "Lena's Place", day: 5, coins: 432 });
    await play({ day: 6 });
    expect(inAccount("lena")?.day).toBe(6);

    moveTo("laptop");
    expect(here()?.day).toBe(5);
    await accounts.getState().check();
    expect(accounts.getState().choice).toBeNull();
    expect(here()?.day).toBe(6);
    expect(titles()).toContain("Welcome back, lena");
    await play({ day: 7 });
    expect(inAccount("lena")?.day).toBe(7);
  });

  it("does not mind how the name is typed", async () => {
    await lenaPlays();
    moveTo("phone");
    for (const typed of ["ＬＥＮＡ", "　Lena ", "lena"]) {
      expect(await accounts.getState().signIn(typed)).toBe(true);
      expect(currentUsername()).toBe("lena");
      expect(await accounts.getState().signOut()).toBe(true);
    }
  });

  it("puts the guest's restaurant aside and gives back every byte of it", async () => {
    await lenaPlays();
    moveTo("phone");
    await open("Guest Diner");
    await play({ day: 3 });
    await toMenu();
    const before = storage.dump();
    const guest = getPlayerToken() as string;
    const account = cloud.player("lena")?.token as string;

    expect(await accounts.getState().signIn("lena")).toBe(true);
    expect(getPlayerToken()).toBe(account);
    await play({ day: 6 });
    await toMenu();
    expect(await accounts.getState().signOut()).toBe(true);

    expect(storage.dump()).toEqual(before);
    expect(getPlayerToken()).toBe(guest);
    expect(accounts.getState().username).toBeNull();
    // Neither of the two ever got the other one's restaurant.
    const names = (token: string) => new Set(cloud.uploads(token).map(({ body }) => (body.payload as GameProgress).restaurantName));
    expect(names(account)).toEqual(new Set(["Lena's Place"]));
    expect(names(guest)).toEqual(new Set(["Guest Diner"]));
    expect(inAccount("lena")?.day).toBe(6);
  });

  it("moves the restaurant of this device into an account that has none", async () => {
    await accounts.getState().signUp("lena");
    moveTo("phone");
    await open("Guest Diner");
    await toMenu();
    expect(await accounts.getState().signIn("lena")).toBe(true);
    await settle();
    expect(here()?.restaurantName).toBe("Guest Diner");
    expect(inAccount("lena")?.restaurantName).toBe("Guest Diner");
  });

  it("with the name of this device's own restaurant leaves the restaurant where it is", async () => {
    await open("Guest Diner");
    await toMenu();
    cloud.handle("POST", "/game/account/sign-up/", getPlayerToken() as string, { username: "lena" });
    store.getState().continueGame();
    cloud.online = false;
    await play({ day: 4 });
    await toMenu();
    cloud.online = true;
    expect(await accounts.getState().signIn("lena")).toBe(true);
    await accounts.getState().check();
    await settle();
    expect(accounts.getState().choice).toBeNull();
    expect(here()?.day).toBe(4);
    expect(inAccount("lena")?.day).toBe(4);
  });

  it("changes nothing on this device when it does not work", async () => {
    await lenaPlays();
    const token = cloud.player("lena")?.token as string;
    moveTo("phone");
    await open("Guest Diner");
    await toMenu();
    const before = storage.dump();
    const expectProblem = async (action: "signIn" | "signUp", name: string, problem: string) => {
      expect(await accounts.getState()[action](name)).toBe(false);
      expect(accounts.getState().problem).toBe(problem);
      expect(storage.dump()).toEqual(before);
      expect(accounts.getState().username).toBeNull();
    };
    await expectProblem("signIn", "nobody", "unknown");
    await expectProblem("signUp", "lena", "taken");
    for (const name of ["", "ab", "a".repeat(21), "with space", "naïve", "<b>"]) {
      await expectProblem("signIn", name, "invalid");
      await expectProblem("signUp", name, "invalid");
    }
    cloud.online = false;
    await expectProblem("signIn", "lena", "offline");
    await expectProblem("signUp", "mira", "offline");
    cloud.online = true;
    cloud.store(token, "auto", { restaurantName: "Broken" });
    await expectProblem("signIn", "lena", "damaged");
  });

  it("changes nothing when the browser has no room", async () => {
    await lenaPlays();
    moveTo("phone");
    await open("Guest Diner");
    await toMenu();
    const before = storage.dump();
    storage.quota = Object.entries(before).reduce((sum, [key, text]) => sum + key.length + text.length, 0) + 200;
    expect(await accounts.getState().signIn("lena")).toBe(false);
    expect(accounts.getState().problem).toBe("storage");
    expect(storage.dump()).toEqual(before);
  });

  it("reads the restaurant like any other file from a stranger", async () => {
    await lenaPlays();
    const { token } = cloud.player("lena") as { token: string };
    const game = inAccount("lena") as GameProgress;
    const hostile = JSON.parse(
      `{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"extra":"<img src=x>","coins":1e999}`,
    );
    cloud.store(token, "auto", { ...game, ...hostile, restaurantName: "X".repeat(5000), day: 4.7, customers: [{ id: 1 }, null] });
    moveTo("phone");
    expect(await accounts.getState().signIn("lena")).toBe(true);
    const saved = here() as GameProgress;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(saved).not.toHaveProperty("extra");
    expect(saved.restaurantName.length).toBeLessThan(100);
    expect(Number.isInteger(saved.day)).toBe(true);
    expect(Number.isFinite(saved.coins)).toBe(true);
    expect(saved.customers).toEqual([]);
    expect(store.getState().continueGame()).toBe(true);
  });
});

describe("signing out", () => {
  it("does not let go of progress that the account does not have", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    cloud.online = false;
    await play({ day: 4 });
    await toMenu();
    expect(await accounts.getState().signOut()).toBe(false);
    expect(accounts.getState().problem).toBe("unsaved");
    expect(currentUsername()).toBe("lena");
    expect(here()?.day).toBe(4);
    cloud.online = true;
    expect(await accounts.getState().signOut()).toBe(true);
    expect(inAccount("lena")?.day).toBe(4);
    expect(here()).toBeUndefined();
    expect(currentUsername()).toBeNull();
  });

  it("introduces the account again if the server has lost its database", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    await toMenu();
    cloud.players.clear();
    await toMenu();
    expect(inAccount("lena")?.restaurantName).toBe("Lena's Place");
    cloud.players.clear();
    expect(await accounts.getState().signOut()).toBe(true);
    expect(inAccount("lena")?.restaurantName).toBe("Lena's Place");
  });

  it("asks first when another device has saved too", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    await toMenu();
    moveTo("phone");
    await accounts.getState().signIn("lena");
    await play({ day: 8 });
    moveTo("laptop");
    cloud.online = false;
    await play({ day: 6 });
    store.setState({ screen: "menu" });
    cloud.online = true;
    expect(await accounts.getState().signOut()).toBe(false);
    expect(accounts.getState()).toMatchObject({ username: "lena", problem: "unsaved", choice: { here: { game: { day: 6 } } } });
    expect(here()?.day).toBe(6);
    expect(inAccount("lena")?.day).toBe(8);
  });

  it("stays signed in if somebody else has the name by then", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    await toMenu();
    cloud.players.clear();
    cloud.handle("POST", "/game/account/sign-up/", "another-player", { username: "lena" });
    expect(await accounts.getState().signOut()).toBe(false);
    expect(here()?.restaurantName).toBe("Lena's Place");
  });
});

describe("a guest who has switched cloud sync off", () => {
  const syncs = () => settings.getState().cloudSync;
  beforeEach(async () => {
    settings.setState({ cloudSync: false });
    await open("Guest Diner");
    await toMenu();
  });

  it("gets that back after signing out, and uploads nothing", async () => {
    const guest = getPlayerToken() as string;
    const mira = crypto.randomUUID();
    cloud.handle("POST", "/game/account/sign-up/", mira, { username: "mira" });
    cloud.store(mira, "auto", here() as GameProgress, "elsewhere");
    for (const enter of [() => accounts.getState().signIn("mira"), () => accounts.getState().openSyncCode(mira)]) {
      expect(await enter()).toBe(true);
      expect(syncs()).toBe(true);
      await toMenu();
      // The page may have been closed in between.
      openPage();
      expect(await accounts.getState().signOut()).toBe(true);
      expect(syncs()).toBe(false);
    }
    await play({ day: 2 });
    expect(getPlayerToken()).toBe(guest);
    expect(cloud.uploads(guest)).toEqual([]);
  });

  it("gets that back after signing up as well", async () => {
    await accounts.getState().signUp("lena");
    expect(syncs()).toBe(true);
    expect(await accounts.getState().signOut()).toBe(true);
    expect(syncs()).toBe(false);
  });

  it("gets that back in every tab", () => {
    storage.setItem(ACCOUNT_KEY, JSON.stringify({ username: "lena", device: "x", syncWasOff: true, shared: null }));
    accounts.getState().refresh();
    expect(syncs()).toBe(true);
    storage.removeItem(ACCOUNT_KEY);
    accounts.getState().refresh();
    expect(syncs()).toBe(false);
  });
});

describe("cloud sync", () => {
  it("stays the way the player leaves it when they sign out", async () => {
    for (const on of [true, false]) {
      settings.setState({ cloudSync: true });
      await accounts.getState().signUp(`player-${on}`);
      settings.setState({ cloudSync: on });
      expect(await accounts.getState().signOut()).toBe(true);
      expect(settings.getState().cloudSync).toBe(on);
    }
  });
});

describe("two devices", () => {
  /** The laptop is on day 5 and the phone has the same restaurant. */
  const share = async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    await play({ day: 5 });
    await toMenu();
    moveTo("phone");
    await accounts.getState().signIn("lena");
  };

  it("asks when both have played, and keeps the one that was not chosen", async () => {
    for (const choice of ["here", "account"] as const) {
      cloud = new FakeCloud();
      devices = {};
      storage.clear();
      openPage();
      await share();
      await play({ day: 8 });
      moveTo("laptop");
      cloud.online = false;
      await play({ day: 6 });
      cloud.online = true;
      await toMenu();
      expect(accounts.getState().choice).toMatchObject({ here: { game: { day: 6 } }, account: { envelope: { game: { day: 8 } } } });
      expect(inAccount("lena")?.day).toBe(8);

      expect(await accounts.getState().keep(choice)).toBe(true);
      await settle();
      const [kept, other] = choice === "here" ? [6, 8] : [8, 6];
      expect(accounts.getState().choice).toBeNull();
      expect(here()?.day).toBe(kept);
      expect(inAccount("lena")?.day).toBe(kept);
      expect(inAccount("lena", "backup")?.day).toBe(other);
      expect((await fetchAccountBackup())?.envelope.game.day).toBe(other);
    }
  });

  it("asks during the game, and uploads nothing until there is an answer", async () => {
    await share();
    await play({ day: 8 });
    moveTo("laptop");
    await play({ day: 6 });
    expect(accounts.getState().choice?.account.envelope.game.day).toBe(8);
    accounts.getState().decideLater();
    const uploads = cloud.requests.length;
    await play({ day: 7 });
    expect(cloud.requests.length).toBe(uploads);
    expect(here()?.day).toBe(7);
    expect(inAccount("lena")?.day).toBe(8);
    await toMenu();
    expect(accounts.getState().choice).toMatchObject({ here: { game: { day: 7 } } });
    await accounts.getState().keep("account");
    expect(store.getState().screen).toBe("menu");
    expect(here()?.day).toBe(8);
  });

  it("goes on playing with the other restaurant if that is chosen during the game", async () => {
    await share();
    await play({ day: 8 });
    moveTo("laptop");
    await play({ day: 6 });
    expect(await accounts.getState().keep("account")).toBe(true);
    await settle();
    expect(store.getState()).toMatchObject({ screen: "gameplay", cloudConflict: false, progress: { day: 8 } });
    await play({ day: 9 });
    expect(inAccount("lena")?.day).toBe(9);
  });

  it("never replaces a restaurant with another one without asking", async () => {
    await share();
    await open("A Stranger Was Here");
    await play({ day: 9 });
    moveTo("laptop");
    await accounts.getState().check();
    expect(accounts.getState().choice).toMatchObject({ here: { game: { restaurantName: "Lena's Place" } } });
    expect(here()?.restaurantName).toBe("Lena's Place");
    await accounts.getState().keep("here");
    await settle();
    expect(inAccount("lena")?.restaurantName).toBe("Lena's Place");
    expect(inAccount("lena", "backup")?.restaurantName).toBe("A Stranger Was Here");
  });

  it("never goes back in time without asking", async () => {
    await share();
    await play({ day: 2 });
    moveTo("laptop");
    await accounts.getState().check();
    expect(accounts.getState().choice).toMatchObject({ here: { game: { day: 5 } }, account: { envelope: { game: { day: 2 } } } });
    expect(here()?.day).toBe(5);
  });

  it("brings the restaurant back to a device that has lost it", async () => {
    await share();
    await play({ day: 8 });
    openPage();
    storage.removeItem(SAVE_KEYS.AUTO_KEY);
    storage.removeItem(SAVE_KEYS.BACKUP_KEY);
    await accounts.getState().check();
    expect(here()?.day).toBe(8);
  });

  it("does not ask if only the clock has moved here", async () => {
    await share();
    await play({ day: 8 });
    moveTo("laptop");
    cloud.online = false;
    await play({ timeMinute: (here()?.timeMinute ?? 0) + 1 });
    cloud.online = true;
    await toMenu();
    expect(accounts.getState().choice).toBeNull();
    expect(here()?.day).toBe(8);
  });

  it("replaces a damaged save, but not one from a newer version of the game", async () => {
    await share();
    const { token } = cloud.player("lena") as { token: string };
    cloud.store(token, "auto", { garbage: true }, "another-device");
    await toMenu();
    expect(inAccount("lena")?.day).toBe(5);
    expect(inAccount("lena", "backup")).toEqual({ garbage: true });

    const newer = { ...inAccount("lena"), version: 99 };
    cloud.store(token, "auto", newer, "another-device", 99);
    await play({ day: 6 });
    await toMenu();
    expect(inAccount("lena")).toEqual(newer);
    expect(here()?.day).toBe(6);
  });

  it("lets the current restaurant and the account's backup change places", async () => {
    await share();
    await play({ day: 8 });
    moveTo("laptop");
    await play({ day: 6 });
    await accounts.getState().keep("account");
    await toMenu();
    const backup = await fetchAccountBackup();
    expect(backup?.envelope.game.day).toBe(6);
    expect(await accounts.getState().openBackup(backup as NonNullable<typeof backup>)).toBe(true);
    await settle();
    expect(store.getState().progress?.day).toBe(6);
    expect(inAccount("lena")?.day).toBe(6);
    expect(inAccount("lena", "backup")?.day).toBe(8);
  });
});

describe("another tab", () => {
  it("stops a game whose player has signed in or out elsewhere", async () => {
    await open("Guest Diner");
    const other = { username: "lena", device: "x", shared: null };
    storage.setItem(ACCOUNT_KEY, JSON.stringify(other));
    storage.setItem(SAVE_KEYS.AUTO_KEY, "the account's restaurant");
    const uploads = cloud.requests.length;
    expect(store.getState().saveNow(true)).toBe(false);
    expect(storage.getItem(SAVE_KEYS.AUTO_KEY)).toBe("the account's restaurant");
    expect(cloud.requests.length).toBe(uploads);
    expect(store.getState()).toMatchObject({ progress: null, screen: "menu" });
  });

  it("hears about it at once", async () => {
    await open("Guest Diner");
    storage.setItem(ACCOUNT_KEY, JSON.stringify({ username: "lena", device: "x", shared: null }));
    accounts.getState().refresh();
    expect(accounts.getState().username).toBe("lena");
    expect(store.getState()).toMatchObject({ progress: null, screen: "menu" });
    expect(titles()).toContain("Another player uses this browser now");
  });

  it("may be faster than an answer of the server", async () => {
    await open("Guest Diner");
    await toMenu();
    cloud.handle("POST", "/game/account/sign-up/", "someone", { username: "mira" });
    for (const action of ["signIn", "signUp"] as const) {
      const release = holdAnswers();
      const answered = accounts.getState()[action](action === "signIn" ? "mira" : "new-name");
      await settle();
      const other = JSON.stringify({ username: "lena", device: "x", shared: null });
      storage.setItem(ACCOUNT_KEY, other);
      const before = storage.dump();
      await release();
      await answered;
      expect(storage.dump()).toEqual(before);
      expect(accounts.getState().username).toBe("lena");
      storage.removeItem(ACCOUNT_KEY);
      openPage();
    }
  });

  it("does not mix up what the server has for two players", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    const release = holdAnswers();
    const progress = store.getState().progress as GameProgress;
    store.setState({ progress: { ...progress, day: 3 } });
    store.getState().saveNow(true);
    const other = JSON.stringify({ username: "mira", device: "x", shared: null });
    storage.setItem(ACCOUNT_KEY, other);
    storage.setItem("dinnerbits.player-token.v1", crypto.randomUUID());
    await release();
    expect(storage.getItem(ACCOUNT_KEY)).toBe(other);
  });

  it("leaves a custom game alone", async () => {
    expect(store.getState().startCustomGame(options(baseSnapshot()))).toBe(true);
    const { run } = store.getState();
    expect(run).not.toBeNull();
    storage.setItem(ACCOUNT_KEY, JSON.stringify({ username: "lena", device: "x", shared: null }));
    accounts.getState().refresh();
    expect(store.getState()).toMatchObject({ screen: "gameplay", run });
    expect(store.getState().saveNow(true)).toBe(true);
    expect(Object.keys(storage.dump()).some((key) => key.startsWith(RUN_SAVE_KEYS.SAVE_PREFIX))).toBe(true);
    expect(storage.getItem(SAVE_KEYS.AUTO_KEY)).toBeNull();
  });
});

describe("a username that was changed on the server", () => {
  it("arrives on the devices of the player", async () => {
    await open("Lena's Place");
    await accounts.getState().signUp("lena");
    await toMenu();
    const account = cloud.players.get(getPlayerToken() as string);
    if (account) account.username = "lena-two";
    await toMenu();
    expect(accounts.getState()).toMatchObject({ username: "lena-two", choice: null });
    await play({ day: 3 });
    expect(inAccount("lena-two")?.day).toBe(3);
  });
});

describe("sync codes", () => {
  it("still open the restaurant of a guest", async () => {
    await open("Guest Diner");
    await toMenu();
    const code = getPlayerToken() as string;
    moveTo("phone");
    expect(await accounts.getState().openSyncCode(` ${code.toUpperCase()} `)).toBe(true);
    expect(getPlayerToken()).toBe(code);
    expect(accounts.getState().username).toBeNull();
    expect(store.getState().progress?.restaurantName).toBe("Guest Diner");
  });

  it("change nothing when they are wrong", async () => {
    await open("Guest Diner");
    await toMenu();
    const before = storage.dump();
    for (const [code, problem] of [["nonsense", "code"], [crypto.randomUUID(), "empty"]]) {
      expect(await accounts.getState().openSyncCode(code)).toBe(false);
      expect(accounts.getState().problem).toBe(problem);
      expect(storage.dump()).toEqual(before);
    }
  });

  it("sign in when the player has a username", async () => {
    await open("Lena's Place");
    await toMenu();
    await accounts.getState().signUp("lena");
    await settle();
    const code = getPlayerToken() as string;
    moveTo("phone");
    await open("Guest Diner");
    await toMenu();
    const guest = getPlayerToken();
    expect(await accounts.getState().openSyncCode(code)).toBe(true);
    await settle();
    expect(currentUsername()).toBe("lena");
    expect(store.getState().progress?.restaurantName).toBe("Lena's Place");
    await toMenu();
    expect(await accounts.getState().signOut()).toBe(true);
    expect(getPlayerToken()).toBe(guest);
    expect(here()?.restaurantName).toBe("Guest Diner");
  });

  it("learn the username that another browser with the same code has chosen", async () => {
    await open("Shared Diner");
    await toMenu();
    const code = getPlayerToken() as string;
    moveTo("phone");
    await accounts.getState().openSyncCode(code);
    await toMenu();
    await accounts.getState().signUp("lena");
    await play({ day: 3 });
    moveTo("laptop");
    await play({ day: 2 });
    expect(accounts.getState()).toMatchObject({ username: "lena", choice: { here: { game: { day: 2 } } } });
  });
});

describe("the player token", () => {
  it("is a UUID even where the browser offers none, and replaces older ones that are not", () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    storage.setItem("dinnerbits.player-token.v1", "1735000000000-abcdef");
    const token = getPlayerToken();
    expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(getPlayerToken()).toBe(token);
    vi.unstubAllGlobals();
  });
});
