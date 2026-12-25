import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  formatCoins,
  formatDay,
  formatGameClock,
  effectiveGameSpeed,
  gameSpeedOptions,
  levelTitle,
  starProgress,
  timeOfDayLabel,
  xpProgress,
} from "../../domain/config";
import { formatUnit } from "../../domain/configuration/paramFormat";
import { reputationPenaltyForLostCustomer } from "../../domain/economy";
import { influenceNotes } from "../../domain/effectText";
import { flowRate } from "../../domain/service";
import {
  MODIFIER_LABELS,
  changedFactors,
  modifierSources,
  onBreak,
} from "../../domain/world";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { seatCapacity } from "../../domain/upgrades";
import { ConfirmDialog } from "../ui/Modal";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

function SaveDot() {
  const status = useGameStore((state) => state.saveStatus);
  const saveNow = useGameStore((state) => state.saveNow);
  const colors = {
    idle: "bg-cream-300/30",
    saving: "bg-ember-400 anim-pulse-soft",
    saved: "bg-sage-400",
    error: "bg-tomato-500",
  };
  const label =
    status.state === "saved"
      ? t("Saved just now")
      : status.state === "saving"
        ? t("Saving…")
        : status.state === "error"
          ? t("Save error")
          : t("Save game");
  return (
    <button
      type="button"
      onClick={() => saveNow()}
      className="group flex items-center gap-1.5 border border-white/10 bg-black/20 px-1.5 py-1 text-[0.6rem] text-cream-300/60 transition hover:border-white/25 hover:text-cream-100"
      title={label}
      aria-label={label}
    >
      <span className={`h-1.5 w-1.5 ${colors[status.state]}`} />
      <PixelIcon name="save" size={10} className="hidden sm:block" />
      <span className="hidden xl:inline">
        {status.state === "saved"
          ? t("Saved")
          : status.state === "error"
            ? t("Save!")
            : t("Save")}
      </span>
    </button>
  );
}

/** Weather, season, and pace of a configured game, always in view. */
function ConditionStrip() {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  if (!progress) return null;
  const sources = modifierSources(progress, rules).filter((source) => source.kind !== "event");
  if (sources.length === 0) return null;
  return (
    <div className="hide-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto text-[0.54rem]">
      {sources.map((source) => (
        <span
          key={source.kind}
          className="inline-flex flex-none items-center gap-1"
          style={{ color: source.accent }}
          title={[
            ...changedFactors(source).map(([key, factor]) => `${t(MODIFIER_LABELS[key])} ×${Number(factor.toFixed(2))}`),
            ...influenceNotes(source, progress, rules),
          ].join(" · ")}
        >
          <PixelIcon name={source.icon} size={8} />
          {source.kind === "pace" ? t(source.label) : source.label}
        </span>
      ))}
    </div>
  );
}

