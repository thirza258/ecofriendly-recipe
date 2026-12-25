/**
 * Objectives, win conditions, and failure conditions of a scenario.
 *
 * Goals are read from the progress alone, so a reloaded or replayed run always
 * reaches the same verdict.
 */
import type { CustomProgress, GameProgress, GoalState } from "./types";
import type {
  FailureType,
  GameRun,
  ObjectiveType,
  Ruleset,
  ScenarioFailure,
  ScenarioObjective,
} from "./configuration/configTypes";
import { emptyTotals, profitMargin } from "./bookkeeping";
import { t } from "../i18n";

export type RunGoals = Pick<GameRun, "objectives" | "winMode" | "failures">;

export interface ObjectiveInfo {
  label: string;
  /** Shown while editing a scenario. */
  help: string;
  /** True when the goal has to keep holding instead of being reached once. */
  standing?: boolean;
  subject?: "customer" | "ingredient";
  default: number;
  min: number;
  max: number;
}

export const OBJECTIVE_TYPES: Record<ObjectiveType, ObjectiveInfo> = {
  earn: { label: "Earn coins", help: "Coins earned from guests over the whole run.", default: 2000, min: 1, max: 10_000_000 },
  reputation: { label: "Reach a reputation", help: "Reached once is enough.", default: 300, min: 1, max: 20_000 },
  stars: { label: "Reach a star rating", help: "Reached once is enough.", default: 3, min: 2, max: 5 },
  serve: { label: "Serve guests", help: "Dishes served over the whole run.", default: 30, min: 1, max: 100_000 },
  satisfaction: { label: "Keep satisfaction high", help: "Average score of every dish served, after at least five dishes.", standing: true, default: 75, min: 1, max: 100 },
  perfect: { label: "Cook perfect dishes", help: "Perfect dishes over the whole run.", default: 10, min: 1, max: 10_000 },
  eco: { label: "Keep the eco score high", help: "Average eco score of every closed day.", standing: true, default: 80, min: 1, max: 100 },
  survive: { label: "Survive for a number of days", help: "Days closed without failing.", default: 7, min: 1, max: 1000 },
  margin: { label: "Keep a profit margin", help: "Profit as a share of income over every closed day.", standing: true, default: 20, min: 1, max: 95 },
  guest: { label: "Serve one guest", help: "Visits from this guest that you serve.", subject: "customer", default: 3, min: 1, max: 1000 },
  ingredient: { label: "Cook with an ingredient", help: "Units of this ingredient used in dishes.", subject: "ingredient", default: 20, min: 1, max: 10_000 },
  noClosures: { label: "Never close early", help: "Closing the restaurant before the last seating breaks this goal.", standing: true, default: 0, min: 0, max: 0 },
};

export interface FailureInfo {
  label: string;
  help: string;
  default: number;
  min: number;
  max: number;
}

export const FAILURE_TYPES: Record<FailureType, FailureInfo> = {
  bankruptcy: { label: "Bankruptcy", help: "The till cannot cover the evening's costs.", default: 0, min: 0, max: 0 },
  reputation: { label: "Reputation falls to", help: "Counts once reputation has been above this value.", default: 0, min: 0, max: 20_000 },
  losses: { label: "Losing days in a row", help: "Days that end with a loss, without a break.", default: 3, min: 1, max: 365 },
  lostGuests: { label: "Guests lost", help: "Guests at a table who left without being served.", default: 20, min: 1, max: 10_000 },
  waste: { label: "Ingredients wasted", help: "Wasted units over the whole run.", default: 50, min: 1, max: 100_000 },
  days: { label: "Out of time after day", help: "The run is lost if the goals are not met by the end of this day.", default: 14, min: 1, max: 1000 },
};

