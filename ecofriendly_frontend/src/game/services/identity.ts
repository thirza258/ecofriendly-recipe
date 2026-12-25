/**
 * Who plays in this browser.
 *
 * Everybody starts as a guest with a random token, which is all the server
 * needs to keep a backup. A username leads to the same kind of token on any
 * device. The token and the Story Mode save always change together, so that no
 * restaurant is uploaded for the wrong player. No other module writes them.
 */
import type { SaveEnvelope } from "../domain/types";
import { isPlainRecord } from "../domain/configuration/safeData";
import { readJson, readText, writeTogether, type WriteResult } from "./localRecords";
import { SAVE_KEYS } from "./saveService";

const TOKEN_KEY = "dinnerbits.player-token.v1";
export const ACCOUNT_KEY = "dinnerbits.account.v1";
/** What a guest left behind when somebody signed in. */
const GUEST_KEY = "dinnerbits.guest.v1";
const { AUTO_KEY, BACKUP_KEY } = SAVE_KEYS;

/** The newest save that both this device and the account are known to have. */
export interface SharedSave {
  /** Names the save on the server. */
  checksum: string;
  /** Names the save on this device. */
  savedAt: string;
  /** How far the restaurant was, to tell play from idle time. */
  day: number;
  served: number;
  coins: number;
}

export interface Account {
  username: string;
  /** Tells the player's devices apart. It says nothing about them. */
  device: string;
  /** The guest before had cloud sync switched off, and gets that back. */
  syncWasOff: boolean;
  shared: SharedSave | null;
}

export interface AccountSave {
  envelope: SaveEnvelope;
  checksum: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function newUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Browsers only offer it over HTTPS and on localhost, not in a home network.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** The token of whoever plays, made on first use. The server only accepts UUIDs. */
export function getPlayerToken(): string | null {
  const stored = readText(TOKEN_KEY);
  if (stored && UUID_RE.test(stored)) return stored;
  const token = newUuid();
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    return null;
  }
  return token;
}

/** Read a sync code that somebody typed. */
export function readSyncCode(text: string): string | null {
  const code = text.trim().toLowerCase();
  return UUID_RE.test(code) ? code : null;
}

/** A username as the server writes it, however somebody typed it: "Ｌｅｎａ" and " LENA " are both lena. */
export const normalizeUsername = (text: string): string => text.normalize("NFKC").trim().toLowerCase();

/** Go on as the guest behind a sync code. */
export function becomeGuest(token: string): WriteResult {
  return writeTogether({ [TOKEN_KEY]: token });
}

function readShared(value: unknown): SharedSave | null {
  if (!isPlainRecord(value)) return null;
  const { checksum, savedAt, day, served, coins } = value;
  return typeof checksum === "string" &&
    typeof savedAt === "string" &&
    typeof day === "number" &&
    typeof served === "number" &&
    typeof coins === "number"
    ? { checksum, savedAt, day, served, coins }
    : null;
}

/** The account that is signed in, or null for a guest. */
export function getAccount(): Account | null {
  const value = readJson(ACCOUNT_KEY);
  if (!isPlainRecord(value) || typeof value.username !== "string" || typeof value.device !== "string") return null;
  return {
    username: value.username,
    device: value.device,
    syncWasOff: value.syncWasOff === true,
    shared: readShared(value.shared),
  };
}

export const currentUsername = (): string | null => getAccount()?.username ?? null;

const accountRecord = (account: Account) => ({ [ACCOUNT_KEY]: JSON.stringify(account) });

type Saved = Pick<SaveEnvelope, "savedAt" | "game">;

const sharedSave = (checksum: string, { savedAt, game }: Saved): SharedSave => ({
  checksum,
  savedAt,
  day: game.day,
  served: game.stats.served,
  coins: game.coins,
});

/** Whoever plays here has this username now. Token and restaurant stay. */
export function namePlayer(username: string, syncWasOff: boolean): WriteResult {
  const account = getAccount() ?? { device: newUuid(), syncWasOff, shared: null };
  return writeTogether(accountRecord({ ...account, username }));
}

/**
 * Sign in. The guest's token and restaurant are put aside until signing out. An
 * account without a restaurant goes on with the one that is on this device.
 */
export function enterAccount(
  token: string,
  username: string,
  save: AccountSave | null,
  syncWasOff: boolean,
): WriteResult {
  return writeTogether({
    [GUEST_KEY]: JSON.stringify({ token: readText(TOKEN_KEY), auto: readText(AUTO_KEY), backup: readText(BACKUP_KEY) }),
    // Before the restaurant, so that a game in another tab notices in time.
    ...accountRecord({
      username,
      device: newUuid(),
      syncWasOff,
      shared: save && sharedSave(save.checksum, save.envelope),
    }),
    [TOKEN_KEY]: token,
    ...(save ? { [AUTO_KEY]: JSON.stringify(save.envelope), [BACKUP_KEY]: null } : {}),
  });
}

/** Sign out. The account's restaurant leaves this device, and what a guest had here comes back. */
export function leaveAccount(): WriteResult {
  const guest = readJson(GUEST_KEY);
  const text = (field: string) => (isPlainRecord(guest) && typeof guest[field] === "string" ? guest[field] : null);
  return writeTogether({
    [GUEST_KEY]: null,
    [ACCOUNT_KEY]: null,
    [TOKEN_KEY]: text("token"),
    [AUTO_KEY]: text("auto"),
    [BACKUP_KEY]: text("backup"),
  });
}

/** Note what the account has, unless somebody else has signed in meanwhile. */
export function rememberShared(token: string, checksum: string, save: Saved): void {
  const account = getAccount();
  if (!account || readText(TOKEN_KEY) !== token) return;
  // Without room for this note the server is asked again later.
  writeTogether(accountRecord({ ...account, shared: sharedSave(checksum, save) }));
}

/** Take over what another device of the player has saved. This device's version becomes the backup. */
export function installAccountSave(save: AccountSave): WriteResult {
  const account = getAccount();
  if (!account) return { ok: false, error: "" };
  return writeTogether({
    [BACKUP_KEY]: readText(AUTO_KEY),
    [AUTO_KEY]: JSON.stringify(save.envelope),
    ...accountRecord({ ...account, shared: sharedSave(save.checksum, save.envelope) }),
  });
}
