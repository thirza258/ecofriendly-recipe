/** Compares a running game with the current version of the rules it came from. */
import { diffSnapshots, type DiffEntry } from "./configuration/configDiff";
import type { GameRun, RulesetSnapshot } from "./configuration/configTypes";
import { withRetiredContent } from "./runs";

/** Settings that only shape the first morning of a game. */
const FIRST_MORNING = new Set([
  "economy.startingCoins",
  "progression.startingLevel",
  "progression.startingReputation",
  "restaurant.name",
]);

/** What applying `source` would change in this game. */
export function pendingRuleChanges(run: Pick<GameRun, "snapshot">, source: RulesetSnapshot): DiffEntry[] {
  return diffSnapshots(run.snapshot, withRetiredContent(source, run.snapshot)).filter(
    (entry) => !FIRST_MORNING.has(entry.path) && !entry.path.startsWith("content/start"),
  );
}