/** Days that have been played to closing time. */
export function completedDays(game: Pick<GameProgress, "day" | "pendingReport">): number {
  return game.day - 1 + (game.pendingReport ? 1 : 0);
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Current value of an objective, in the same unit as its target. */
export function objectiveValue(objective: ScenarioObjective, game: GameProgress): number {
  const { stats } = game;
  switch (objective.type) {
    case "earn":
      return stats.totalCoinsEarned;
    case "reputation":
      return game.reputation;
    case "stars":
      return game.stars;
    case "serve":
      return stats.served;
    case "perfect":
      return stats.perfect;
    case "satisfaction":
      return stats.satisfactionCount > 0
        ? oneDecimal(stats.satisfactionSum / stats.satisfactionCount)
        : 0;
    case "eco": {
      const { days, eco } = game.ext?.totals ?? emptyTotals();
      return days > 0 ? oneDecimal(eco / days) : 0;
    }
    case "survive":
      return completedDays(game);
    case "margin":
      return profitMargin(game.ext?.totals ?? emptyTotals());
    case "guest":
      return game.relationships[objective.subject]?.visits ?? 0;
    case "ingredient":
      return game.ext?.ingredientsUsed[objective.subject] ?? 0;
    case "noClosures":
      return game.ext?.daysClosedEarly ?? 0;
  }
}

/** Whether an objective's condition holds right now, with enough evidence. */
export function objectiveHolds(objective: ScenarioObjective, game: GameProgress): boolean {
  if (objective.type === "noClosures") return (game.ext?.daysClosedEarly ?? 0) === 0;
  if (objective.type === "satisfaction" && game.stats.satisfactionCount < 5) return false;
  if ((objective.type === "eco" || objective.type === "margin") && completedDays(game) < 1) {
    return false;
  }
  return objectiveValue(objective, game) >= objective.target;
}

export function initialGoals(goals: RunGoals): GoalState[] {
  return goals.objectives.map(({ id }) => ({ id, done: false, failed: false, day: null }));
}

function updateGoal(
  objective: ScenarioObjective,
  previous: GoalState,
  game: GameProgress,
): GoalState {
  if (previous.done || previous.failed) return previous;
  const holds = objectiveHolds(objective, game);
  const expired = objective.byDay > 0 && completedDays(game) >= objective.byDay;
  if (objective.type === "noClosures" && !holds) return { ...previous, failed: true, day: game.day };
  // Standing goals are only settled by their deadline; until then they can still slip.
  const settles = OBJECTIVE_TYPES[objective.type].standing ? expired : true;
  if (holds && settles) return { ...previous, done: true, day: game.day };
  return expired ? { ...previous, failed: true, day: game.day } : previous;
}

function goalSatisfied(objective: ScenarioObjective, state: GoalState, game: GameProgress): boolean {
  if (state.done) return true;
  if (state.failed || objective.byDay > 0) return false;
  return Boolean(OBJECTIVE_TYPES[objective.type].standing) && objectiveHolds(objective, game);
}

function brokenLimit(failures: readonly ScenarioFailure[], game: GameProgress): FailureType | null {
  const ext = game.ext as CustomProgress;
  for (const { type, value } of failures) {
    const broken =
      (type === "bankruptcy" && ext.insolvent) ||
      (type === "reputation" && game.reputation <= value && ext.peakReputation > value) ||
      (type === "losses" && ext.lossStreak >= value) ||
      (type === "lostGuests" && game.stats.failed >= value) ||
      (type === "waste" && game.stats.waste >= value);
    if (broken) return type;
  }
  return null;
}

/** How close the run is to a limit, as "now" of "limit". Null when there is nothing to count. */
export function failureStanding(
  { type, value }: ScenarioFailure,
  game: GameProgress,
): { now: number; limit: number } | null {
  switch (type) {
    case "bankruptcy":
      return null;
    case "reputation":
      return { now: game.reputation, limit: value };
    case "losses":
      return { now: game.ext?.lossStreak ?? 0, limit: value };
    case "lostGuests":
      return { now: game.stats.failed, limit: value };
    case "waste":
      return { now: game.stats.waste, limit: value };
    case "days":
      return { now: completedDays(game), limit: value };
  }
}

export interface GoalUpdate {
  game: GameProgress;
  /** Objectives completed by this update. */
  completed: ScenarioObjective[];
  /** True when this update decided the run. */
  decided: boolean;
}

/** Re-check every goal and decide whether the run is won, lost, or still open. */
export function applyGoals(game: GameProgress, goals: RunGoals): GoalUpdate {
  const { ext } = game;
  if (!ext || ext.outcome !== "playing" || (goals.objectives.length === 0 && goals.failures.length === 0)) {
    return { game, completed: [], decided: false };
  }
  const before = new Map(ext.goals.map((state) => [state.id, state]));
  const states = goals.objectives.map((objective, index) =>
    updateGoal(objective, before.get(objective.id) ?? initialGoals(goals)[index], game),
  );
  const completed = goals.objectives.filter(
    (objective, index) => states[index].done && !before.get(objective.id)?.done,
  );

  let outcome: CustomProgress["outcome"] = "playing";
  let reason = "";
  const limit = brokenLimit(goals.failures, game);
  if (limit) {
    outcome = "lost";
    reason = limit;
  } else if (goals.objectives.length > 0) {
    const met = goals.objectives.map((objective, index) =>
      goalSatisfied(objective, states[index], game),
    );
    const reached = states.some((state) => state.done);
    const all = goals.winMode === "all";
    // Goals that merely hold cannot win a run that has not really begun.
    const won = (all ? met.every(Boolean) : met.some(Boolean)) && (reached || completedDays(game) >= 1);
    const outOfReach = all ? states.some((state) => state.failed) : states.every((state) => state.failed);
    if (won) {
      outcome = "won";
    } else if (outOfReach) {
      outcome = "lost";
      reason = "unreachable";
    }
  }
  if (outcome === "playing") {
    const deadline = goals.failures.find((failure) => failure.type === "days");
    if (deadline && completedDays(game) >= deadline.value) {
      outcome = "lost";
      reason = "days";
    }
  }

  const changed =
    outcome !== "playing" ||
    ext.goals.length !== states.length ||
    states.some((state, index) => state !== ext.goals[index]);
  if (!changed) return { game, completed, decided: false };
  return {
    game: { ...game, ext: { ...ext, goals: states, outcome, outcomeReason: reason } },
    completed,
    decided: outcome !== "playing",
  };
}

/** One line of text for an objective, in the player's language. */
export function describeObjective(objective: ScenarioObjective, rules: Ruleset): string {
  const { target, subject, byDay } = objective;
  const text = (() => {
    switch (objective.type) {
      case "earn":
        return t("Earn {count} coins", { count: target });
      case "reputation":
        return t("Reach {count} reputation", { count: target });
      case "stars":
        return t("Reach {count} stars", { count: target });
      case "serve":
        return t("Serve {count} guests", { count: target });
      case "satisfaction":
        return t("Keep average satisfaction at {count} or higher", { count: target });
      case "perfect":
        return t("Cook {count} perfect dishes", { count: target });
      case "eco":
        return t("Keep the average eco score at {count} or higher", { count: target });
      case "survive":
        return t("Survive {count} days", { count: target });
      case "margin":
        return t("Keep a profit margin of {count}% or higher", { count: target });
      case "guest":
        return t("Serve {name} {count} times", {
          name: rules.customerById[subject]?.name ?? subject,
          count: target,
        });
      case "ingredient":
        return t("Cook with {count} units of {name}", {
          name: rules.ingredientById[subject]?.name ?? subject,
          count: target,
        });
      case "noClosures":
        return t("Never close early");
    }
  })();
  return byDay > 0 ? t("{goal} (by day {day})", { goal: text, day: byDay }) : text;
}

export function describeFailure(failure: ScenarioFailure): string {
  const { value } = failure;
  switch (failure.type) {
    case "bankruptcy":
      return t("The restaurant goes bankrupt");
    case "reputation":
      return value > 0
        ? t("Reputation falls to {count}", { count: value })
        : t("Reputation falls to zero");
    case "losses":
      return t("{count} losing days in a row", { count: value });
    case "lostGuests":
      return t("{count} guests leave unserved", { count: value });
    case "waste":
      return t("{count} ingredients are wasted", { count: value });
    case "days":
      return t("Day {day} ends without a win", { day: value });
  }
}

/** Why a finished run ended the way it did. */
export function describeOutcome(ext: Pick<CustomProgress, "outcome" | "outcomeReason">, goals: RunGoals): string {
  if (ext.outcome === "won") {
    return goals.winMode === "all" || goals.objectives.length < 2
      ? t("Every goal is met.")
      : t("One of the goals is met.");
  }
  if (ext.outcomeReason === "unreachable") return t("A goal can no longer be reached.");
  const failure = goals.failures.find((entry) => entry.type === ext.outcomeReason);
  return failure ? describeFailure(failure) : "";
}
