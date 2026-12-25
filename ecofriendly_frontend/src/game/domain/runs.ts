/**
 * Configured games: how they start, and how their rules can be replaced.
 *
 * A run carries its own frozen copy of the rules. Editing or deleting the
 * profile, scenario, or package it came from never reaches back into it.
 */
import type { Language } from "../i18n";
import type { GameProgress, ProgressionTree } from "./types";
import { freezeSnapshot } from "./configuration/configDefaults";
import { compileRuleset } from "./configuration/configResolver";
import type {
  GameRun,
  RulesetContent,
  RulesetSnapshot,
  ScenarioDefinition,
  SeedMode,
} from "./configuration/configTypes";
import { CONTENT_LIMITS, CONTENT_LISTS, idFieldOf, type ContentListKey } from "./configuration/contentSchema";
import { checksum, isPlainRecord, own, type PlainRecord } from "./configuration/safeData";
import { initialGoals } from "./goals";
import { makeSeed } from "./rng";
import { openFirstDay, type Notice } from "./service";
import { applyLevelUnlocks, createCustomGame, createEmptySlot } from "./simulation";
import { stationCount } from "./upgrades";

/** Where a set of rules comes from, with any content packages already merged in. */
export interface RuleSource {
  profileId: string;
  profileName: string;
  snapshot: RulesetSnapshot;
  packages: GameRun["packages"];
}

export interface StartRunOptions extends RuleSource {
  slotId: string;
  name: string;
  chefName: string;
  restaurantName: string;
  seedMode: SeedMode;
  /** Used by the "fixed" mode. */
  seed: number;
  /** Separate seed for events and weather. 0 follows the main seed. */
  eventSeed: number;
  /** Goals of a scenario. Left out for free play. */
  scenario?: Pick<ScenarioDefinition, "objectives" | "winMode" | "failures">;
  now?: Date;
}

