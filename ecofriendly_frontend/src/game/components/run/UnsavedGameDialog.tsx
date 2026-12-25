import { downloadText } from "../../services/download";
import { useGameStore } from "../../stores/gameStore";
import { t } from "../../i18n";
import { Modal } from "../ui/Modal";

/** Shown when a configured game cannot be saved on the way out, so it is never lost silently. */
export function UnsavedGameDialog() {
  const open = useGameStore((state) => state.leaveFailed);
  const reason = useGameStore((state) => (state.saveStatus.state === "error" ? state.saveStatus.error : undefined));
  const name = useGameStore((state) => state.run?.name ?? "");
  if (!open) return null;
  const { stayInGame, quitToMenu, exportCurrentSave } = useGameStore.getState();
  return (
    <Modal
      open
      size="sm"
      icon="save"
      accent="#e4574f"
      title={t("This game could not be saved")}
      onClose={stayInGame}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-danger" onClick={() => quitToMenu(true)}>
            {t("Leave without saving")}
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => {
              const text = exportCurrentSave();
              if (text) downloadText(`dinnerbits-game-${name}`, text);
            }}
          >
            {t("Export")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={stayInGame}>
            {t("Stay")}
          </button>
        </>
      }
    >
      <div className="space-y-2 text-sm leading-relaxed text-cream-200/90">
        {reason && <p role="alert">{reason}</p>}
        <p>{t("Export the game to keep your progress as a file. You can import it again under Custom games.")}</p>
      </div>
    </Modal>
  );
}