export function TopBar() {
  const progress = useGameStore((state) => state.progress);
  const setPaused = useGameStore((state) => state.setPaused);
  const closeDay = useGameStore((state) => state.closeDay);
  const speed = useSettingsStore((state) => state.gameSpeed);
  const setSpeed = useSettingsStore((state) => state.setGameSpeed);
  const passTime = useGameStore((state) => state.passTime);
  const run = useGameStore((state) => state.run);
  const rules = useRules();
  const [confirmClose, setConfirmClose] = useState(false);

  const waitingCount = useMemo(
    () => progress?.customers.filter((customer) => customer.state === "waiting").length ?? 0,
    [progress?.customers],
  );

  if (!progress) return null;
  const phase = timeOfDayLabel(progress.timeMinute);
  const xp = xpProgress(progress.reputation, progress.level, rules);
  const starInfo = starProgress(progress.reputation, rules);
  const event = progress.event;
  const activeCooks = progress.slots.filter((slot) => slot.visitId !== null).length;

  const { time } = rules.params;
  const speeds = gameSpeedOptions(rules);
  const effectiveSpeed = effectiveGameSpeed(speed, rules);
  /** Turn-based and manual games move the clock only on request. */
  const clockStands = flowRate(rules) === 0;
  const lostGuestPenalty = Math.abs(reputationPenaltyForLostCustomer(rules));

  const cycleSpeed = () => {
    const index = speeds.indexOf(effectiveSpeed);
    setSpeed(speeds[(index + 1) % speeds.length]);
  };

  const requestClose = () => {
    if (waitingCount > 0 || activeCooks > 0) {
      setConfirmClose(true);
    } else {
      closeDay(true);
    }
  };

  const confirmMessage = [
    waitingCount > 0
      ? lostGuestPenalty === 4
        ? t("{count} waiting guests will leave unserved (−4 reputation each).", {
            count: waitingCount,
          })
        : t("{count} waiting guests will leave unserved (−{penalty} reputation each).", {
            count: waitingCount,
            penalty: lostGuestPenalty,
          })
      : null,
    activeCooks > 0
      ? t("{count} active dishes will be discarded and counted as waste.", {
          count: activeCooks,
        })
      : null,
    t("You will see the daily report before the next day begins."),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <header className="relative z-30 flex-none border-b-2 border-black bg-[#1a1125]/95 shadow-[0_3px_0_rgba(0,0,0,0.25)] backdrop-blur">
        <div className="flex min-h-[3.25rem] items-center gap-1.5 px-1.5 py-1 sm:gap-2 sm:px-3">
          <div className="flex flex-none items-center gap-1.5">
            <div className="flex h-8 w-8 items-center justify-center border-2 border-black bg-ember-500 text-[#2a1a0d] shadow-[0_3px_0_rgba(0,0,0,0.35)]">
              <PixelIcon name="pot" size={17} />
            </div>
            <div className="hidden min-w-0 sm:block">
              <div className="font-arcade text-[0.6rem] leading-relaxed text-cream-100 text-shadow-pixel">
                DINNERBITS
              </div>
              <div className="max-w-[9.5rem] truncate text-[0.62rem] leading-tight text-cream-300/55">
                {progress.restaurantName}
              </div>
            </div>
          </div>

          <div className="ml-0.5 flex flex-none items-center gap-1.5 border-l border-white/10 pl-1.5 sm:ml-1 sm:gap-2 sm:pl-2.5">
            <div>
              <div className="font-arcade text-[0.42rem] text-cream-300/55">
                {t("DAY")} {formatDay(progress.day)}
              </div>
              <div className="flex items-center gap-1 text-[0.8rem] font-bold leading-tight text-cream-100">
                <PixelIcon
                  name={phase.phase === "night" || phase.phase === "evening" ? "moon" : "sun"}
                  size={9}
                  className={
                    phase.phase === "night" || phase.phase === "evening"
                      ? "text-tide-300"
                      : "text-ember-400"
                  }
                />
                {formatGameClock(progress.timeMinute)}
              </div>
            </div>
            <div className="hidden h-7 items-center gap-1 border border-white/10 bg-white/[0.03] px-1.5 lg:flex">
              <PixelIcon name="clock" size={9} className="text-cream-300/45" />
              <span className="text-[0.6rem] text-cream-300/60">{phase.label}</span>
            </div>
          </div>

          {event && (
            <div
              className="hidden min-w-0 max-w-[14rem] items-center gap-1.5 border px-2 py-1 md:flex"
              style={{
                borderColor: `${event.accent}44`,
                background: `${event.accent}10`,
                color: event.accent,
                borderRadius: 2,
              }}
              title={`${rules.text(event.title)}: ${rules.text(event.hint)}`}
            >
              <PixelIcon name={event.icon} size={10} />
              <span className="truncate text-[0.66rem] font-bold">{rules.text(event.title)}</span>
            </div>
          )}

          <div className="ml-auto flex flex-none items-center gap-1 sm:gap-1.5">
            <div
              className="flex items-center gap-1 border border-ember-400/25 bg-black/25 px-1.5 py-1 sm:px-2"
              title={t("{count} coins", { count: progress.coins })}
              aria-label={t("{count} coins", { count: progress.coins })}
            >
              <PixelIcon name="coin" size={11} className="text-ember-400" />
              <span className="min-w-[2rem] text-right text-[0.8rem] font-bold leading-none text-ember-300">
                {formatCoins(progress.coins)}
              </span>
            </div>

            <div className="hidden items-center gap-1 border border-white/10 bg-black/20 px-1.5 py-1 sm:flex">
              <StarRating stars={progress.stars} size={8} />
              <span className="ml-0.5 hidden border-l border-white/10 pl-1 text-[0.6rem] text-cream-300/60 xl:inline">
                {levelTitle(progress.level, rules)}
              </span>
            </div>

            <div
              className="hidden h-8 w-8 flex-col items-center justify-center border border-plum-400/30 bg-plum-400/10 md:flex"
              title={t("Level {level} · {reputation} reputation", {
                level: progress.level,
                reputation: progress.reputation,
              })}
            >
              <span className="font-arcade text-[0.48rem] text-plum-300">{t("Lv")}{progress.level}</span>
              <div className="mt-0.5 h-0.5 w-4 bg-black/40">
                <div
                  className="h-full bg-plum-400"
                  style={{ width: `${xp.percent}%` }}
                />
              </div>
            </div>

            {clockStands ? (
              <button
                type="button"
                onClick={() => passTime(time.turnMinutes)}
                className="pixel-btn pixel-btn-tide pixel-btn-sm px-1.5"
                title={t("Let {time} pass", { time: formatUnit(time.turnMinutes, "minutes") })}
                aria-label={t("Let {time} pass", { time: formatUnit(time.turnMinutes, "minutes") })}
              >
                <PixelIcon name="clock" size={10} />
                <span className="hidden sm:inline">
                  +{formatUnit(time.turnMinutes, "minutes")}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={cycleSpeed}
                className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5 font-arcade text-[0.48rem] text-cream-200"
                title={t("Change game speed")}
                aria-label={t("Game speed {speed} times. Click to change.", {
                  speed: effectiveSpeed,
                })}
              >
                {effectiveSpeed}×
              </button>
            )}

            <SaveDot />

            <button
              type="button"
              onClick={() => setPaused(true)}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
              title={t("Pause and open menu")}
              aria-label={t("Pause game")}
            >
              <PixelIcon name="pause" size={11} />
            </button>

            <button
              type="button"
              onClick={requestClose}
              className="pixel-btn pixel-btn-sm border-black/60 bg-[#3b2a4d] px-1.5 text-[0.68rem] hover:bg-[#49355e]"
              title={
                waitingCount > 0
                  ? t("{count} guests still waiting", { count: waitingCount })
                  : t("Close the restaurant for today")
              }
            >
              <PixelIcon name="moon" size={10} />
              <span className="hidden md:inline">{t("Close Day")}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-white/5 px-2 pb-1 pt-0.5 sm:px-3">
          <div className="flex items-center gap-1 text-[0.52rem] text-cream-300/40">
            <span className="h-1 w-1 bg-sage-400/80" />
            {t("{occupied}/{total} seats", {
              occupied: progress.customers.length,
              total: seatCapacity(progress, rules),
            })}
            {waitingCount > 0 && (
              <span className="ml-1 text-ember-300/70">
                · {t("{count} waiting", { count: waitingCount })}
              </span>
            )}
            {activeCooks > 0 && (
              <span className="ml-1 text-tide-300/70">
                · {t("{count} cooking", { count: activeCooks })}
              </span>
            )}
            {progress.ext && progress.ext.queue.length > 0 && (
              <span className="ml-1 text-plum-300/80">
                · {t("{count} outside", { count: progress.ext.queue.length })}
              </span>
            )}
            {onBreak(progress.timeMinute, rules) && (
              <span className="ml-1 text-tide-300">· {t("Kitchen break")}</span>
            )}
          </div>
          {run && <ConditionStrip />}
          <div className="ml-auto hidden items-center gap-2 text-[0.52rem] text-cream-300/40 sm:flex">
            <span>★ {starInfo.stars}/5</span>
            <span className="text-cream-300/20">|</span>
            <span>{t("{count} dishes served", { count: progress.stats.served })}</span>
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={confirmClose}
        title={t("Close Day {day}?", { day: formatDay(progress.day) })}
        message={confirmMessage}
        confirmLabel={t("Close the Day")}
        cancelLabel={t("Keep Cooking")}
        tone="primary"
        icon="moon"
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          closeDay(true);
        }}
      />
    </>
  );
}
