import {
  MODIFIER_LABELS,
  changedFactors,
  type ModifierKey,
  type ModifierSource,
} from "../../domain/world";
import { influenceNotes } from "../../domain/effectText";
import type { GameProgress } from "../../domain/types";
import { useRules } from "../../hooks/useRules";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";

/** Whether a higher value helps the player. Busier rooms are neither. */
const GOOD_WHEN_HIGH: Partial<Record<ModifierKey, boolean>> = {
  patience: true,
  rewards: true,
  tips: true,
  drain: false,
  prices: false,
  decay: false,
};

function toneOf(key: ModifierKey, factor: number): string {
  const good = GOOD_WHEN_HIGH[key];
  if (good === undefined) return "text-tide-300";
  return factor > 1 === good ? "text-sage-300" : "text-tomato-400";
}

/** Everything that currently bends the rules, one row per cause. */
export function ModifierList({ sources, game }: { sources: readonly ModifierSource[]; game: GameProgress }) {
  const rules = useRules();
  if (sources.length === 0) {
    return (
      <p className="text-[0.62rem] text-cream-300/60">{t("Nothing special affects service right now.")}</p>
    );
  }
  return (
    <ul className="space-y-1">
      {sources.map((source) => {
        const factors = changedFactors(source);
        const notes = influenceNotes(source, game, rules);
        return (
          <li
            key={`${source.kind}-${source.id}`}
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border border-white/8 bg-black/15 px-2 py-1 text-[0.62rem]"
            style={{ borderLeft: `3px solid ${source.accent}` }}
          >
            <span className="inline-flex items-center gap-1 font-bold text-cream-100/90">
              <PixelIcon name={source.icon} size={9} style={{ color: source.accent }} />
              {source.kind === "pace" ? t(source.label) : source.label}
            </span>
            {factors.length + notes.length === 0 && (
              <span className="text-cream-300/55">{t("No effect on service")}</span>
            )}
            {factors.map(([key, factor]) => (
              <span key={key} className={toneOf(key, factor)}>
                {t(MODIFIER_LABELS[key])} ×{Number(factor.toFixed(2))}
              </span>
            ))}
            {notes.map((note) => (
              <span key={note} className="text-tide-300">
                {note}
              </span>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
