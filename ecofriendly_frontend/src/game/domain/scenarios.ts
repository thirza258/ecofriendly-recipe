/**
 * Scenarios: a complete set of rules together with goals and ways to lose.
 *
 * This module holds the file format and the checks. The templates built into
 * the game are in scenarioTemplates.ts.
 */
import { t } from "../i18n";
import { migrate } from "./configuration/configMigration";
import { readSnapshot } from "./configuration/configReader";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type FailureType,
  type ObjectiveType,
  type RulesetSnapshot,
  type ScenarioDefinition,
  type ScenarioFailure,
  type ScenarioObjective,
} from "./configuration/configTypes";
import { THEME_OPTIONS, type ThemeId } from "./configuration/paramRegistry";
import { amount, line, listOf, nullable, oneOf, safeId, shape, stamp, whole } from "./configuration/readers";
import { HEX_COLOR, checksum, exportText, own, parseImportText, type PlainRecord } from "./configuration/safeData";
import { FAILURE_TYPES, OBJECTIVE_TYPES, describeObjective } from "./goals";
import { compileRuleset } from "./configuration/configResolver";

export const SCENARIO_FORMAT = "dinnerbits-scenario";
export const SCENARIO_TEXT = { name: 60, description: 600, author: 60, version: 20 } as const;
export const MAX_GOALS = 12;
/** Issue paths of a scenario's own fields start with this. */
export const SCENARIO_PATH = "scenario/";

export const SCENARIO_ICONS = [
  ["pot", "Pot"],
  ["star", "Star"],
  ["trophy", "Trophy"],
  ["heart", "Heart"],
  ["flame", "Flame"],
  ["leaf", "Leaf"],
  ["coin", "Coin"],
  ["clock", "Clock"],
  ["sparkle", "Sparkle"],
  ["moon", "Moon"],
  ["people", "Guests"],
  ["notebook", "Notebook"],
] as const;

const readObjective = shape<ScenarioObjective>({
  id: safeId,
  type: oneOf(Object.keys(OBJECTIVE_TYPES) as ObjectiveType[]),
  target: amount(0, 1e9, 1),
  byDay: whole(0, 10_000, 0),
  subject: line(80, ""),
});
const readFailure = shape<ScenarioFailure>({
  id: safeId,
  type: oneOf(Object.keys(FAILURE_TYPES) as FailureType[]),
  value: amount(0, 1e9, 0),
});
export const readObjectives = listOf(readObjective, MAX_GOALS);
export const readFailures = listOf(readFailure, MAX_GOALS);

const readThumbnail = shape<ScenarioDefinition["thumbnail"]>({
  theme: oneOf(Object.keys(THEME_OPTIONS) as ThemeId[], "cozy_cottage"),
  accent: (value) => (typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : "#ffc857"),
  icon: oneOf(
    SCENARIO_ICONS.map(([id]) => id as string),
    "pot",
  ),
});

const readMeta = shape<Omit<ScenarioDefinition, "ruleset">>({
  id: safeId,
  name: line(SCENARIO_TEXT.name, ""),
  description: line(SCENARIO_TEXT.description, ""),
  author: line(SCENARIO_TEXT.author, ""),
  version: line(SCENARIO_TEXT.version, "1.0.0"),
  thumbnail: (value) => readThumbnail(value ?? {}) ?? readThumbnail({}),
  parentId: nullable(safeId),
  schemaVersion: whole(1, CONFIG_SCHEMA_VERSION, CONFIG_SCHEMA_VERSION),
  gameVersion: line(20, GAME_VERSION),
  createdAt: stamp,
  updatedAt: stamp,
  checksum: line(40, ""),
  objectives: readObjectives,
  winMode: oneOf(["all", "any"] as const, "all"),
  failures: readFailures,
  seedMode: oneOf(["random", "fixed", "daily"] as const, "random"),
  seed: whole(1, 2_000_000_000, 1),
  eventSeed: whole(0, 2_000_000_000, 0),
});

export type ScenarioResult =
  | { ok: true; scenario: ScenarioDefinition; issues: ConfigIssue[] }
  | { ok: false; error: string };

/** Read a stored or imported scenario. Unknown fields never get through. */
export function readScenario(raw: unknown): ScenarioResult {
  const damaged = { ok: false, error: t("This scenario is damaged or incomplete.") } as const;
  const migrated = migrate(raw);
  if (!migrated.ok) return { ok: false, error: t(migrated.error) };
  const meta = readMeta(migrated.data);
  if (!meta) return damaged;
  const issues: ConfigIssue[] = [];
  const ruleset = readSnapshot(migrated.data.ruleset, issues);
  if (!ruleset) return damaged;
  return {
    ok: true,
    issues,
    scenario: {
      ...meta,
      name: meta.name || t("Unnamed scenario"),
      schemaVersion: CONFIG_SCHEMA_VERSION,
      checksum: checksum(ruleset),
      ruleset,
    },
  };
}

export const scenarioRecord = (scenario: ScenarioDefinition): PlainRecord => ({ format: SCENARIO_FORMAT, ...scenario });

export const exportScenario = (scenario: ScenarioDefinition): string => exportText(scenarioRecord(scenario));

