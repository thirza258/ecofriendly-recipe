import type { GameProgress, MetaSummary, SaveEnvelope } from "../domain/types";
import { GAME_CONFIG } from "../domain/config";
import { OFFICIAL_RULES } from "../domain/configuration/configResolver";
import { ingredientUnlocked } from "../domain/ingredients";
import { readStories } from "../domain/progressReader";
import { createNewGame, stockNewIngredients } from "../domain/simulation";
import { t } from "../i18n";

const AUTO_KEY = "dinnerbits.save.auto.v1";
const BACKUP_KEY = "dinnerbits.save.backup.v1";
const EXPORT_FORMAT = "dinnerbits-save";

export type SaveSlot = "auto" | "backup";

export interface SaveResult {
  ok: boolean;
  savedAt?: string;
  error?: string;
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asArray<T>(value: unknown, fallback: T[]): T[] {
  return Array.isArray(value) ? (value as T[]) : fallback;
}

/**
 * Rebuild a fully-formed game from possibly older or partially corrupted data.
 * This is deliberately forgiving: a player should never lose a restaurant to
 * one bad field. Critically malformed saves (no day/time/inventory) are rejected.
 */
export function repairGame(raw: unknown): GameProgress | null {
  if (!isRecord(raw)) return null;

  const base = createNewGame(
    {
      chefName: "Chef",
      restaurantName: "The Little Ladle",
      difficulty: "classic",
      seed: GAME_CONFIG.defaultSeed,
    },
    OFFICIAL_RULES,
  );

  if (typeof raw.day !== "number" || typeof raw.timeMinute !== "number") {
    return null;
  }

  const version = asNumber(raw.version, 1);
  if (version > GAME_CONFIG.saveVersion) return null;

  const inventory = isRecord(raw.inventory) ? { ...base.inventory } : null;
  if (!inventory) return null;
  if (isRecord(raw.inventory)) {
    for (const [id, value] of Object.entries(raw.inventory)) {
      if (!isRecord(value)) continue;
      inventory[id] = {
        quantity: Math.max(0, asNumber(value.quantity, 0)),
        freshness: Math.max(0, Math.min(100, asNumber(value.freshness, 100))),
      };
    }
  }

  const baseStats = base.stats;
  const baseDaily = base.daily;
  const rawStats = isRecord(raw.stats) ? raw.stats : {};
  const rawDaily = isRecord(raw.daily) ? raw.daily : {};

  const stats = { ...baseStats };
  for (const key of Object.keys(stats) as Array<keyof typeof stats>) {
    stats[key] = asNumber(rawStats[key], baseStats[key]);
  }
  const daily = { ...baseDaily };
  for (const key of Object.keys(daily) as Array<keyof typeof daily>) {
    daily[key] = asNumber(rawDaily[key], baseDaily[key]);
  }

  const stories = readStories(raw.stories, OFFICIAL_RULES);
  const game: GameProgress = {
    ...base,
    id: asString(raw.id, base.id),
    createdAt: asString(raw.createdAt, base.createdAt),
    updatedAt: asString(raw.updatedAt, base.updatedAt),
    chefName: asString(raw.chefName, base.chefName),
    restaurantName: asString(raw.restaurantName, base.restaurantName),
    difficulty:
      raw.difficulty === "cozy" || raw.difficulty === "chaotic"
        ? raw.difficulty
        : "classic",
    seed: asNumber(raw.seed, base.seed),
    day: Math.max(1, Math.round(asNumber(raw.day, 1))),
    timeMinute: Math.max(0, Math.min(1440, asNumber(raw.timeMinute, 480))),
    coins: Math.max(0, Math.round(asNumber(raw.coins, 500))),
    reputation: Math.max(0, Math.round(asNumber(raw.reputation, 0))),
    level: Math.max(1, Math.min(8, Math.round(asNumber(raw.level, 1)))),
    stars: Math.max(1, Math.min(5, Math.round(asNumber(raw.stars, 1)))),
    inventory,
    discovered: asArray<string>(raw.discovered, []).filter((entry) => typeof entry === "string"),
    customers: asArray<Record<string, unknown>>(raw.customers, []).filter(
      (entry) => isRecord(entry) && typeof entry.archetypeId === "string",
    ) as unknown as GameProgress["customers"],
    slots: asArray(raw.slots, base.slots).filter(isRecord) as GameProgress["slots"],
    servedLog: asArray(raw.servedLog, []).filter(isRecord) as GameProgress["servedLog"],
    relationships: isRecord(raw.relationships)
      ? (raw.relationships as GameProgress["relationships"])
      : {},
    upgrades: isRecord(raw.upgrades)
      ? (raw.upgrades as GameProgress["upgrades"])
      : {},
    employees: isRecord(raw.employees)
      ? (raw.employees as GameProgress["employees"])
      : {},
    achievements: asArray<string>(raw.achievements, []).filter(
      (entry) => typeof entry === "string",
    ),
    stats,
    daily,
    reports: asArray(raw.reports, []).filter(isRecord) as GameProgress["reports"],
    nextArrivalMinute: asNumber(raw.nextArrivalMinute, 488),
    visitCounter: Math.max(0, asNumber(raw.visitCounter, 0)),
    selectedCustomerId:
      typeof raw.selectedCustomerId === "string" ? raw.selectedCustomerId : null,
    selectedSlotId:
      typeof raw.selectedSlotId === "string" ? raw.selectedSlotId : null,
    event: isRecord(raw.event)
      ? (raw.event as unknown as GameProgress["event"])
      : null,
    seasonal: asArray<string>(raw.seasonal, base.seasonal),
    pendingReport: isRecord(raw.pendingReport)
      ? (raw.pendingReport as unknown as GameProgress["pendingReport"])
      : null,
    dailySpecialsServed: asArray<string>(raw.dailySpecialsServed, []),
    ...(stories ? { stories } : {}),
    version: GAME_CONFIG.saveVersion,
  };

  // Keep save data sane if a malformed array or duplicate slot crept in.
  game.slots = game.slots
    .filter((slot) => slot && typeof slot === "object")
    .slice(0, 6);
  game.customers = game.customers
    .filter((customer) => customer.state !== "arriving")
    .slice(0, 20);
  game.servedLog = game.servedLog.slice(-250);
  game.reports = game.reports.slice(-40);

  // Ingredients that joined the game after this save was made come with the same
  // sample stock as those of a new level.
  const newcomers = OFFICIAL_RULES.ingredients.filter(
    (entry) => !game.inventory[entry.id] && ingredientUnlocked(entry, game, OFFICIAL_RULES),
  );
  game.inventory = stockNewIngredients(game, newcomers.map((entry) => entry.id), OFFICIAL_RULES);

  // Ensure there is at least one cooking station and seats do not overlap.
  if (game.slots.length === 0) game.slots = base.slots;
  const seenSeats = new Set<number>();
  game.customers = game.customers.filter((customer) => {
    if (typeof customer.seatIndex !== "number") return false;
    if (seenSeats.has(customer.seatIndex)) return false;
    seenSeats.add(customer.seatIndex);
    return true;
  });

  return game;
}

export function serializeGame(game: GameProgress): SaveEnvelope {
  const savedAt = new Date().toISOString();
  return {
    version: GAME_CONFIG.saveVersion,
    savedAt,
    game: { ...game, version: GAME_CONFIG.saveVersion, lastSavedAt: savedAt },
  };
}

export function saveGameLocal(game: GameProgress): SaveResult {
  // Configured games have their own slots. Writing one here would replace the
  // player's Story Mode restaurant.
  if (game.ext) return { ok: false, error: t("Custom games are saved in their own slots.") };
  try {
    const existingRaw = localStorage.getItem(AUTO_KEY);
    const existing = safeParse(existingRaw);
    if (existing) {
      localStorage.setItem(BACKUP_KEY, existingRaw as string);
    }
    const envelope = serializeGame(game);
    localStorage.setItem(AUTO_KEY, JSON.stringify(envelope));
    return { ok: true, savedAt: envelope.savedAt };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to save locally. Browser storage may be full.",
    };
  }
}

