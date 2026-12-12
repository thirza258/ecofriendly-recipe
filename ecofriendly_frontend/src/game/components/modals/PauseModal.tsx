import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { formatDay, formatGameClock } from "../../domain/config";
import { PixelIcon } from "../../sprites/icons";
import { ConfirmDialog, Modal } from "../ui/Modal";

export function PauseModal() {
  const paused = useGameStore((state) => state.paused);
  const setPaused = useGameStore((state) => state.setPaused);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const setHelpOpen = useGameStore((state) => state.setHelpOpen);
  const saveNow = useGameStore((state) => state.saveNow);
  const quitToMenu = useGameStore((state) => state.quitToMenu);
  const progress = useGameStore((state) => state.progress);
  const [confirmQuit, setConfirmQuit] = useState(false);

  if (!progress) return null;

  return (
    <>
      <Modal
        open={paused}
        title="Kitchen Paused"
        subtitle={`Day ${formatDay(progress.day)} · ${formatGameClock(progress.timeMinute)} · ${progress.restaurantName}`}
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
            Resume Service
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
            Save game
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setSettingsOpen(true)}
          >
            <PixelIcon name="gear" size={10} />
            Settings
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setHelpOpen(true)}
          >
            <PixelIcon name="book" size={10} />
            How to play
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm justify-start"
            onClick={() => setConfirmQuit(true)}
          >
            <PixelIcon name="moon" size={10} />
            Main menu
          </button>
        </div>
        <div className="mt-2 border-t border-white/5 pt-2 text-[0.58rem] leading-relaxed text-cream-300/35">
          The clock and patience timers are stopped. Your game is also autosaved after major
          moments and every 30 seconds during service.
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmQuit}
        title="Leave the kitchen?"
        message="Your current progress will be saved, and you can continue from the main menu."
        confirmLabel="Save & Leave"
        cancelLabel="Stay"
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