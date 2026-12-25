import type { GameRun, Ruleset } from "../../domain/configuration/configTypes";
import {
  OBJECTIVE_TYPES,
  describeFailure,
  describeObjective,
  failureStanding,
  objectiveHolds,
  objectiveValue,
} from "../../domain/goals";
import type { GameProgress } from "../../domain/types";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { t } from "../../i18n";

const STATES: Record<"done" | "failed" | "holding" | "open", { icon: IconName; tone: string; label: string }> = {
  done: { icon: "check", tone: "text-sage-300", label: "Done" },
  failed: { icon: "close", tone: "text-tomato-400", label: "Out of reach" },
  holding: { icon: "check", tone: "text-tide-300", label: "Holds so far" },
  open: { icon: "clock", tone: "text-cream-300/75", label: "In progress" },
};

const show = (value: number) => String(Math.round(value * 10) / 10);

/** Goals with their progress, and how close the run is to losing. */
export function GoalList({
  run,
  progress,
  rules,
}: {
  run: Pick<GameRun, "objectives" | "failures" | "winMode">;
  progress: GameProgress;
  rules: Ruleset;
}) {
  const states = new Map(progress.ext?.goals.map((state) => [state.id, state]));
  return (
    <div className="space-y-2 text-[0.72rem]">
      {run.objectives.length > 0 && (
        <section aria-label={t("Goals")}>
          <h4 className="mb-1 text-[0.68rem] font-bold text-cream-300/80">
            {run.winMode === "all" ? t("Reach every goal") : t("Reach one goal")}
          </h4>
          <ul className="space-y-1">
            {run.objectives.map((objective) => {
              const state = states.get(objective.id);
              const { standing } = OBJECTIVE_TYPES[objective.type];
              const holds = Boolean(standing) && objectiveHolds(objective, progress);
              const kind = state?.done ? "done" : state?.failed ? "failed" : holds ? "holding" : "open";
              const look = STATES[kind];
              const value = objectiveValue(objective, progress);
              const share = Math.min(100, (value / Math.max(1, objective.target)) * 100);
              return (
                <li key={objective.id} className="border border-white/10 bg-black/15 px-2 py-1">
                  <div className="flex items-start gap-1.5">
                    <PixelIcon name={look.icon} size={9} className={`mt-1 flex-none ${look.tone}`} alt={t(look.label)} />
                    <span className="min-w-0 flex-1 leading-snug text-cream-100/90">{describeObjective(objective, rules)}</span>
                    {objective.type !== "noClosures" && (
                      <span className="flex-none tabular-nums text-cream-300/80">
                        {show(value)}/{objective.target}
                      </span>
                    )}
                  </div>
                  {!standing && kind !== "done" && (
                    <div className="mt-1 h-1 bg-black/40" aria-hidden="true">
                      <div className="h-full bg-ember-400" style={{ width: `${share}%` }} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {run.failures.length > 0 && (
        <section aria-label={t("Ways to lose")}>
          <h4 className="mb-1 text-[0.68rem] font-bold text-cream-300/80">{t("You lose if")}</h4>
          <ul className="space-y-1">
            {run.failures.map((failure) => {
              const standing = failureStanding(failure, progress);
              const near = standing !== null && failure.type !== "reputation" && standing.now >= standing.limit * 0.7;
              return (
                <li key={failure.id} className="flex items-start gap-1.5 border border-white/10 bg-black/15 px-2 py-1">
                  <PixelIcon name="flame" size={9} className={`mt-1 flex-none ${near ? "text-tomato-400" : "text-cream-300/60"}`} />
                  <span className="min-w-0 flex-1 leading-snug text-cream-100/90">{describeFailure(failure)}</span>
                  {standing && (
                    <span className={`flex-none tabular-nums ${near ? "font-bold text-tomato-400" : "text-cream-300/80"}`}>
                      {failure.type === "reputation" ? t("now {count}", { count: standing.now }) : `${standing.now}/${standing.limit}`}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
