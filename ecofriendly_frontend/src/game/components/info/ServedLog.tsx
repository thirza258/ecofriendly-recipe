import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useRules } from "../../hooks/useRules";
import { formatGameClock } from "../../domain/config";
import type { ServedRecord } from "../../domain/types";
import { CustomerSprite } from "../../sprites/sprites";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import {
  FlavorRows,
  GradeStamp,
  TargetFlavorChips,
} from "../ui/FlavorUI";
import { t } from "../../i18n";

type LogFilter = "all" | "perfect" | "learning";

function LogEntry({ record }: { record: ServedRecord }) {
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const rules = useRules();
  const archetype = rules.customerById[record.archetypeId];
  return (
    <details className="group border border-white/5 bg-white/[0.02]">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-1.5 py-1 hover:bg-white/[0.03]">
        <div className="flex h-7 w-7 flex-none items-center justify-center border border-black/40 bg-black/20">
          {archetype && (
            <CustomerSprite variant={archetype.sprite} outfit={archetype.outfit} drawing={archetype.drawing} size={21} alt={archetype.name} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate text-[0.65rem] font-bold text-cream-100/85">
              {record.customerName}
            </span>
            {record.perfect && (
              <PixelIcon name="sparkle" size={6} className="text-ember-400" />
            )}
          </div>
          <div className="truncate text-[0.5rem] text-cream-300/35">
            {t("Day {day} · {time} · {minutes}m", {
              day: record.day,
              time: formatGameClock(record.servedAtMinute),
              minutes: record.timeTakenMinutes,
            })}
          </div>
        </div>
        <GradeStamp grade={record.grade} score={record.score} size="sm" />
        <div className="flex w-10 flex-none items-center justify-end gap-0.5 text-[0.62rem] font-bold text-ember-300">
          <PixelIcon name="coin" size={8} />+{record.coins}
        </div>
        <PixelIcon
          name="right"
          size={7}
          className="flex-none text-cream-300/20 transition group-open:rotate-90"
        />
      </summary>
      <div className="border-t border-white/5 px-2 py-1.5">
        <p className="text-[0.64rem] italic leading-snug text-cream-200/65">
          “{record.riddle}”
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <TargetFlavorChips target={record.target} limit={3} size={8} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1">
          {record.ingredients.map((ingredient) => {
            const definition = rules.ingredientById[ingredient.ingredientId];
            return (
              <span
                key={`${record.id}-${ingredient.ingredientId}`}
                className="inline-flex items-center gap-1 border border-white/10 bg-black/15 px-1 py-0.5"
                title={t("{ingredient} ×{quantity} · freshness {freshness}%", {
                  ingredient: ingredient.name,
                  quantity: ingredient.quantity,
                  freshness: Math.round(ingredient.freshness),
                })}
              >
                {definition && <IngredientIcon ingredient={definition} size={13} />}
                <span className="text-[0.53rem] text-cream-200/65">
                  {ingredient.name}
                </span>
                <span className="text-[0.48rem] text-cream-300/35">
                  ×{ingredient.quantity}
                </span>
              </span>
            );
          })}
        </div>

        <div className="mt-2 border border-white/5 bg-black/10 p-1.5">
          <FlavorRows
            flavors={record.flavors}
            target={record.target}
            showNumbers={showNumbers}
            compact
            className="grid-cols-2"
          />
        </div>

        <p className="mt-2 border-l-2 border-ember-400/30 pl-2 text-[0.6rem] leading-relaxed text-cream-300/55">
          “{record.feedback}”
        </p>

        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.5rem] text-cream-300/30">
          <span>
            {t("patience {remaining}/{max}s", {
              remaining: record.patienceRemaining,
              max: record.patienceMax,
            })}
          </span>
          <span>{t("quality")} {Math.round(record.quality * 100)}%</span>
          {record.sustainable && <span className="text-sage-300/70">{t("eco-conscious plate")}</span>}
          {record.synergies.length > 0 && (
            <span className="text-sage-300/70">{t("synergy:")} {record.synergies.join(", ")}</span>
          )}
          {record.conflicts.length > 0 && (
            <span className="text-tomato-400/70">{t("conflict:")} {record.conflicts.join(", ")}</span>
          )}
        </div>
      </div>
    </details>
  );
}

export function ServedLog() {
  const progress = useGameStore((state) => state.progress);
  const [filter, setFilter] = useState<LogFilter>("all");
  const learningBelow = useRules().params.scoring.good;
  const records = useMemo(() => {
    if (!progress) return [];
    const reversed = [...progress.servedLog].reverse();
    if (filter === "perfect") return reversed.filter((record) => record.perfect);
    if (filter === "learning")
      return reversed.filter((record) => record.score < learningBelow);
    return reversed;
  }, [progress, filter, learningBelow]);

  if (!progress) return null;
  const perfectCount = progress.servedLog.filter((record) => record.perfect).length;
  const learningCount = progress.servedLog.filter((record) => record.score < learningBelow).length;
  let lastDay: number | null = null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none items-center gap-1 border-b border-black/30 bg-black/10 px-2 py-1.5">
        <PixelIcon name="list" size={9} className="text-tide-300" />
        <span className="text-[0.56rem] text-cream-300/45">
          {t("{count} dishes recorded", { count: progress.servedLog.length })}
        </span>
        <div className="ml-auto flex gap-1">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`pixel-chip py-0.5 ${filter === "all" ? "pixel-chip-active" : ""}`}
          >
            {t("All")}
          </button>
          <button
            type="button"
            onClick={() => setFilter("perfect")}
            className={`pixel-chip py-0.5 ${filter === "perfect" ? "pixel-chip-active" : ""}`}
          >
            {t("Perfect")} {perfectCount}
          </button>
          <button
            type="button"
            onClick={() => setFilter("learning")}
            className={`pixel-chip py-0.5 ${filter === "learning" ? "pixel-chip-active" : ""}`}
          >
            {t("Learning")} {learningCount}
          </button>
        </div>
      </div>

      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-1.5">
        {records.length === 0 ? (
          <div className="flex h-full min-h-[12rem] flex-col items-center justify-center text-center">
            <div className="flex h-14 w-14 items-center justify-center border-2 border-dashed border-white/10 text-cream-300/20">
              <PixelIcon name="book" size={25} />
            </div>
            <div className="mt-2 text-[0.8rem] font-bold text-cream-300/45">
              {progress.servedLog.length === 0
                ? t("No plates in the log yet.")
                : t("No entries match this filter.")}
            </div>
            <p className="mt-1 max-w-[14rem] text-[0.6rem] leading-relaxed text-cream-300/30">
              {t("Every served dish is recorded here with its ingredients, flavors, score, payment, and the guest's own words.")}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {records.slice(0, 40).map((record) => {
              const showDay = lastDay !== record.day;
              lastDay = record.day;
              return (
                <div key={record.id}>
                  {showDay && (
                    <div className="mb-1 mt-1.5 flex items-center gap-1.5 first:mt-0">
                      <span className="micro-label text-cream-300/30">
                        {t("Day {day}", { day: record.day })}
                      </span>
                      <div className="h-px flex-1 bg-white/5" />
                    </div>
                  )}
                  <LogEntry record={record} />
                </div>
              );
            })}
            {records.length > 40 && (
              <div className="py-2 text-center text-[0.52rem] text-cream-300/30">
                {t("Showing the 40 most recent entries.")}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
