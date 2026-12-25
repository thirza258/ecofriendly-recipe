import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { formatDay, formatGameClock } from "../../domain/config";
import { PixelIcon } from "../../sprites/icons";
import { ConfirmDialog, Modal } from "../ui/Modal";
import { onDemand } from "../ui/onDemand";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

const RulesDialog = onDemand("dialog", () => import("../run/RulesDialog").then((module) => module.RulesDialog));

export function PauseModal() {
  const paused = useGameStore((state) => state.paused);
  const setPaused = useGameStore((state) => state.setPaused);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const setHelpOpen = useGameStore((state) => state.setHelpOpen);
  const saveNow = useGameStore((state) => state.saveNow);
  const quitToMenu = useGameStore((state) => state.quitToMenu);
  const progress = useGameStore((state) => state.progress);
  const autosaveSeconds = useRules().params.time.autosaveSeconds;
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const isRun = useGameStore((state) => state.run !== null);

  if (!progress) return null;

  return (
    <>
      <Modal
        open={paused}
        title={t("Kitchen Paused")}
        subtitle={t("Day {day} · {time} · {restaurant}", {
          day: formatDay(progress.day),
          time: formatGameClock(progress.timeMinute),
          restaurant: progress.restaurantName,
        })}
        icon="pause"
        onClose={() => setPaused(false)}
        size="sm"
        accent="#b07acc"
        footer={
          <button
            type="button"
            className="pixel-btn pixel-btn-primary w-full"
            onClick={() => setPaused(false)}
          >
            <PixelIcon name="play" size={10} />
            {t("Resume Service")}
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => saveNow()}
          >
            <PixelIcon name="save" size={10} />
            {t("Save game")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setSettingsOpen(true)}
          >
            <PixelIcon name="gear" size={10} />
            {t("Settings")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setHelpOpen(true)}
          >
            <PixelIcon name="book" size={10} />
            {t("How to play")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setConfirmQuit(true)}
          >
            <PixelIcon name="moon" size={10} />
            {t("Main menu")}
          </button>
          {isRun && (
            <button
              type="button"
              className="pixel-btn pixel-btn-sm justify-start"
              onClick={() => setRulesOpen(true)}
            >
              <PixelIcon name="notebook" size={10} />
              {t("Rules of this game")}
            </button>
          )}
        </div>
        <div className="mt-2 border-t border-white/5 pt-2 text-[0.58rem] leading-relaxed text-cream-300/35">
          {autosaveSeconds === 30
            ? t("The clock and patience timers are stopped. Your game is also autosaved after major moments and every 30 seconds during service.")
            : t("The clock and patience timers are stopped. Your game is also autosaved after major moments and every {seconds} seconds during service.", {
                seconds: autosaveSeconds,
              })}
        </div>
      </Modal>

      {rulesOpen && <RulesDialog onClose={() => setRulesOpen(false)} />}

      <ConfirmDialog
        open={confirmQuit}
        title={t("Leave the kitchen?")}
        message={t("Your current progress will be saved, and you can continue from the main menu.")}
        confirmLabel={t("Save & Leave")}
        cancelLabel={t("Stay")}
        icon="moon"
        onCancel={() => setConfirmQuit(false)}
        onConfirm={() => {
          setConfirmQuit(false);
          quitToMenu();
        }}
      />
    </>
  );
}
