/** Shortcuts for building rules and custom games in tests. */
import { baseSnapshot } from "../../src/game/domain/configuration/configDefaults";
import { compileRuleset } from "../../src/game/domain/configuration/configResolver";
import type {
  RulesetContent,
  RulesetSnapshot,
  ScenarioFailure,
  ScenarioObjective,
} from "../../src/game/domain/configuration/configTypes";
import { PARAM_BY_PATH, withOverrides, type ParamOverrides } from "../../src/game/domain/configuration/paramRegistry";
import { createRun, type StartRunOptions } from "../../src/game/domain/runs";
import type { ServiceSession } from "../../src/game/domain/service";

export function rulesWith(
  params: ParamOverrides = {},
  change?: (content: RulesetContent) => void,
): RulesetSnapshot {
  for (const [group, values] of Object.entries(params)) {
    for (const key of Object.keys(values ?? {})) {
      if (!PARAM_BY_PATH.has(`${group}.${key}`)) throw new Error(`There is no setting ${group}.${key}.`);
    }
  }
  const snapshot = baseSnapshot();
  change?.(snapshot.content);
  return { params: withOverrides(snapshot.params, params), content: snapshot.content };
}

export function options(snapshot: RulesetSnapshot, extra: Partial<StartRunOptions> = {}): StartRunOptions {
  return {
    profileId: "profile_test",
    profileName: "Test rules",
    snapshot,
    packages: [],
    slotId: "slot_test",
    name: "Test game",
    chefName: "Ada",
    restaurantName: "Test Kitchen",
    seedMode: "fixed",
    seed: 4242,
    eventSeed: 0,
    ...extra,
  };
}

export function goals(
  objectives: Array<Partial<ScenarioObjective> & Pick<ScenarioObjective, "type">>,
  failures: Array<Partial<ScenarioFailure> & Pick<ScenarioFailure, "type">> = [],
  winMode: "all" | "any" = "all",
) {
  return {
    objectives: objectives.map((entry, index) => ({ id: `goal_${index}`, target: 1, byDay: 0, subject: "", ...entry })),
    failures: failures.map((entry, index) => ({ id: `limit_${index}`, value: 0, ...entry })),
    winMode,
  };
}

/** A started run with the session its service calls need. */
export function begin(snapshot: RulesetSnapshot, extra: Partial<StartRunOptions> = {}) {
  const started = createRun(options(snapshot, extra));
  const rules = compileRuleset(started.run.snapshot);
  const session: ServiceSession = { rules, goals: started.run };
  return { ...started, rules, session };
}

const CLOCK_FIELDS = new Set(["createdAt", "updatedAt", "savedAt", "completedAt", "lastSavedAt"]);

/** Plain copy without wall-clock times, which may differ between equal games. */
export function timeless<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (key, entry) => (CLOCK_FIELDS.has(key) ? undefined : entry))) as T;
}