export function parseScenarioFile(text: string): ScenarioResult {
  const parsed = parseImportText(text);
  if (!parsed.ok) return { ok: false, error: t(parsed.error) };
  if (parsed.value.format !== SCENARIO_FORMAT) {
    return { ok: false, error: t("This file is not a DinnerBits scenario.") };
  }
  return readScenario(parsed.value);
}

export type ScenarioGoals = Pick<ScenarioDefinition, "objectives" | "winMode" | "failures">;

const goalPath = (id: string) => `${SCENARIO_PATH}goals/${id}`;
const failurePath = (id: string) => `${SCENARIO_PATH}failures/${id}`;

/**
 * Check goals against each other and against the rules. The rules themselves
 * are checked separately by validateSnapshot.
 */
export function validateGoals(goals: ScenarioGoals, ruleset: RulesetSnapshot): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const error = (path: string, message: string) => issues.push({ severity: "error", path, message });
  const warn = (path: string, message: string) => issues.push({ severity: "warning", path, message });
  const { params, content } = ruleset;
  const { objectives, failures } = goals;
  const lastDay = failures.find((failure) => failure.type === "days")?.value ?? Infinity;
  const ids = new Set<string>();

  for (const objective of objectives) {
    const path = goalPath(objective.id);
    const info = own(OBJECTIVE_TYPES, objective.type);
    if (!info) {
      error(path, t("Unknown goal: {id}.", { id: objective.type }));
      continue;
    }
    if (ids.has(objective.id)) error(path, t("Two goals share the ID {id}.", { id: objective.id }));
    ids.add(objective.id);
    if (!(objective.target >= info.min && objective.target <= info.max)) {
      error(path, t("{name} must be between {min} and {max}.", { name: t(info.label), min: info.min, max: info.max }));
    }
    if (info.subject) {
      const list = info.subject === "customer" ? content.customers : content.ingredients;
      const subject = (list as ReadonlyArray<{ id: string; enabled?: boolean }>).find((entry) => entry.id === objective.subject);
      const stocked = content.start.stock.some((item) => item.ingredientId === objective.subject && item.quantity > 0);
      if (!subject) {
        error(path, info.subject === "customer" ? t("Choose a guest for this goal.") : t("Choose an ingredient for this goal."));
      } else if (subject.enabled === false && !stocked) {
        error(
          path,
          info.subject === "customer"
            ? t("This guest is switched off and will never visit.")
            : t("This ingredient is switched off and cannot be bought."),
        );
      }
    }
    const { byDay } = objective;
    if (byDay > lastDay) warn(path, t("The run ends on day {day}, before this deadline.", { day: lastDay }));
    const available = byDay > 0 ? Math.min(byDay, lastDay) : lastDay;
    if (objective.type === "survive" && objective.target > available) {
      error(path, t("There are only {count} days for this goal.", { count: available }));
    }
    const { dailyOrders } = params.limits;
    if (
      (objective.type === "serve" || objective.type === "perfect" || objective.type === "guest") &&
      dailyOrders > 0 &&
      objective.target > dailyOrders * available
    ) {
      error(path, t("The daily order limit allows only {count} orders until then.", { count: dailyOrders * available }));
    }
    if (goals.winMode === "any" && info.standing && byDay === 0) {
      warn(path, t("One goal is enough to win, and this one can hold on the first day. Give it a deadline."));
    }
    if (objective.type === "noClosures" && params.time.closing === "continuous") {
      warn(path, t("This restaurant never closes, so this goal is always met."));
    }
  }

  const types = new Set<string>();
  for (const failure of failures) {
    const path = failurePath(failure.id);
    const info = own(FAILURE_TYPES, failure.type);
    if (!info) {
      error(path, t("Unknown way to lose: {id}.", { id: failure.type }));
      continue;
    }
    if (types.has(failure.type)) warn(path, t("This way to lose is listed twice. The stricter one decides."));
    types.add(failure.type);
    if (!(failure.value >= info.min && failure.value <= info.max)) {
      error(path, t("{name} must be between {min} and {max}.", { name: t(info.label), min: info.min, max: info.max }));
    }
    if (failure.type === "reputation" && params.difficulty.reputationPenalty === 0) {
      warn(path, t("Reputation never falls with these rules, so this cannot happen."));
    }
  }

  if (objectives.length === 0) {
    warn(`${SCENARIO_PATH}goals`, t("Without goals the scenario cannot be won. It simply goes on."));
  } else if (
    goals.winMode === "all" &&
    objectives.every((objective) => own(OBJECTIVE_TYPES, objective.type)?.standing && objective.byDay === 0)
  ) {
    warn(
      `${SCENARIO_PATH}goals`,
      t("Every goal only has to hold, so the first day can already win. Add a goal such as surviving for some days."),
    );
  }
  return issues;
}

/** One line for lists: the goals, or a note that there are none. */
export function goalSummary(scenario: Pick<ScenarioDefinition, "objectives" | "ruleset">): string {
  if (scenario.objectives.length === 0) return t("Free play without goals");
  const rules = compileRuleset(scenario.ruleset);
  return scenario.objectives.map((objective) => describeObjective(objective, rules)).join(" · ");
}
