import type { FlavorKey, FlavorTarget, FlavorVector, Grade } from "../../domain/types";
import { GRADE_COLORS, GRADE_LABELS, gradeForScore } from "../../domain/flavorEngine";
import { targetFocusFlavors, targetMidpoint } from "../../domain/orders";
import { FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

export function FlavorPips({
  flavor,
  value,
  size = 6,
  showNumber = false,
}: {
  flavor: FlavorKey;
  value: number;
  size?: number;
  showNumber?: boolean;
}) {
  const { flavors } = useRules();
  const color = flavors[flavor].color;
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={t("{flavor}: {value} of 5", { flavor: flavors[flavor].label, value })}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className="block border border-black/40"
          style={{
            width: size,
            height: size,
            background: index < value ? color : "rgba(255,255,255,0.09)",
            boxShadow: index < value ? `0 0 5px ${color}44` : "none",
          }}
        />
      ))}
      {showNumber && (
        <span className="ml-0.5 min-w-[0.7rem] text-[0.62rem] font-bold text-cream-200/80">
          {value}
        </span>
      )}
    </span>
  );
}

export function FlavorRow({
  flavor,
  value,
  target,
  showNumbers = true,
  compact = false,
}: {
  flavor: FlavorKey;
  value: number;
  target?: FlavorTarget[FlavorKey];
  showNumbers?: boolean;
  compact?: boolean;
}) {
  const meta = useRules().flavors[flavor];
  const showTarget = Boolean(target && target.weight >= 0.6);
  return (
    <div className="flex items-center gap-1.5" aria-label={t("{flavor}: {value} of 5", { flavor: meta.label, value })}>
      <span className="w-3 flex-none" style={{ color: meta.color }}>
        <FlavorIcon flavor={flavor} size={compact ? 10 : 12} />
      </span>
      <span
        className={`flex-none text-cream-300/70 ${
          compact ? "w-7 text-[0.55rem]" : "w-9 text-[0.62rem]"
        } font-bold uppercase tracking-wide`}
      >
        {compact ? (meta.renamed ? meta.short : t(meta.short)) : meta.label}
      </span>
      <div className={`meter-track relative flex-1 ${compact ? "h-1.5" : ""}`}>
        <div
          className="meter-fill"
          style={{
            width: `${(value / 5) * 100}%`,
            background: meta.color,
            boxShadow: value > 0 ? `0 0 8px ${meta.color}30` : "none",
          }}
        />
        {showTarget && target && (
          <div
            className="meter-target"
            style={{
              left: `${(target.min / 5) * 100}%`,
              width: `${Math.max(2, ((target.max - target.min) / 5) * 100)}%`,
            }}
            title={t("Target {min}–{max}", { min: target.min, max: target.max })}
          />
        )}
      </div>
      {showNumbers && (
        <span
          className={`flex-none text-right font-bold ${
            compact ? "w-2.5 text-[0.58rem]" : "w-3 text-[0.65rem]"
          }`}
          style={{ color: value > 0 ? meta.color : "rgba(248,237,207,0.24)" }}
        >
          {value}
        </span>
      )}
    </div>
  );
}

