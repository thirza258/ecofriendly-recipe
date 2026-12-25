import { useGameStore } from "../../stores/gameStore";
import { useRules } from "../../hooks/useRules";
import { CustomerSprite } from "../../sprites/sprites";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { FlavorSummary, GradeStamp } from "./FlavorUI";
import { t } from "../../i18n";

export function ServeResultCard() {
  const lastServe = useGameStore((state) => state.lastServe);
  const clear = useGameStore((state) => state.clearLastServe);
  const rules = useRules();
  if (!lastServe) return null;
  const archetype = rules.customerById[lastServe.archetypeId];
  const { record, evaluation, reward } = lastServe;
  const color =
    record.grade === "perfect"
      ? "#ffc857"
      : record.grade === "terrible"
        ? "#e4574f"
        : "#8fbf7f";

  return (
    <div
      className="anim-bounce-in fixed bottom-[4.6rem] left-2 right-2 z-[45] sm:left-auto sm:right-3 sm:bottom-3 sm:w-[21.5rem]"
      role="status"
      aria-live="polite"
    >
      <div
        className="pixel-panel relative overflow-hidden"
        style={{
          borderColor: "rgba(0,0,0,0.7)",
          boxShadow: `0 5px 0 rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08), 0 0 30px ${color}18`,
        }}
      >
        <div
          className="h-1"
          style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
        />
        {record.grade === "perfect" && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 10 }, (_, index) => (
              <span
                key={index}
                className="absolute block h-1 w-1"
                style={{
                  left: `${8 + index * 9}%`,
                  top: "-4px",
                  background: ["#ffc857", "#8fbf7f", "#6cc7c3", "#ffb3cf"][index % 4],
                  animation: `confetti-fall ${1.8 + (index % 3) * 0.35}s steps(8) ${index * 0.08}s infinite`,
                }}
              />
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 border-b border-black/30 bg-black/20 px-3 py-2">
          <div className="flex h-9 w-9 flex-none items-center justify-center border border-black/40 bg-black/25">
            {archetype && (
              <CustomerSprite variant={archetype.sprite} outfit={archetype.outfit} drawing={archetype.drawing} size={26} alt={archetype.name} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-arcade text-[0.5rem] text-cream-300/60">
              {t("ORDER COMPLETE")}
            </div>
            <div className="truncate text-[0.85rem] font-bold text-cream-100">
              {archetype?.name ?? record.customerName}
            </div>
          </div>
          <GradeStamp grade={record.grade} score={record.score} size="sm" />
          <button
            type="button"
            onClick={clear}
            className="text-cream-300/50 hover:text-cream-100"
            aria-label={t("Dismiss result")}
          >
            <PixelIcon name="close" size={9} />
          </button>
        </div>
        <div className="px-3 py-2.5">
          <p className="text-[0.78rem] italic leading-snug text-cream-200/85">
            “{evaluation.feedback}”
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <FlavorSummary flavors={record.flavors} compact />
            <div
              className="flex flex-none items-center gap-1 text-[0.82rem] font-bold"
              style={{ color: reward.coins > 0 ? "#ffc857" : "#e4574f" }}
            >
              <PixelIcon name="coin" size={11} />
              +{reward.coins}
            </div>
          </div>
          {record.synergies.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {record.synergies.map((synergy) => (
                <span
                  key={synergy}
                  className="inline-flex items-center gap-1 border border-plum-400/20 bg-plum-400/8 px-1.5 py-0.5 text-[0.58rem] text-plum-300"
                >
                  <PixelIcon name="sparkle" size={7} />
                  {synergy}
                </span>
              ))}
            </div>
          )}
          {record.ingredients.length > 0 && (
            <div className="mt-2 flex items-center gap-1 border-t border-white/5 pt-1.5">
              {record.ingredients.slice(0, 6).map((ingredient) => {
                const definition = rules.ingredientById[ingredient.ingredientId];
                return (
                  <span
                    key={ingredient.ingredientId}
                    title={`${ingredient.name} ×${ingredient.quantity}`}
                    className="opacity-85"
                  >
                    {definition ? (
                      <IngredientIcon ingredient={definition} size={14} />
                    ) : (
                      <PixelIcon name="bag" size={12} />
                    )}
                  </span>
                );
              })}
              <span className="ml-auto text-[0.56rem] text-cream-300/45">
                {t("quality")} {Math.round(record.quality * 100)}%
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
