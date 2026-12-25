import { useMemo } from "react";
import {
  DIFFICULTY_LEVELS,
  applyDifficultyLevel,
  challengeRating,
  matchingLevel,
} from "../../domain/configuration/difficultySummary";
import { PARAM_BY_PATH } from "../../domain/configuration/paramRegistry";
import { t } from "../../i18n";
import { useEditor } from "./editor";

/** Challenge in one line, with its scale. */
export function ChallengeMeter() {
  const { snapshot } = useEditor();
  const rating = useMemo(() => challengeRating(snapshot), [snapshot]);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[0.72rem]">
        <span className="text-cream-200/80">{t("Estimated challenge")}</span>
        <strong className="text-cream-100">
          {t(rating.label)} <span className="font-normal text-cream-300/65">{rating.score}/100</span>
        </strong>
      </div>
      <div
        className="relative mt-1 h-2 border border-black/50 bg-black/40"
        role="meter"
        aria-label={t("Estimated challenge")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rating.score}
        aria-valuetext={t(rating.label)}
      >
        <div className="h-full bg-ember-500" style={{ width: `${rating.score}%` }} />
        <span className="absolute -inset-y-0.5 w-px bg-cream-100/70" style={{ left: "40%" }} title={t("Story Mode")} />
      </div>
    </div>
  );
}

/** Ready-made difficulty levels and what each dimension adds to the challenge. */
export function DifficultyPanel() {
  const { snapshot, edit, jump } = useEditor();
  const rating = useMemo(() => challengeRating(snapshot), [snapshot]);
  const level = matchingLevel(snapshot.params);
  return (
    <section className="pixel-panel-soft space-y-3 p-2.5" aria-label={t("Difficulty at a glance")}>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Difficulty level")}>
        {DIFFICULTY_LEVELS.map((item) => (
          <button
            key={item.id}
            type="button"
            title={t(item.help)}
            aria-pressed={level?.id === item.id}
            className={`pixel-btn pixel-btn-sm ${level?.id === item.id ? "pixel-btn-primary" : ""}`}
            onClick={() => edit((rules) => applyDifficultyLevel(rules, item))}
          >
            {t(item.label)}
          </button>
        ))}
        {!level && <span className="pixel-chip pixel-chip-active">{t("Custom mix")}</span>}
      </div>
      <p className="text-[0.68rem] leading-snug text-cream-300/70">
        {level ? t(level.help) : t("Each part of the difficulty is set on its own below.")}
      </p>
      <ChallengeMeter />
      <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {rating.dimensions.map(({ path, hardness }) => {
          const label = t(PARAM_BY_PATH.get(path)?.definition.label ?? path);
          const word = hardness > 0.02 ? t("harder") : hardness < -0.02 ? t("easier") : t("as in Story Mode");
          return (
            <li key={path}>
              <button
                type="button"
                className="focus-ring grid w-full grid-cols-[1fr_6rem] items-center gap-2 text-left text-[0.68rem] text-cream-200/80 hover:text-cream-100"
                onClick={() => jump(path)}
                aria-label={`${label}: ${word}`}
              >
                <span className="truncate">{label}</span>
                <span className="relative h-2.5 bg-black/30" aria-hidden="true">
                  <span className="absolute inset-y-0 left-1/2 w-px bg-cream-100/40" />
                  <span
                    className={`absolute inset-y-0.5 ${hardness > 0 ? "rounded-r bg-ember-500" : "rounded-l bg-tide-500"}`}
                    style={{ width: `${Math.abs(hardness) * 50}%`, [hardness > 0 ? "left" : "right"]: "50%" }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[0.66rem] text-cream-300/60">{t("Left of the line is easier than Story Mode, right is harder.")}</p>
    </section>
  );
}