/** Local calendar date, so a daily seed changes at the player's midnight. */
function calendarDate(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const MAX_SEED = 2_000_000_000;

export function resolveSeed(mode: SeedMode, seed: number, now = new Date()): number {
  if (mode === "fixed") return Math.max(1, Math.min(MAX_SEED, Math.round(seed)));
  if (mode === "daily") return 1 + (makeSeed("daily", calendarDate(now)) % MAX_SEED);
  return Math.floor(Math.random() * (MAX_SEED - 1)) + 1;
}

export interface StartedRun {
  run: GameRun;
  game: GameProgress;
  notices: Notice[];
}

export function createRun(options: StartRunOptions): StartedRun {
  const now = options.now ?? new Date();
  const snapshot = freezeSnapshot(structuredClone(options.snapshot));
  const rules = compileRuleset(snapshot);
  const goals = options.scenario ?? { objectives: [], winMode: "all" as const, failures: [] };
  const run: GameRun = {
    slotId: options.slotId,
    name: options.name,
    kind: options.scenario ? "scenario" : "profile",
    profileId: options.profileId,
    profileName: options.profileName,
    snapshot,
    checksum: checksum(snapshot),
    seedMode: options.seedMode,
    objectives: structuredClone(goals.objectives),
    winMode: goals.winMode,
    failures: structuredClone(goals.failures),
    packages: structuredClone(options.packages),
    createdAt: now.toISOString(),
  };
  const seed = resolveSeed(options.seedMode, options.seed, now);
  let game = createCustomGame(
    {
      chefName: options.chefName,
      restaurantName: options.restaurantName,
      seed,
      eventSeed: options.eventSeed > 0 ? options.eventSeed : seed,
    },
    rules,
  );
  if (game.ext) game = { ...game, ext: { ...game.ext, goals: initialGoals(run) } };
  const opened = openFirstDay(game, { rules, goals: run });
  return { run, game: opened.game, notices: opened.notices };
}

/** Every text and key in `value`, which includes the ID of everything it mentions. */
function collectTexts(value: unknown, found: Set<string>): Set<string> {
  if (typeof value === "string") {
    found.add(value);
    // Dish keys join ingredient IDs with "+".
    if (value.includes("+")) for (const part of value.split("+")) found.add(part);
  } else if (Array.isArray(value)) {
    for (const item of value) collectTexts(item, found);
  } else if (isPlainRecord(value)) {
    for (const key of Object.keys(value)) {
      collectTexts(key, found);
      collectTexts(value[key], found);
    }
  }
  return found;
}

/**
 * Learned skills that `next` no longer offers, in switched-off copies of their
 * paths. The path itself may live on without them, so the copies get their own ID.
 */
function retiredSkills(
  next: readonly ProgressionTree[],
  previous: readonly ProgressionTree[],
  learned: readonly string[],
): ProgressionTree[] {
  const offered = new Set(next.flatMap((tree) => tree.nodes.map((node) => node.id)));
  const taken = new Set([...next, ...previous].map((tree) => tree.id));
  return previous.flatMap((tree) => {
    const nodes = tree.nodes.filter((node) => learned.includes(node.id) && !offered.has(node.id));
    if (nodes.length === 0) return [];
    let { id } = tree;
    if (next.some((entry) => entry.id === id)) {
      const stem = `${id.slice(0, 60)}_retired`;
      id = stem;
      for (let number = 2; taken.has(id); number++) id = `${stem}_${number}`;
      taken.add(id);
    }
    const kept = new Set(nodes.map((node) => node.id));
    return [
      {
        ...tree,
        id,
        enabled: false,
        nodes: nodes.map((node) => ({ ...node, requires: node.requires.filter((required) => kept.has(required)) })),
      },
    ];
  });
}

/**
 * Content of `next` plus what only `previous` knows, switched off, so a game
 * that already uses a removed ingredient, employee, or skill keeps it. With
 * `game`, only entries that game mentions are kept. Without it, all are.
 */
export function withRetiredContent(
  next: RulesetSnapshot,
  previous: RulesetSnapshot,
  game?: GameProgress,
): RulesetSnapshot {
  const removed = CONTENT_LISTS.map((list) => {
    const key = idFieldOf(list);
    const known = new Set((next.content[list] as unknown as PlainRecord[]).map((entry) => entry[key]));
    const entries = (previous.content[list] as unknown as PlainRecord[]).filter((entry) => !known.has(entry[key]));
    return { list, key, entries };
  });
  const used = game ? collectTexts(game, new Set()) : null;
  const skills = game && retiredSkills(next.content.trees, previous.content.trees, game.ext?.skills ?? []);
  if (used && skills) collectTexts(skills, used);
  // Skill paths are kept skill by skill. See above.
  const isUsed = (list: ContentListKey, id: unknown) =>
    used === null || (list !== "trees" && used.has(id as string));
  if (used) {
    // A kept guest needs its traits and a kept ingredient its category, and so on.
    for (let size = -1; size !== used.size; ) {
      size = used.size;
      for (const { list, key, entries } of removed) {
        for (const entry of entries) if (isUsed(list, entry[key])) collectTexts(entry, used);
      }
    }
  }

  const content = { ...next.content } as Record<ContentListKey, unknown> & RulesetContent;
  for (const { list, key, entries } of removed) {
    const retired = entries
      .filter((entry) => isUsed(list, entry[key]))
      .slice(0, CONTENT_LIMITS.retiredEntries)
      .map((entry) => ({ ...entry, enabled: false }));
    if (retired.length > 0) content[list] = [...(next.content[list] as unknown[]), ...retired] as never;
  }
  if (skills && skills.length > 0) content.trees = [...next.content.trees, ...skills];
  content.locales = { ...next.content.locales };
  for (const language of Object.keys(previous.content.locales) as Language[]) {
    const current = next.content.locales[language];
    const kept = Object.entries(previous.content.locales[language] ?? {}).filter(
      ([source]) => own(current, source) === undefined && (used === null || used.has(source)),
    );
    if (kept.length > 0) content.locales[language] = { ...current, ...Object.fromEntries(kept) };
  }
  return { params: next.params, content };
}

/**
 * Give a running game newer rules, on the player's explicit request.
 *
 * Settings that only shape a new game, such as starting coins or stock, have
 * no effect. Progress is never taken away: levels stay, and busy stations
 * remain until they are empty.
 */
export function applyRulesToRun(
  run: GameRun,
  game: GameProgress,
  source: RuleSource,
): { run: GameRun; game: GameProgress } {
  const snapshot = freezeSnapshot(structuredClone(withRetiredContent(source.snapshot, run.snapshot, game)));
  const rules = compileRuleset(snapshot);
  const nextRun: GameRun = {
    ...run,
    profileId: source.profileId,
    profileName: source.profileName,
    snapshot,
    checksum: checksum(snapshot),
    packages: structuredClone(source.packages),
  };
  const levelled = applyLevelUnlocks(game, game.level, rules).game;
  const busy = levelled.slots.reduce((last, slot) => (slot.visitId ? Math.max(last, slot.index + 1) : last), 0);
  const count = Math.max(stationCount(levelled, rules), busy);
  const slots = Array.from({ length: count }, (_, index) => levelled.slots[index] ?? createEmptySlot(index));
  return { run: nextRun, game: { ...levelled, slots } };
}