function readEnvelope(key: string): SaveEnvelope | null {
  try {
    const parsed = safeParse(localStorage.getItem(key));
    let raw: unknown = parsed;
    if (isRecord(parsed) && isRecord(parsed.game)) {
      raw = parsed.game;
    }
    const game = repairGame(raw);
    if (!game) return null;
    const savedAt =
      isRecord(parsed) && typeof parsed.savedAt === "string"
        ? parsed.savedAt
        : game.updatedAt;
    return { version: game.version, savedAt, game };
  } catch {
    return null;
  }
}

export function loadLocalSave(slot: SaveSlot = "auto"): SaveEnvelope | null {
  return readEnvelope(slot === "auto" ? AUTO_KEY : BACKUP_KEY);
}

export function hasAnySave(): boolean {
  return Boolean(loadLocalSave("auto") ?? loadLocalSave("backup"));
}

export function summarizeSave({ game, savedAt }: SaveEnvelope): MetaSummary {
  return {
    id: game.id,
    chefName: game.chefName,
    restaurantName: game.restaurantName,
    day: game.day,
    coins: game.coins,
    level: game.level,
    stars: game.stars,
    savedAt,
  };
}

export function getSaveSummaries(): Record<SaveSlot, MetaSummary | null> {
  const auto = loadLocalSave("auto");
  const backup = loadLocalSave("backup");
  return { auto: auto && summarizeSave(auto), backup: backup && summarizeSave(backup) };
}

export function exportSave(game: GameProgress): string {
  const envelope = serializeGame(game);
  return JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: GAME_CONFIG.saveVersion,
      savedAt: envelope.savedAt,
      game: envelope.game,
    },
    null,
    2,
  );
}

export function importSave(raw: string): { envelope: SaveEnvelope | null; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    let gameRaw: unknown = parsed;
    let savedAt: string | undefined;
    if (isRecord(parsed) && isRecord(parsed.game)) {
      gameRaw = parsed.game;
      savedAt = typeof parsed.savedAt === "string" ? parsed.savedAt : undefined;
      if (
        typeof parsed.format === "string" &&
        parsed.format !== EXPORT_FORMAT
      ) {
        return { envelope: null, error: t("That file is not a DinnerBits save.") };
      }
    }
    const game = repairGame(gameRaw);
    if (!game) {
      return { envelope: null, error: t("This save file is damaged or incomplete.") };
    }
    return {
      envelope: {
        version: game.version,
        savedAt: savedAt ?? new Date().toISOString(),
        game,
      },
    };
  } catch {
    return { envelope: null, error: t("Could not read that file as JSON.") };
  }
}

export function formatSavedAt(savedAt: string): string {
  try {
    const date = new Date(savedAt);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Unknown time";
  }
}

export const SAVE_KEYS = { AUTO_KEY, BACKUP_KEY } as const;
