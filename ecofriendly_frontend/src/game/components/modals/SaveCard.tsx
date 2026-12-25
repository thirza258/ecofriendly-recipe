import { formatCoins, levelTitle } from "../../domain/config";
import { OFFICIAL_RULES } from "../../domain/configuration/configResolver";
import type { MetaSummary } from "../../domain/types";
import { t } from "../../i18n";
import { formatSavedAt } from "../../services/saveService";
import { PixelIcon, StarRating } from "../../sprites/icons";

/** A saved restaurant with one button, or a note that there is none. */
export function SaveCard({
  label,
  description,
  summary,
  action = t("Load"),
  disabled = false,
  onSelect,
}: {
  label: string;
  description?: string;
  summary: MetaSummary | null;
  action?: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  if (!summary) {
    return (
      <div className="flex min-h-[7rem] flex-col items-center justify-center border-2 border-dashed border-white/10 bg-black/10 p-3 text-center">
        <PixelIcon name="save" size={20} className="text-cream-300/20" />
        <div className="mt-1.5 text-[0.72rem] font-bold text-cream-300/40">
          {t("{label} is empty", { label })}
        </div>
        <div className="mt-0.5 text-[0.55rem] text-cream-300/30">{description}</div>
      </div>
    );
  }
  return (
    <div className="border-2 border-white/10 bg-white/[0.025] p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="border border-black/40 bg-black/20 px-1 py-0.5 font-arcade text-[0.42rem] text-ember-300/70">
          {label.toUpperCase()}
        </span>
        <span className="ml-auto text-[0.5rem] text-cream-300/35">
          {formatSavedAt(summary.savedAt)}
        </span>
      </div>
      <div className="mt-2 font-arcade text-[0.62rem] leading-relaxed text-cream-100">
        {summary.restaurantName}
      </div>
      <div className="mt-0.5 text-[0.6rem] text-cream-300/45">
        {t("Chef {name}", { name: summary.chefName })} ·{" "}
        {t("Day {day}", { day: summary.day })} · {levelTitle(summary.level, OFFICIAL_RULES)}
      </div>
      <div className="mt-2 flex items-center gap-2 border-t border-white/5 pt-1.5">
        <div className="flex items-center gap-1 text-[0.68rem] font-bold text-ember-300">
          <PixelIcon name="coin" size={9} />
          {formatCoins(summary.coins)}
        </div>
        <StarRating stars={summary.stars} size={8} />
        <button
          type="button"
          onClick={onSelect}
          disabled={disabled}
          className="pixel-btn pixel-btn-primary pixel-btn-sm ml-auto"
        >
          {action}
        </button>
      </div>
    </div>
  );
}