export function FlavorRows({
  flavors,
  target,
  showNumbers = true,
  compact = false,
  className = "",
}: {
  flavors: FlavorVector;
  target?: FlavorTarget;
  showNumbers?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { visibleFlavors } = useRules();
  return (
    <div className={`grid gap-y-1 ${compact ? "gap-x-2" : "gap-x-3"} ${className}`}>
      {visibleFlavors.map((flavor) => (
        <FlavorRow
          key={flavor}
          flavor={flavor}
          value={flavors[flavor]}
          target={target?.[flavor]}
          showNumbers={showNumbers}
          compact={compact}
        />
      ))}
    </div>
  );
}

export function TargetFlavorChips({
  target,
  showWeights = false,
  size = 11,
  limit,
}: {
  target: FlavorTarget;
  showWeights?: boolean;
  size?: number;
  limit?: number;
}) {
  const rules = useRules();
  const focus = targetFocusFlavors(target, 0.6).filter((flavor) =>
    rules.visibleFlavors.includes(flavor),
  );
  const shown = limit ? focus.slice(0, limit) : focus;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shown.map((flavor) => {
        const meta = rules.flavors[flavor];
        const range = target[flavor];
        return (
          <span
            key={flavor}
            className="inline-flex items-center gap-1 border px-1 py-0.5 text-[0.61rem]"
            style={{
              borderColor: `${meta.color}55`,
              background: `${meta.color}12`,
              color: meta.color,
              borderRadius: 2,
            }}
            title={t("{flavor}: {min}–{max} (weight {weight})", {
              flavor: meta.label,
              min: range.min,
              max: range.max,
              weight: range.weight.toFixed(2),
            })}
          >
            <FlavorIcon flavor={flavor} size={size} />
            <span className="font-bold uppercase tracking-wide">{meta.label}</span>
            <span className="text-cream-100/80">
              {range.min === range.max ? range.min : `${range.min}–${range.max}`}
            </span>
            {showWeights && range.weight >= 1.3 && (
              <PixelIcon name="star" size={7} className="ml-0.5 opacity-80" />
            )}
          </span>
        );
      })}
    </div>
  );
}

export function GradeStamp({
  grade,
  score,
  size = "md",
}: {
  grade: Grade;
  score?: number;
  size?: "sm" | "md" | "lg";
}) {
  const color = GRADE_COLORS[grade];
  const sizes = {
    sm: "text-[0.58rem] px-1.5 py-0.5",
    md: "text-[0.68rem] px-2 py-1",
    lg: "text-[0.82rem] px-2.5 py-1.5",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 border-2 border-black/50 font-bold uppercase tracking-wide ${sizes[size]}`}
      style={{
        background: `${color}22`,
        color,
        boxShadow: `inset 0 1px 0 ${color}22`,
        borderRadius: 2,
      }}
    >
      <span>{GRADE_LABELS[grade]}</span>
      {score !== undefined && (
        <span className="font-arcade text-[0.5em] opacity-90">{score}</span>
      )}
    </span>
  );
}

export function MatchBadge({ score }: { score: number }) {
  const color = GRADE_COLORS[gradeForScore(score, useRules())];
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[0.6rem] uppercase tracking-wider text-cream-300/60">
        {t("Match")}
      </span>
      <span
        className="font-arcade text-[0.65rem]"
        style={{ color, textShadow: "0 2px 0 rgba(0,0,0,0.4)" }}
        aria-label={t("Predicted match {score} percent", { score })}
      >
        {score}%
      </span>
    </div>
  );
}

export function FlavorSummary({
  flavors,
  compact = false,
}: {
  flavors: FlavorVector;
  compact?: boolean;
}) {
  const rules = useRules();
  const ranked = rules.visibleFlavors.filter((flavor) => flavors[flavor] >= 2).sort(
    (a, b) => flavors[b] - flavors[a],
  );
  if (ranked.length === 0) {
    return <span className="text-[0.68rem] text-cream-300/50">{t("A blank plate.")}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {ranked.slice(0, 4).map((flavor) => (
        <span
          key={flavor}
          className={`inline-flex items-center gap-1 border px-1.5 py-0.5 ${
            compact ? "text-[0.58rem]" : "text-[0.65rem]"
          }`}
          style={{
            color: rules.flavors[flavor].color,
            borderColor: `${rules.flavors[flavor].color}44`,
            background: `${rules.flavors[flavor].color}0f`,
            borderRadius: 2,
          }}
        >
          <FlavorIcon flavor={flavor} size={9} />
          {rules.flavors[flavor].label} {flavors[flavor]}
        </span>
      ))}
    </div>
  );
}

export function TargetRangeText({ target }: { target: FlavorTarget }) {
  const rules = useRules();
  const focus = targetFocusFlavors(target, 0.8);
  return (
    <span className="text-[0.65rem] text-cream-300/60">
      {focus
        .map((flavor) => {
          const range = target[flavor];
          const mid = targetMidpoint(range);
          return `${rules.flavors[flavor].label} ${range.min}–${range.max} (≈${mid})`;
        })
        .join(" · ")}
    </span>
  );
}
