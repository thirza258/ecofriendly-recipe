import { useRef, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  DIFFICULTY_DESCRIPTIONS,
  DIFFICULTY_LABELS,
  effectiveGameSpeed,
  gameSpeedOptions,
} from "../../domain/config";
import type { GameDifficulty } from "../../domain/types";
import { PixelIcon } from "../../sprites/icons";
import { MUSIC_CREDIT, MUSIC_TITLE } from "../../services/audio";
import { LANGUAGES } from "../../i18n";
import { Modal } from "../ui/Modal";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-white/5 py-2 last:border-0">
      <span>
        <span className="block text-[0.75rem] font-bold text-cream-100/85">{label}</span>
        {hint && <span className="block text-[0.6rem] leading-snug text-cream-300/40">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 flex-none border-2 border-black/60 transition ${
          checked ? "bg-sage-500" : "bg-black/40"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 bg-cream-100 shadow-[0_1px_0_rgba(0,0,0,0.4)] transition-all ${
            checked ? "left-[1.1rem]" : "left-0.5"
          }`}
        />
      </button>
    </label>
  );
}

function VolumeSlider({
  label,
  value,
  onChange,
  icon,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  icon: "sound" | "music" | "sparkle";
}) {
  return (
    <div className="border-b border-white/5 py-2 last:border-0">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[0.72rem] font-bold text-cream-100/80">
          <PixelIcon name={icon} size={10} className="text-cream-300/45" />
          {label}
        </span>
        <span className="text-[0.6rem] tabular-nums text-cream-300/40">
          {Math.round(value * 100)}%
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1.5 w-full"
        aria-label={label}
      />
    </div>
  );
}

export function SettingsModal() {
  const open = useGameStore((state) => state.settingsOpen);
  const setOpen = useGameStore((state) => state.setSettingsOpen);
  const progress = useGameStore((state) => state.progress);
  const changeDifficulty = useGameStore((state) => state.changeDifficulty);
  const exportCurrentSave = useGameStore((state) => state.exportCurrentSave);
  const importSaveText = useGameStore((state) => state.importSaveText);
  const notify = useGameStore((state) => state.notify);
  const saveNow = useGameStore((state) => state.saveNow);
  const settings = useSettingsStore();
  const run = useGameStore((state) => state.run);
  const rules = useRules();
  const { autosaveSeconds } = rules.params.time;
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  const currentDifficulty = progress?.difficulty ?? settings.gameplayDifficulty;

  const chooseDifficulty = (difficulty: GameDifficulty) => {
    if (progress) changeDifficulty(difficulty);
    else settings.setGameplayDifficulty(difficulty);
  };

  const toggleFullscreen = async () => {
    setFullscreenError(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        settings.setFullscreen(false);
      } else {
        await document.documentElement.requestFullscreen();
        settings.setFullscreen(true);
      }
    } catch {
      setFullscreenError(t("Fullscreen is blocked by this browser. Try the browser's own fullscreen."));
    }
  };

  const downloadSave = () => {
    const data = exportCurrentSave();
    if (!data) {
      notify(t("No game to export"), t("Start a restaurant first."), "error");
      return;
    }
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dinnerbits-day-${progress?.day ?? 1}-save.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify(t("Save exported"), t("Keep that file somewhere safe."), "success", "save");
  };

  const importFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      if (importSaveText(text)) {
        setOpen(false);
      }
    } catch {
      notify(t("Could not read file"), t("Try exporting the save again."), "error");
    }
  };

  return (
    <Modal
      open={open}
      title={t("Settings")}
      subtitle={t("Make the kitchen comfortable for you.")}
      icon="gear"
      onClose={() => setOpen(false)}
      size="lg"
      accent="#6cc7c3"
      footer={
        <>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost"
            onClick={() => {
              settings.resetSettings();
              notify(t("Settings reset"), t("Back to the house defaults."), "info", "gear");
            }}
          >
            {t("Reset defaults")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => setOpen(false)}>
            {t("Done")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <section>
          <h3 className="micro-label mb-1 flex items-center gap-1.5 text-cream-300/55">
            <PixelIcon name="sound" size={9} className="text-tide-300" />
            {t("Audio")}
          </h3>
          <div className="pixel-panel-soft px-2.5 py-1">
            <div className="flex items-center justify-between border-b border-white/5 py-1.5">
              <span className="flex items-center gap-1.5 text-[0.62rem] text-cream-300/55">
                <PixelIcon name="music" size={9} className="text-ember-400" />
                {t("Now playing:")} <span className="text-cream-100/80">{MUSIC_TITLE}</span>
              </span>
              <span className="text-[0.5rem] text-cream-300/30">{t(MUSIC_CREDIT)}</span>
            </div>
            <VolumeSlider
              label={t("Master volume")}
              value={settings.masterVolume}
              onChange={settings.setMasterVolume}
              icon="sound"
            />
            <VolumeSlider
              label={t("Music")}
              value={settings.musicVolume}
              onChange={settings.setMusicVolume}
              icon="music"
            />
            <VolumeSlider
              label={t("Sound effects")}
              value={settings.sfxVolume}
              onChange={settings.setSfxVolume}
              icon="sparkle"
            />
          </div>

          <h3 className="micro-label mb-1 mt-3 flex items-center gap-1.5 text-cream-300/55">
            <PixelIcon name="star" size={9} className="text-ember-400" />
            {t("Gameplay")}
          </h3>
          <div className="pixel-panel-soft px-2.5 py-1">
            <div className="border-b border-white/5 py-2">
              <div className="text-[0.72rem] font-bold text-cream-100/80">{t("Game speed")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {gameSpeedOptions(rules).map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => settings.setGameSpeed(speed)}
                    aria-pressed={effectiveGameSpeed(settings.gameSpeed, rules) === speed}
                    className={`pixel-chip ${
                      effectiveGameSpeed(settings.gameSpeed, rules) === speed ? "pixel-chip-active" : ""
                    }`}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            </div>
            <div className="border-b border-white/5 py-2">
              <div className="text-[0.72rem] font-bold text-cream-100/80">
                {progress
                  ? t("Difficulty (current restaurant)")
                  : t("Difficulty (new restaurants)")}
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(["cozy", "classic", "chaotic"] as GameDifficulty[]).map((difficulty) => (
                  <button
                    key={difficulty}
                    type="button"
                    disabled={Boolean(run)}
                    onClick={() => chooseDifficulty(difficulty)}
                    className={`border px-1 py-1 text-[0.62rem] font-bold capitalize transition ${
                      run
                        ? "cursor-not-allowed border-white/10 bg-black/15 text-cream-300/30"
                        : currentDifficulty === difficulty
                        ? "border-ember-400/60 bg-ember-400/10 text-ember-300"
                        : "border-white/10 bg-black/15 text-cream-300/50 hover:border-white/25"
                    }`}
                  >
                    {DIFFICULTY_LABELS[difficulty]}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[0.55rem] leading-snug text-cream-300/35">
                {run
                  ? t("This game takes its difficulty from its own rules.")
                  : DIFFICULTY_DESCRIPTIONS[currentDifficulty]}
              </p>
            </div>
            {!run && (
              <Toggle
                checked={settings.storyScenes}
                onChange={() => settings.toggleStoryScenes()}
                label={t("Star guests")}
                hint={t("Famous cooks and celebrities drop in and ask for one very good dish.")}
              />
            )}
            <Toggle
              checked={settings.autoSave}
              onChange={settings.setAutoSave}
              label={t("Autosave")}
              hint={
                autosaveSeconds === 30
                  ? t("Save every 30 seconds and after important moments.")
                  : t("Save every {seconds} seconds and after important moments.", {
                      seconds: autosaveSeconds,
                    })
              }
            />
            <Toggle
              checked={settings.cloudSync}
              onChange={() => settings.toggleCloudSync()}
              label={t("Cloud sync (optional)")}
              hint={t("Back up saves and send server-verified orders when the API is reachable. The game stays playable offline.")}
            />
            <Toggle
              checked={settings.fullscreen}
              onChange={() => void toggleFullscreen()}
              label={t("Fullscreen")}
              hint={t("Use the whole screen for service.")}
            />
            {fullscreenError && (
              <p className="pb-1.5 text-[0.55rem] text-tomato-400">{fullscreenError}</p>
            )}
          </div>
        </section>

        <section>
          <h3 className="micro-label mb-1 flex items-center gap-1.5 text-cream-300/55">
            <PixelIcon name="eye" size={9} className="text-plum-300" />
            {t("Accessibility & display")}
          </h3>
          <div className="pixel-panel-soft px-2.5 py-1">
            <Toggle
              checked={settings.reducedMotion}
              onChange={() => settings.toggleReducedMotion()}
              label={t("Reduced motion")}
              hint={t("Turns off bobbing, steam, and ambient animations.")}
            />
            <div className="border-b border-white/5 py-2">
              <div className="text-[0.72rem] font-bold text-cream-100/80">
                {t("Flavor identity")}
              </div>
              <p className="text-[0.6rem] leading-snug text-cream-300/40">
                {t("Every flavor is always labeled with its name as well as its color, so color is never the only way to read a recipe.")}
              </p>
            </div>
            <Toggle
              checked={settings.showFlavorNumbers}
              onChange={() => settings.toggleShowFlavorNumbers()}
              label={t("Show 0–5 flavor numbers")}
              hint={t("Turn off for a cleaner, more visual pantry.")}
            />
            <div className="py-2">
              <div className="flex items-center justify-between">
                <span className="text-[0.72rem] font-bold text-cream-100/80">{t("Interface size")}</span>
                <span className="text-[0.6rem] text-cream-300/40">
                  {Math.round(settings.uiScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.9}
                max={1.2}
                step={0.05}
                value={settings.uiScale}
                onChange={(event) => settings.setUiScale(Number(event.target.value))}
                className="mt-1.5 w-full"
                aria-label={t("Interface size")}
              />
            </div>
            <div className="border-t border-white/5 py-2">
              <div className="text-[0.72rem] font-bold text-cream-100/80">{t("Language")}</div>
              <select
                className="pixel-select mt-1"
                value={settings.language}
                onChange={(event) => settings.setLanguage(event.target.value as typeof settings.language)}
                aria-label={t("Language")}
              >
                {LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.native}
                  </option>
                ))}
              </select>
              <p className="mt-0.5 text-[0.52rem] leading-snug text-cream-300/30">
                {t("Interface and gameplay text. Long-form lore may remain in English while translations are reviewed.")}
              </p>
            </div>
          </div>

          {progress && (
            <>
              <h3 className="micro-label mb-1 mt-3 flex items-center gap-1.5 text-cream-300/55">
                <PixelIcon name="save" size={9} className="text-sage-300" />
                {t("Save management")}
              </h3>
              <div className="pixel-panel-soft px-2.5 py-2">
                <p className="text-[0.58rem] leading-snug text-cream-300/40">
                  {t("Saves live in this browser. A backup of the previous autosave is kept automatically.")}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => saveNow()}>
                    <PixelIcon name="save" size={9} />
                    {t("Save now")}
                  </button>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-sm"
                    onClick={downloadSave}
                  >
                    <PixelIcon name="right" size={9} />
                    {t("Export save")}
                  </button>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-sm"
                    onClick={() => fileRef.current?.click()}
                  >
                    <PixelIcon name="left" size={9} />
                    {t("Import save")}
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
                </div>
              </div>
            </>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/5 pt-2 text-[0.55rem] text-cream-300/35">
            <span>{t("DinnerBits is a personal, non-commercial Nevatal project.")}</span>
            <a className="link-underline hover:text-cream-100" href="./privacy.html" target="_blank" rel="noopener noreferrer">
              {t("Privacy Policy")}
            </a>
            <a className="link-underline hover:text-cream-100" href="./terms.html" target="_blank" rel="noopener noreferrer">
              {t("Terms of Service")}
            </a>
          </div>
        </section>
      </div>
    </Modal>
  );
}
