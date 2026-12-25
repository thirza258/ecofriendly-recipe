/**
 * Optional cloud persistence for DinnerBits.
 *
 * The game is local-first. Backups, orders, and reports are sent along the way
 * with a short timeout and no user-visible failure. If the API is unavailable
 * the browser game keeps running exactly as before. Only signing in and up wait
 * for an answer, because the player asked for it.
 */

import type { DailyReport, GameProgress, ServedRecord } from "../domain/types";
import { isPlainRecord } from "../domain/configuration/safeData";
import { getAccount, getPlayerToken, rememberShared } from "./identity";

const RAW_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const STANDALONE =
  (import.meta.env.VITE_STANDALONE as string | undefined)?.trim().toLowerCase() === "true";
const DISABLED_VALUES = new Set(["off", "none", "disabled", "false"]);
export const CLOUD_ENABLED =
  !STANDALONE && !(RAW_BASE && DISABLED_VALUES.has(RAW_BASE.toLowerCase()));
export const API_BASE = (RAW_BASE && RAW_BASE.length > 0 ? RAW_BASE : "/api/v1").replace(
  /\/$/,
  "",
);

/** Saves are large, and phones can be slow. */
const SAVE_TIMEOUT_MS = 15_000;
/** Browsers let requests of up to 64 KiB finish after the page has closed, and refuse larger ones. */
const KEEPALIVE_BYTES = 60_000;

/** The server answered, but not with what was asked for. */
export class ApiError extends Error {
  readonly status: number;
  /** Set where the game has to tell errors of one status apart. */
  readonly code: string;

  constructor(status: number, code: string) {
    super(`API returned ${status}`);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  { timeoutMs = 3500, player }: { timeoutMs?: number; player?: string } = {},
): Promise<T> {
  if (!CLOUD_ENABLED) throw new Error("Cloud API is disabled in standalone build.");
  const token = player ?? getPlayerToken();
  if (!token) throw new Error("No local player token available.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "X-Player-Token": token,
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw new ApiError(response.status, isPlainRecord(body) && typeof body.code === "string" ? body.code : "");
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface CloudSaveResponse {
  slot: string;
  version: number;
  saved_at: string;
  checksum: string;
  byte_size: number;
  /** The signed-in device that wrote it. Empty if a guest did. */
  device: string;
  game: unknown;
}

export interface SignedUp {
  token: string;
  username: string;
}

export interface SignedIn extends SignedUp {
  save: CloudSaveResponse | null;
}

/** Give the guest of this browser a username. */
export function signUp(username: string): Promise<SignedUp> {
  return request(
    "/game/account/sign-up/",
    { method: "POST", body: JSON.stringify({ username }) },
    { timeoutMs: SAVE_TIMEOUT_MS },
  );
}

export function signIn(username: string): Promise<SignedIn> {
  return request(
    "/game/account/sign-in/",
    { method: "POST", body: JSON.stringify({ username }) },
    { timeoutMs: SAVE_TIMEOUT_MS },
  );
}

/** The username of a player, or null for a guest. Throws if the server cannot be asked. */
export async function fetchUsername(player?: string): Promise<string | null> {
  const profile = await request<{ player: { username: string | null } }>(
    "/game/profile/",
    { method: "GET" },
    { timeoutMs: SAVE_TIMEOUT_MS, player },
  );
  return profile.player.username;
}

/** What the server keeps for a player, or null if that is nothing. Throws if it cannot be asked. */
export async function fetchCloudSave(
  slot: "auto" | "backup" = "auto",
  player?: string,
): Promise<CloudSaveResponse | null> {
  try {
    return await request<CloudSaveResponse>(
      `/game/save/?slot=${slot}`,
      { method: "GET" },
      { timeoutMs: SAVE_TIMEOUT_MS, player },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** "conflict": another device of the player has saved something this one does not know. */
export type UploadResult = "stored" | "conflict" | "failed";

/**
 * Back up the Story Mode restaurant of whoever plays. `base` is the checksum of
 * the save it replaces: the last one this device knows, unless told otherwise.
 */
export async function syncSaveToCloud(game: GameProgress, base?: string): Promise<UploadResult> {
  // The cloud slot belongs to Story Mode.
  if (!CLOUD_ENABLED || game.ext) return "failed";
  const player = getPlayerToken() ?? undefined;
  const account = getAccount();
  const body = JSON.stringify({
    slot: "auto",
    version: game.version,
    payload: game,
    ...(account ? { device: account.device, base: base ?? account.shared?.checksum ?? "" } : {}),
  });
  // The last save leaves while the page closes.
  const closing = typeof document !== "undefined" && document.visibilityState === "hidden";
  const keepalive = closing && new TextEncoder().encode(body).length < KEEPALIVE_BYTES;
  try {
    const stored = await request<{ checksum: string }>(
      "/game/save/",
      { method: "POST", body, keepalive },
      { timeoutMs: SAVE_TIMEOUT_MS, player },
    );
    if (account && player) {
      rememberShared(player, stored.checksum, { savedAt: game.lastSavedAt ?? "", game });
    }
    return "stored";
  } catch (error) {
    return error instanceof ApiError && error.code === "save_conflict" ? "conflict" : "failed";
  }
}

/** Keep a restaurant that is about to be replaced next to the account's current one. */
export async function storeCloudBackup(version: number, payload: unknown): Promise<void> {
  const device = getAccount()?.device ?? "";
  await request(
    "/game/save/",
    { method: "POST", body: JSON.stringify({ slot: "backup", version, payload, device }) },
    { timeoutMs: SAVE_TIMEOUT_MS },
  );
}

export async function syncOrderToCloud(record: ServedRecord): Promise<boolean> {
  try {
    await request("/game/orders/", {
      method: "POST",
      body: JSON.stringify({
        client_order_id: record.id,
        customer_key: record.archetypeId,
        day: record.day,
        target: record.target,
        ingredients: record.ingredients.map((ingredient) => ({
          ingredient_id: ingredient.ingredientId,
          quantity: ingredient.quantity,
          freshness: ingredient.freshness,
        })),
        patience_remaining: record.patienceRemaining,
        patience_max: record.patienceMax,
        riddle: record.riddle,
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncReportToCloud(report: DailyReport): Promise<boolean> {
  try {
    await request("/game/reports/", {
      method: "POST",
      body: JSON.stringify({
        day: report.day,
        revenue: report.revenue,
        expenses: report.expenses,
        profit: report.profit,
        served: report.served,
        payload: report,
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  level: number;
  stars: number;
  orders: number;
  average_score: number;
  perfects: number;
  total_coins: number;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const data = await request<{ leaderboard: LeaderboardEntry[] }>(
    "/game/leaderboard/",
    { method: "GET" },
  );
  return data.leaderboard;
}

export async function fetchProgression(): Promise<unknown | null> {
  try {
    return await request("/game/progression/", { method: "GET" });
  } catch {
    return null;
  }
}
