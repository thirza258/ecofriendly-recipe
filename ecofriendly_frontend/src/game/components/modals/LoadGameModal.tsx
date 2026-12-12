import { useRef, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import {
  formatSavedAt,
  getSaveSummaries,
  repairGame,
  type SaveSlot,
} from "../../services/saveService";
import {
  fetchCloudSave,
  getPlayerToken,
  setPlayerToken,
} from "../../services/cloud";
import { formatCoins, levelTitle } from "../../domain/config";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { t } from "../../i18n";

function SaveCard({
  slot,
  summary,
  onLoad,
}: {
  slot: SaveSlot;
  summary: ReturnType<typeof getSaveSummaries>[SaveSlot];
  onLoad: (slot: SaveSlot) => void;
}) {
  const label = slot === "auto" ? t("Autosave") : t("Backup");
  const description =
    slot === "auto"
      ? t("Your latest restaurant, saved automatically.")
      : t("The previous autosave, kept as a safety net.");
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
        {t("Day {day}", { day: summary.day })} · {levelTitle(summary.level)}
      </div>
      <div className="mt-2 flex items-center gap-2 border-t border-white/5 pt-1.5">
        <div className="flex items-center gap-1 text-[0.68rem] font-bold text-ember-300">
          <PixelIcon name="coin" size={9} />
          {formatCoins(summary.coins)}
        </div>
        <StarRating stars={summary.stars} size={8} />
        <button
          type="button"
          onClick={() => onLoad(slot)}
          className="pixel-btn pixel-btn-primary pixel-btn-sm ml-auto"
        >
          {t("Load")}
        </button>
      </div>
    </div>
  );
}

export function LoadGameModal() {
  const open = useGameStore((state) => state.loadOpen);
  const setOpen = useGameStore((state) => state.setLoadOpen);
  const loadSlot = useGameStore((state) => state.loadSlot);
  const loadEnvelope = useGameStore((state) => state.loadEnvelope);
  const importSaveText = useGameStore((state) => state.importSaveText);
  const notify = useGameStore((state) => state.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const summaries = getSaveSummaries();
  const [syncCode, setSyncCode] = useState(getPlayerToken() ?? "");
  const [cloudState, setCloudState] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const [cloudMessage, setCloudMessage] = useState("");

  const copySyncCode = async () => {
    try {
      await navigator.clipboard.writeText(syncCode);
      notify(t("Sync code copied"), t("Keep it private. Anyone with it can load this cloud backup."), "success", "save");
    } catch {
      notify(t("Could not copy"), t("Select the code and copy it manually."), "error");
    }
  };

  const loadCloudSave = async () => {
    if (!setPlayerToken(syncCode)) {
      setCloudState("error");
      setCloudMessage(t("That does not look like a valid sync code (UUID)."));
      return;
    }
    setCloudState("loading");
    setCloudMessage("");
    const data = await fetchCloudSave();
    if (!data) {
      setCloudState("error");
      setCloudMessage(t("No cloud save was found for this sync code, or the API is unreachable."));
      return;
    }
    const game = repairGame(data.game);
    if (!game) {
      setCloudState("error");
      setCloudMessage(t("The cloud save is damaged and could not be repaired."));
      return;
    }
    loadEnvelope({ version: game.version, savedAt: data.saved_at, game });
  };

  const importFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      importSaveText(text);
    } catch {
      notify(t("Could not read file"), t("Try a DinnerBits .json export."), "error");
    }
  };

  return (
    <Modal
      open={open}
      title={t("Load a Restaurant")}
      subtitle={t("Choose a local save. Your progress never leaves this browser unless you export it.")}
      icon="save"
      onClose={() => setOpen(false)}
      size="md"
      accent="#6cc7c3"
      footer={
        <>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost mr-auto"
            onClick={() => fileRef.current?.click()}
          >
            <PixelIcon name="left" size={9} />
            {t("Import save file")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              void importFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
          <button type="button" className="pixel-btn" onClick={() => setOpen(false)}>
            {t("Cancel")}
          </button>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <SaveCard slot="auto" summary={summaries.auto} onLoad={(slot) => loadSlot(slot)} />
        <SaveCard slot="backup" summary={summaries.backup} onLoad={(slot) => loadSlot(slot)} />
      </div>
      {!summaries.auto && !summaries.backup && (
        <p className="mt-3 text-center text-[0.64rem] leading-relaxed text-cream-300/40">
          {t("There are no saves yet. Start a new restaurant, or import a save file from another browser.")}
        </p>
      )}
      <div className="mt-3 border border-tide-400/20 bg-tide-400/[0.04] p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <PixelIcon name="save" size={9} className="text-tide-300" />
          <span className="text-[0.66rem] font-bold text-cream-100/80">{t("Cloud backup")}</span>
          <span className="text-[0.52rem] text-cream-300/35">
            {t("Anonymous sync code · player-owned")}
          </span>
        </div>
        <p className="mt-0.5 text-[0.55rem] leading-snug text-cream-300/35">
          {t("Restore a save from the DinnerBits API. The sync code is the only key; treat it like a password.")}
        </p>
        <div className="mt-1.5 flex flex-wrap items-stretch gap-1">
          <input
            className="pixel-input h-7 min-h-0 min-w-[10rem] flex-1 font-mono text-[0.56rem]"
            value={syncCode}
            onChange={(event) => setSyncCode(event.target.value)}
            aria-label={t("Cloud sync code")}
            spellCheck={false}
          />
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => void copySyncCode()}>
            {t("Copy")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-tide pixel-btn-sm"
            disabled={cloudState === "loading"}
            onClick={() => void loadCloudSave()}
          >
            {cloudState === "loading" ? t("Loading…") : t("Load cloud save")}
          </button>
        </div>
        {cloudMessage && (
          <p className={`mt-1 text-[0.55rem] ${cloudState === "error" ? "text-tomato-400" : "text-cream-300/45"}`}>
            {cloudMessage}
          </p>
        )}
      </div>

      <p className="mt-3 border-t border-white/5 pt-2 text-[0.55rem] leading-relaxed text-cream-300/30">
        {t("Saves are versioned and repaired on load when possible. For extra safety, export a save from Settings after an important day.")}
      </p>
    </Modal>
  );
}