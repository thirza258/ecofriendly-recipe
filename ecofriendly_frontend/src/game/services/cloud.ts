/**
 * Optional cloud persistence for DinnerBits.
 *
 * The game is local-first: every call here is fire-and-forget with a short
 * timeout and no user-visible failure. The backend only adds save backup,
 * server-verified statistics, and leaderboards. If the API is unavailable the
 * browser game keeps running exactly as before.
 */

import type { DailyReport, GameProgress, ServedRecord } from "../domain/types";

const TOKEN_KEY = "dinnerbits.player-token.v1";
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function setPlayerToken(token: string): boolean {
  const trimmed = token.trim();
  if (!UUID_RE.test(trimmed)) return false;
  try {
    localStorage.setItem(TOKEN_KEY, trimmed.toLowerCase());
    return true;
  } catch {
    return false;
  }
}

export function getPlayerToken(): string | null {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 3500,
): Promise<T> {
  if (!CLOUD_ENABLED) throw new Error("Cloud API is disabled in standalone build.");
  const token = getPlayerToken();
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
      throw new Error(`API returned ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function syncSaveToCloud(game: GameProgress): Promise<boolean> {
  try {
    await request("/game/save/", {
      method: "POST",
      body: JSON.stringify({
        slot: "auto",
        version: game.version,
        payload: game,
      }),
    });
    return true;
  } catch {
    return false;
  }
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

export interface CloudSaveResponse {
  slot: string;
  version: number;
  saved_at: string;
  checksum: string;
  byte_size: number;
  game: unknown;
}

export async function fetchCloudSave(): Promise<CloudSaveResponse | null> {
  try {
    return await request<CloudSaveResponse>("/game/save/?slot=auto", { method: "GET" });
  } catch {
    return null;
  }
}

export async function fetchProgression(): Promise<unknown | null> {
  try {
    return await request("/game/progression/", { method: "GET" });
  } catch {
    return null;
  }
}