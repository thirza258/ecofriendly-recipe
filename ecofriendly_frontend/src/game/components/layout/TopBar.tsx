import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  formatCoins,
  formatDay,
  formatGameClock,
  levelTitle,
  starProgress,
  timeOfDayLabel,
  xpProgress,
  GAME_SPEED_OPTIONS,
} from "../../domain/config";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { seatCapacity } from "../../domain/upgrades";
import { ConfirmDialog } from "../ui/Modal";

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
      ? "Saved just now"
      : status.state === "saving"
        ? "Saving…"
        : status.state === "error"
          ? "Save error"
          : "Save game";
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
        {status.state === "saved" ? "Saved" : status.state === "error" ? "Save!" : "Save"}
      </span>
    </button>
  );
}

export function TopBar() {
  const progress = useGameStore((state) => state.progress);
  const setPaused = useGameStore((state) => state.setPaused);
  const closeDay = useGameStore((state) => state.closeDay);
  const speed = useSettingsStore((state) => state.gameSpeed);
  const setSpeed = useSettingsStore((state) => state.setGameSpeed);
  const [confirmClose, setConfirmClose] = useState(false);

  const waitingCount = useMemo(
    () => progress?.customers.filter((customer) => customer.state === "waiting").length ?? 0,
    [progress?.customers],
  );

  if (!progress) return null;
  const phase = timeOfDayLabel(progress.timeMinute);
  const xp = xpProgress(progress.reputation, progress.level);
  const starInfo = starProgress(progress.reputation);
  const event = progress.event;
  const activeCooks = progress.slots.filter((slot) => slot.visitId !== null).length;

  const cycleSpeed = () => {
    const index = GAME_SPEED_OPTIONS.indexOf(speed);
    const next = GAME_SPEED_OPTIONS[(index + 1) % GAME_SPEED_OPTIONS.length];
    setSpeed(next);
  };

  const requestClose = () => {
    if (waitingCount > 0 || activeCooks > 0) {
      setConfirmClose(true);
    } else {
      closeDay();
    }
  };

  const confirmMessage = [
    waitingCount > 0
      ? `${waitingCount} waiting ${waitingCount === 1 ? "guest" : "guests"} will leave unserved (−4 reputation each).`
      : null,
    activeCooks > 0
      ? `${activeCooks} active ${activeCooks === 1 ? "dish" : "dishes"} will be discarded and counted as waste.`
      : null,
    "You will see the daily report before the next day begins.",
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
                DAY {formatDay(progress.day)}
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
              title={`${event.title}: ${event.hint}`}
            >
              <PixelIcon name={event.icon} size={10} />
              <span className="truncate text-[0.66rem] font-bold">{event.title}</span>
            </div>
          )}

          <div className="ml-auto flex flex-none items-center gap-1 sm:gap-1.5">
            <div
              className="flex items-center gap-1 border border-ember-400/25 bg-black/25 px-1.5 py-1 sm:px-2"
              title={`${progress.coins} coins`}
              aria-label={`${progress.coins} coins`}
            >
              <PixelIcon name="coin" size={11} className="text-ember-400" />
              <span className="min-w-[2rem] text-right text-[0.8rem] font-bold leading-none text-ember-300">
                {formatCoins(progress.coins)}
              </span>
            </div>

            <div className="hidden items-center gap-1 border border-white/10 bg-black/20 px-1.5 py-1 sm:flex">
              <StarRating stars={progress.stars} size={8} />
              <span className="ml-0.5 hidden border-l border-white/10 pl-1 text-[0.6rem] text-cream-300/60 xl:inline">
                {levelTitle(progress.level)}
              </span>
            </div>

            <div
              className="hidden h-8 w-8 flex-col items-center justify-center border border-plum-400/30 bg-plum-400/10 md:flex"
              title={`Level ${progress.level} · ${progress.reputation} reputation`}
            >
              <span className="font-arcade text-[0.48rem] text-plum-300">L{progress.level}</span>
              <div className="mt-0.5 h-0.5 w-4 bg-black/40">
                <div
                  className="h-full bg-plum-400"
                  style={{ width: `${xp.percent}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={cycleSpeed}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5 font-arcade text-[0.48rem] text-cream-200"
              title="Change game speed"
              aria-label={`Game speed ${speed} times. Click to change.`}
            >
              {speed}×
            </button>

            <SaveDot />

            <button
              type="button"
              onClick={() => setPaused(true)}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
              title="Pause and open menu"
              aria-label="Pause game"
            >
              <PixelIcon name="pause" size={11} />
            </button>

            <button
              type="button"
              onClick={requestClose}
              className="pixel-btn pixel-btn-sm border-black/60 bg-[#3b2a4d] px-1.5 text-[0.68rem] hover:bg-[#49355e]"
              title={
                waitingCount > 0
                  ? `${waitingCount} ${waitingCount === 1 ? "guest" : "guests"} still waiting`
                  : "Close the restaurant for today"
              }
            >
              <PixelIcon name="moon" size={10} />
              <span className="hidden md:inline">Close Day</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-white/5 px-2 pb-1 pt-0.5 sm:px-3">
          <div className="flex items-center gap-1 text-[0.52rem] text-cream-300/40">
            <span className="h-1 w-1 bg-sage-400/80" />
            {progress.customers.length}/{seatCapacity(progress)} seats
            {waitingCount > 0 && (
              <span className="ml-1 text-ember-300/70">· {waitingCount} waiting</span>
            )}
            {activeCooks > 0 && (
              <span className="ml-1 text-tide-300/70">· {activeCooks} cooking</span>
            )}
          </div>
          <div className="ml-auto hidden items-center gap-2 text-[0.52rem] text-cream-300/40 sm:flex">
            <span>★ {starInfo.stars}/5</span>
            <span className="text-cream-300/20">|</span>
            <span>{progress.stats.served} dishes served</span>
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={confirmClose}
        title={`Close Day ${formatDay(progress.day)}?`}
        message={confirmMessage}
        confirmLabel="Close the Day"
        cancelLabel="Keep Cooking"
        tone="primary"
        icon="moon"
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          closeDay();
        }}
      />
    </>
  );
}
