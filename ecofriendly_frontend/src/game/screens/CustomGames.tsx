import { useCallback, useState } from "react";
import { StartGameDialog, type GameSource } from "../components/run/StartGameDialog";
import { FileButton } from "../components/ui/FileButton";
import { ConfirmDialog } from "../components/ui/Modal";
import { formatCoins } from "../domain/config";
import { MAX_RUN_SLOTS, deleteRun, exportRun, hasBackup, importRun, listRuns, loadRun, type RunSummary } from "../services/runSaveService";
import { loadProfile } from "../services/configService";
import { downloadText } from "../services/download";
import { profileTitle, useConfigStore } from "../stores/configStore";
import { useGameStore } from "../stores/gameStore";
import { PixelIcon, StarRating } from "../sprites/icons";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { t } from "../i18n";

const OUTCOME_LABELS: Record<RunSummary["outcome"], string> = {
  playing: "In progress",
  won: "Won",
  lost: "Lost",
  endless: "Playing on",
};

/** Saved games with custom rules, and the place to start new ones. */
export function CustomGames() {
  useDocumentTitle(t("Custom Games — DinnerBits"));
  const { goToScreen, loadCustomGame, importSaveText, notify } = useGameStore.getState();
  const profiles = useConfigStore((state) => state.profiles);
  const defaultId = useConfigStore((state) => state.preferences.defaultProfileId);
  const [runs, setRuns] = useState(listRuns);
  const [chosen, setChosen] = useState(() => (profiles.some((profile) => profile.id === defaultId) ? defaultId : profiles[0].id));
  const [starting, setStarting] = useState<GameSource | null>(null);
  const [doomed, setDoomed] = useState<RunSummary | null>(null);
  const [restoring, setRestoring] = useState<RunSummary | null>(null);
  const selected = profiles.find((profile) => profile.id === chosen) ?? profiles[0];

  const begin = useCallback(() => {
    const result = loadProfile(selected.id);
    if (!result.ok) {
      notify(t("Could not open the profile"), result.error, "error");
      return;
    }
    setStarting({ profileId: selected.id, profileName: profileTitle(selected), snapshot: result.profile.ruleset });
  }, [selected, notify]);

  const exportSlot = (slotId: string, name: string) => {
    const loaded = loadRun(slotId);
    if (!loaded.ok) notify(t("Export failed"), loaded.error, "error");
    else downloadText(`dinnerbits-game-${name}`, exportRun(loaded.file.run, loaded.file.game));
  };

  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-[64rem] space-y-4 px-3 py-3 text-cream-100 sm:px-6 sm:py-5">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => goToScreen("menu")}>
          <PixelIcon name="left" size={9} />
          {t("Main menu")}
        </button>
        <div className="min-w-[12rem] flex-1">
          <h1 className="font-arcade text-[0.8rem] leading-relaxed">{t("Custom games")}</h1>
          <p className="text-[0.76rem] text-cream-300/80">
            {t("Games with your own rules. They are saved separately and never touch Story Mode.")}
          </p>
        </div>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => goToScreen("scenarios")}>
          <PixelIcon name="notebook" size={9} />
          {t("Scenarios")}
        </button>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => goToScreen("studio")}>
          <PixelIcon name="gear" size={9} />
          {t("Configuration Studio")}
        </button>
      </header>

      <section className="pixel-panel space-y-3 p-3" aria-label={t("New game")}>
        <h2 className="font-pixel text-[1.05rem] font-bold text-ember-300">{t("New game")}</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[14rem] flex-1 text-[0.72rem] text-cream-300/80">
            {t("Rules")}
            <select className="pixel-select mt-0.5 block w-full" value={selected.id} onChange={(event) => setChosen(event.target.value)}>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profileTitle(profile)}
                  {profile.kind === "official" ? "" : ` (${profile.kind === "community" ? t("Community") : t("Custom")})`}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={begin}>
            <PixelIcon name="play" size={10} />
            {t("Set up game")}
          </button>
        </div>
        <p className="text-[0.76rem] leading-snug text-cream-200/80">
          {selected.kind === "official" ? t(selected.description) : selected.description || t("No description.")}
        </p>
      </section>

      <section className="pixel-panel space-y-2 p-3" aria-label={t("Saved games")}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-pixel text-[1.05rem] font-bold text-ember-300">{t("Saved games")}</h2>
          <span className="text-[0.7rem] text-cream-300/70">{t("{count} of {max}", { count: runs.length, max: MAX_RUN_SLOTS })}</span>
          <FileButton
            className="pixel-btn pixel-btn-sm ml-auto"
            onError={(message) => notify(t("Import failed"), message, "error")}
            onText={(text) => {
              if (importRun(text) === null) {
                notify(t("Import failed"), t("This is not a custom game. Story Mode saves are imported under Load Game."), "error");
                return;
              }
              importSaveText(text);
            }}
          >
            {t("Import a game")}
          </FileButton>
        </div>
        {runs.length === 0 ? (
          <p className="pixel-inset px-3 py-6 text-center text-[0.78rem] text-cream-300/80">{t("No custom games yet.")}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {runs.map((run) => (
              <li key={run.slotId} className="pixel-panel-soft space-y-1.5 p-2.5">
                <div className="flex items-start gap-2">
                  <h3 className="min-w-0 flex-1 break-words font-pixel text-[0.95rem] font-bold leading-tight">{run.name}</h3>
                  <span
                    className={`border px-1 text-[0.64rem] ${
                      run.outcome === "won"
                        ? "border-sage-400/60 text-sage-300"
                        : run.outcome === "lost"
                          ? "border-tomato-500/60 text-tomato-400"
                          : "border-white/25 text-cream-300/85"
                    }`}
                  >
                    {t(OUTCOME_LABELS[run.outcome])}
                  </span>
                </div>
                <p className="text-[0.72rem] text-cream-300/80">
                  {run.restaurantName} · {t("Chef {name}", { name: run.chefName })}
                  <br />
                  {t("Rules: {name}", { name: run.profileName })}
                </p>
                <p className="flex flex-wrap items-center gap-x-3 text-[0.74rem] text-cream-100/90">
                  {t("Day {day}", { day: run.day })}
                  <span className="flex items-center gap-1 font-bold text-ember-300">
                    <PixelIcon name="coin" size={8} />
                    {formatCoins(run.coins)}
                  </span>
                  <StarRating stars={run.stars} size={8} />
                  <span className="text-cream-300/65">{new Date(run.savedAt).toLocaleString()}</span>
                </p>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-primary pixel-btn-sm"
                    aria-label={t("Continue {name}", { name: run.name })}
                    onClick={() => loadCustomGame(run.slotId)}
                  >
                    {t("Continue")}
                  </button>
                  {hasBackup(run.slotId) && (
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-ghost pixel-btn-sm"
                      aria-label={t("Load the backup of {name}", { name: run.name })}
                      onClick={() => setRestoring(run)}
                    >
                      {t("Load backup")}
                    </button>
                  )}
                  <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => exportSlot(run.slotId, run.name)}>
                    {t("Export")}
                  </button>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-ghost pixel-btn-sm ml-auto"
                    aria-label={t("Delete {name}", { name: run.name })}
                    onClick={() => setDoomed(run)}
                  >
                    <PixelIcon name="trash" size={9} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {starting && <StartGameDialog source={starting} onClose={() => setStarting(null)} />}
      <ConfirmDialog
        open={restoring !== null}
        title={t("Load the backup of {name}", { name: restoring?.name ?? "" })}
        message={t("Go back to the last save of the previous day. The current save becomes the backup.")}
        confirmLabel={t("Load backup")}
        icon="save"
        onCancel={() => setRestoring(null)}
        onConfirm={() => {
          if (restoring) loadCustomGame(restoring.slotId, "dayStart");
          setRestoring(null);
        }}
      />
      <ConfirmDialog
        open={doomed !== null}
        title={t("Delete this game?")}
        message={t("{name} and its backup will be removed. This cannot be undone.", { name: doomed?.name ?? "" })}
        confirmLabel={t("Delete")}
        tone="danger"
        icon="trash"
        onCancel={() => setDoomed(null)}
        onConfirm={() => {
          if (doomed) deleteRun(doomed.slotId);
          setDoomed(null);
          setRuns(listRuns());
        }}
      />
    </div>
  );
}
