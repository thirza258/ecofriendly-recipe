import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useAccountStore, fetchAccountBackup } from "../../stores/accountStore";
import { getSaveSummaries, summarizeSave } from "../../services/saveService";
import { CLOUD_ENABLED } from "../../services/cloud";
import { getPlayerToken, type AccountSave } from "../../services/identity";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { AccountProblemNote } from "./AccountProblemNote";
import { SaveCard } from "./SaveCard";
import { t } from "../../i18n";

const CLOUD_BOX = "mt-3 border border-tide-400/20 bg-tide-400/[0.04] p-2";

/** Restore the restaurant of a guest, whose only key is a code. */
function SyncCode() {
  const setLoadOpen = useGameStore((state) => state.setLoadOpen);
  const notify = useGameStore((state) => state.notify);
  const busy = useAccountStore((state) => state.busy);
  const problem = useAccountStore((state) => state.problem);
  const { openSyncCode, clearProblem, setDialogOpen } = useAccountStore.getState();
  const [syncCode, setSyncCode] = useState(getPlayerToken() ?? "");
  useEffect(clearProblem, [clearProblem]);

  const copySyncCode = async () => {
    try {
      await navigator.clipboard.writeText(syncCode);
      notify(t("Sync code copied"), t("Keep it private. Anyone with it can load this cloud backup."), "success", "save");
    } catch {
      notify(t("Could not copy"), t("Select the code and copy it manually."), "error");
    }
  };

  return (
    <div className={CLOUD_BOX}>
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
          disabled={busy}
          onClick={() => void openSyncCode(syncCode)}
        >
          {busy ? t("Loading…") : t("Load cloud save")}
        </button>
      </div>
      <AccountProblemNote problem={problem === "offline" ? "empty" : problem} />
      {CLOUD_ENABLED && (
        <button
          type="button"
          className="link-underline mt-2 text-[0.66rem] text-tide-300"
          onClick={() => {
            setLoadOpen(false);
            setDialogOpen(true);
          }}
        >
          {t("Easier: sign in with a username")}
        </button>
      )}
    </div>
  );
}

/** The restaurant that an account keeps besides the current one. */
function AccountBackup({ username }: { username: string }) {
  const busy = useAccountStore((state) => state.busy);
  const problem = useAccountStore((state) => state.problem);
  const { openBackup, clearProblem } = useAccountStore.getState();
  const [backup, setBackup] = useState<AccountSave | null>(null);
  useEffect(clearProblem, [clearProblem]);
  useEffect(() => {
    let wanted = true;
    fetchAccountBackup().then(
      (found) => {
        if (wanted) setBackup(found);
      },
      () => undefined,
    );
    return () => {
      wanted = false;
    };
  }, []);

  return (
    <div className={CLOUD_BOX}>
      <div className="flex items-center gap-1.5">
        <PixelIcon name="user" size={9} className="text-tide-300" />
        <span className="text-[0.66rem] font-bold text-cream-100/80">{t("Your account")}</span>
        <span className="truncate text-[0.6rem] text-cream-300/60">{username}</span>
      </div>
      <p className="mt-0.5 text-[0.62rem] leading-snug text-cream-300/60">
        {backup
          ? t("Your account also keeps this restaurant. If you load it, it changes places with the current one.")
          : t("Your restaurant is saved to your account while you play.")}
      </p>
      {backup && (
        <div className="mt-1.5">
          <SaveCard
            label={t("Account backup")}
            summary={summarizeSave(backup.envelope)}
            disabled={busy}
            onSelect={() => void openBackup(backup)}
          />
        </div>
      )}
      <AccountProblemNote problem={problem} />
    </div>
  );
}

export function LoadGameModal() {
  const open = useGameStore((state) => state.loadOpen);
  const setOpen = useGameStore((state) => state.setLoadOpen);
  const loadSlot = useGameStore((state) => state.loadSlot);
  const importSaveText = useGameStore((state) => state.importSaveText);
  const notify = useGameStore((state) => state.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const summaries = getSaveSummaries();
  const username = useAccountStore((state) => state.username);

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
      subtitle={t("Choose a save from this browser, or restore one from the cloud.")}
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
        <SaveCard
          label={t("Autosave")}
          description={t("Your latest restaurant, saved automatically.")}
          summary={summaries.auto}
          onSelect={() => loadSlot("auto")}
        />
        <SaveCard
          label={t("Backup")}
          description={t("The previous autosave, kept as a safety net.")}
          summary={summaries.backup}
          onSelect={() => loadSlot("backup")}
        />
      </div>
      {!summaries.auto && !summaries.backup && (
        <p className="mt-3 text-center text-[0.64rem] leading-relaxed text-cream-300/40">
          {t("There are no saves yet. Start a new restaurant, or import a save file from another browser.")}
        </p>
      )}
      {username ? <AccountBackup username={username} /> : <SyncCode />}

      <p className="mt-3 border-t border-white/5 pt-2 text-[0.55rem] leading-relaxed text-cream-300/30">
        {t("Saves are versioned and repaired on load when possible. For extra safety, export a save from Settings after an important day.")}
      </p>
    </Modal>
  );
}
