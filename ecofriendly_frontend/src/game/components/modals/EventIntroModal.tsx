import { useGameStore } from "../../stores/gameStore";
import { formatDay } from "../../domain/config";
import { currentSeason, currentWeather, modifierSources, todaysEvents } from "../../domain/world";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { ModifierList } from "../ui/ModifierList";
import { GoalList } from "../run/GoalList";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

function ModifierChips() {
  const event = useGameStore((state) => state.progress?.event);
  if (!event) return null;
  const modifiers: Array<{ label: string; color: string }> = [];
  if (event.spawnMultiplier > 1.08) modifiers.push({ label: t("Busier dining room"), color: "#6cc7c3" });
  else if (event.spawnMultiplier < 0.92) modifiers.push({ label: t("Quieter dining room"), color: "#8a7aa8" });
  if (event.patienceMultiplier < 0.97) modifiers.push({ label: t("Guests less patient"), color: "#e4574f" });
  else if (event.patienceMultiplier > 1.03) modifiers.push({ label: t("Guests more patient"), color: "#8fbf7f" });
  if (event.rewardMultiplier > 1.01) {
    modifiers.push({
      label: t("Rewards +{percent}%", {
        percent: Math.round((event.rewardMultiplier - 1) * 100),
      }),
      color: "#ffc857",
    });
  }
  if (event.freshnessBonus > 0) modifiers.push({ label: t("Fresher ingredients"), color: "#8fbf7f" });
  if (event.freshnessBonus < 0) modifiers.push({ label: t("Stock loses freshness"), color: "#f28b50" });
  if (event.forceArchetype) modifiers.push({ label: t("A special guest is expected"), color: "#b07acc" });
  if (modifiers.length === 0) modifiers.push({ label: t("No special modifiers"), color: "#cbb894" });
  return (
    <div className="flex flex-wrap gap-1">
      {modifiers.map((modifier) => (
        <span
          key={modifier.label}
          className="border px-1.5 py-0.5 text-[0.56rem]"
          style={{
            color: modifier.color,
            borderColor: `${modifier.color}44`,
            background: `${modifier.color}10`,
          }}
        >
          {modifier.label}
        </span>
      ))}
    </div>
  );
}

export function EventIntroModal() {
  const open = useGameStore((state) => state.eventIntroOpen);
  const dismiss = useGameStore((state) => state.dismissEventIntro);
  const openHelp = useGameStore((state) => state.setHelpOpen);
  const progress = useGameStore((state) => state.progress);
  const run = useGameStore((state) => state.run);
  const rules = useRules();
  const event = progress?.event;
  if (!progress || !event) return null;
  const seasonal = progress.seasonal
    .map((id) => rules.ingredientById[id])
    .filter(Boolean);
  const seasonalPercent = Math.round((rules.params.economy.seasonalPay - 1) * 100);
  const weather = currentWeather(progress, rules);
  const season = currentSeason(progress, rules);
  // An event that starts later is still announced in the morning.
  const wholeDay = { ...progress, timeMinute: event.startMinute ?? progress.timeMinute };
  const staffCount = Object.keys(progress.employees).length;
  const { description } = rules.params.restaurant;

  return (
    <Modal
      open={open}
      title={t("Day {day} · {event}", { day: formatDay(progress.day), event: rules.text(event.title) })}
      subtitle={progress.restaurantName}
      icon={event.icon}
      onClose={dismiss}
      size="md"
      accent={event.accent}
      footer={
        <>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost"
            onClick={() => openHelp(true)}
          >
            <PixelIcon name="help" size={9} />
            {t("How to play")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={dismiss}>
            <PixelIcon name="bell" size={10} />
            {t("Open the doors")}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className="flex h-14 w-14 flex-none items-center justify-center border-2 border-black/40"
          style={{ color: event.accent, background: `${event.accent}12` }}
        >
          <PixelIcon name={event.icon} size={28} />
        </div>
        <div className="min-w-0">
          <p className="text-[0.8rem] leading-relaxed text-cream-200/85">
            {rules.text(event.description)}
          </p>
          <p className="mt-2 flex items-start gap-1.5 border-l-2 border-white/15 pl-2 text-[0.68rem] italic leading-snug text-cream-300/55">
            <PixelIcon name="sparkle" size={8} className="mt-0.5 flex-none text-ember-400/70" />
            {rules.text(event.hint)}
          </p>
        </div>
      </div>

      {run && progress.day === 1 && (
        <div className="mt-3 space-y-2">
          {description && <p className="text-[0.78rem] leading-relaxed text-cream-200/85">{rules.text(description)}</p>}
          <GoalList run={run} progress={progress} rules={rules} />
        </div>
      )}

      <div className="mt-3">
        <div className="micro-label mb-1 text-cream-300/45">{t("Today's conditions")}</div>
        {progress.ext ? (
          <ModifierList sources={modifierSources(wholeDay, rules)} game={progress} />
        ) : (
          <ModifierChips />
        )}
      </div>

      {progress.ext && (
        <div className="mt-2 space-y-1 text-[0.66rem] leading-snug text-cream-200/75">
          {weather && <p>{weather.description}</p>}
          {season && (
            <p>
              {t("{season}, day {day} of {total}. {description}", {
                season: season.name,
                day: progress.ext.seasonDay,
                total: season.days,
                description: season.description,
              })}
            </p>
          )}
          {todaysEvents(progress)
            .slice(1)
            .map((extra) => (
              <p key={extra.id}>
                <strong style={{ color: extra.accent }}>{rules.text(extra.title)}</strong>:{" "}
                {rules.text(extra.description)}
              </p>
            ))}
        </div>
      )}

      {seasonal.length > 0 && (
        <div className="mt-3 border border-white/8 bg-white/[0.02] p-2">
          <div className="micro-label mb-1 flex items-center gap-1 text-cream-300/45">
            <PixelIcon name="leaf" size={8} className="text-sage-300" />
            {t("In season today")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {seasonal.map((ingredient) => (
              <span
                key={ingredient.id}
                className="inline-flex items-center gap-1 border border-sage-400/20 bg-sage-400/[0.06] px-1.5 py-0.5 text-[0.58rem] text-cream-200/70"
                title={
                  seasonalPercent === 8
                    ? t("Seasonal ingredients add 8% to dish value")
                    : t("Seasonal ingredients add {percent}% to dish value", {
                        percent: seasonalPercent,
                      })
                }
              >
                <IngredientIcon ingredient={ingredient} size={14} />
                {ingredient.name}
              </span>
            ))}
          </div>
          <p className="mt-1 text-[0.52rem] text-cream-300/30">
            {t("Seasonal ingredients earn a small bonus and start the day fresher.")}
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/5 pt-2 text-[0.56rem] text-cream-300/35">
        <span className="flex items-center gap-1">
          <PixelIcon name="coin" size={8} className="text-ember-400/70" />
          {t("{count} coins", { count: progress.coins })}
        </span>
        <span className="flex items-center gap-1">
          <PixelIcon name="star" size={8} className="text-ember-400/70" />
          {t("{stars}/5 stars", { stars: progress.stars })}
        </span>
        <span className="flex items-center gap-1">
          <PixelIcon name="people" size={8} className="text-tide-300/70" />
          {t("{count} staff", { count: staffCount })}
        </span>
        {staffCount > 0 && (
          <span className="text-cream-300/25">{t("salaries paid at closing")}</span>
        )}
      </div>
    </Modal>
  );
}
