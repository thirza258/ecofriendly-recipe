import { createPortal } from "react-dom";
import { useGameStore } from "../../stores/gameStore";
import { t } from "../../i18n";

/** Where a part of the game appears: as a whole screen, inside a panel, or on top of everything. */
export type PartPlace = "screen" | "panel" | "dialog";

const FRAMES: Record<PartPlace, string> = {
  screen: "min-h-[100dvh]",
  panel: "p-6",
  // Above the tabs at the bottom of small screens.
  dialog: "pixel-panel fixed inset-x-3 bottom-24 z-[90] mx-auto max-w-sm p-4",
};

/** Stands in for a part of the game while it loads, and when it could not be loaded. */
export function PartStatus({ place, onRetry, onClose }: { place: PartPlace; onRetry?: () => void; onClose?: () => void }) {
  if (!onRetry && place === "dialog") return null;
  const leave = place === "screen" ? () => useGameStore.getState().goToScreen("menu") : onClose;
  const status = (
    <div
      role={onRetry ? "alert" : "status"}
      className={`flex flex-col items-center justify-center gap-3 text-center text-[0.8rem] text-cream-200/85 ${FRAMES[place]}`}
    >
      {onRetry ? (
        <>
          <p className="max-w-sm px-3">
            {t("This part of the game could not be loaded. Check the connection and try again. If that does not help, reload the page.")}
          </p>
          <div className="flex gap-2">
            <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-sm" onClick={onRetry}>
              {t("Try again")}
            </button>
            {leave && (
              <button type="button" className="pixel-btn pixel-btn-sm" onClick={leave}>
                {place === "screen" ? t("Main menu") : t("Close")}
              </button>
            )}
          </div>
        </>
      ) : (
        t("Loading…")
      )}
    </div>
  );
  // Next to the other dialogs, which are not inside the screen that opened them.
  return place === "dialog" ? createPortal(status, document.body) : status;
}
