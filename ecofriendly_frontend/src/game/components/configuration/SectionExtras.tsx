/** Panels that belong to one section only. */
import { useMemo, useState } from "react";
import { authoredTexts } from "../../domain/configuration/authoredTexts";
import type { LocaleTable } from "../../domain/configuration/configTypes";
import { CONTENT_LIMITS, CONTENT_LISTS, contentType } from "../../domain/configuration/contentSchema";
import { checksum } from "../../domain/configuration/safeData";
import { useSettingsStore } from "../../stores/settingsStore";
import { LANGUAGES, t, type Language } from "../../i18n";
import { roomParts } from "../../sprites/roomThemes";
import { Seat } from "../dining/DiningRoom";
import { RoomBackdrop, type DayPhase } from "../dining/RoomBackdrop";
import { ChoiceControl, FormRow, NumberControl, TextControl, ToggleControl } from "./controls";
import { useEditor } from "./editor";

const PHASES: ReadonlyArray<{ id: DayPhase; label: string }> = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
];

/** The dining room with the chosen look. */
export function RoomPreview() {
  const { snapshot } = useEditor();
  const [phase, setPhase] = useState<DayPhase>("afternoon");
  const parts = useMemo(() => roomParts(snapshot.params.visuals), [snapshot.params.visuals]);
  return (
    <section className="pixel-panel-soft p-2" aria-label={t("Room preview")}>
      <div className="relative h-56 overflow-hidden border-2 border-black/60" aria-hidden="true">
        <RoomBackdrop phase={phase} parts={parts} />
        <div className="pointer-events-none absolute inset-x-2 bottom-2 grid grid-cols-4 gap-1.5">
          {[0, 1, 2, 3].map((seat) => (
            <Seat key={seat} seatIndex={seat} customer={null} selected={false} slotStatus={null} parts={parts} onSelect={() => undefined} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label={t("Time of day")}>
        {PHASES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={phase === item.id}
            className={`pixel-chip ${phase === item.id ? "pixel-chip-active" : ""}`}
            onClick={() => setPhase(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
    </section>
  );
}

const DeviceNote = () => (
  <p className="text-[0.74rem] leading-snug text-cream-200/80">
    {t("These settings belong to this device. They are not part of a profile and apply at once.")}
  </p>
);

export function AudioSettings() {
  const settings = useSettingsStore();
  const volume = (label: string, value: number, change: (value: number) => void) => (
    <FormRow label={label}>
      {(describedBy) => (
        <NumberControl value={value} min={0} max={1} step={0.05} unit="percent" label={label} describedBy={describedBy} onChange={change} />
      )}
    </FormRow>
  );
  return (
    <div className="space-y-3">
      <DeviceNote />
      <section className="pixel-panel-soft">
        {volume(t("Master volume"), settings.masterVolume, settings.setMasterVolume)}
        {volume(t("Music"), settings.musicVolume, settings.setMusicVolume)}
        {volume(t("Sound effects"), settings.sfxVolume, settings.setSfxVolume)}
      </section>
    </div>
  );
}

export function AccessibilitySettings() {
  const settings = useSettingsStore();
  return (
    <div className="space-y-3">
      <DeviceNote />
      <section className="pixel-panel-soft">
        <FormRow label={t("Reduced motion")} help={t("Turns off bobbing, steam, and ambient animations.")}>
          {(describedBy) => (
            <ToggleControl value={settings.reducedMotion} label={t("Reduced motion")} describedBy={describedBy} onChange={() => settings.toggleReducedMotion()} />
          )}
        </FormRow>
        <FormRow label={t("Show 0–5 flavor numbers")} help={t("Turn off for a cleaner, more visual pantry.")}>
          {(describedBy) => (
            <ToggleControl value={settings.showFlavorNumbers} label={t("Show 0–5 flavor numbers")} describedBy={describedBy} onChange={() => settings.toggleShowFlavorNumbers()} />
          )}
        </FormRow>
        <FormRow label={t("Interface size")}>
          {(describedBy) => (
            <NumberControl value={settings.uiScale} min={0.9} max={1.2} step={0.1} unit="percent" label={t("Interface size")} describedBy={describedBy} onChange={settings.setUiScale} />
          )}
        </FormRow>
        <FormRow label={t("Language")}>
          {(describedBy) => (
            <ChoiceControl
              value={settings.language}
              options={LANGUAGES.map((language) => ({ value: language.code, label: language.native }))}
              label={t("Language")}
              describedBy={describedBy}
              onChange={(value) => settings.setLanguage(value as Language)}
            />
          )}
        </FormRow>
      </section>
      <p className="text-[0.72rem] leading-snug text-cream-300/70">
        {t("To play without time pressure, open Gameplay and choose turn-based or manual time. That is part of the profile.")}
      </p>
    </div>
  );
}

/** Translations for names and descriptions the player wrote. */
export function TranslationsPanel() {
  const { snapshot, setContent } = useEditor();
  const [language, setLanguage] = useState<Language>("es");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(40);
  const texts = useMemo(() => authoredTexts(snapshot), [snapshot]);
  const table = snapshot.content.locales[language] ?? {};
  const words = query.toLowerCase();
  const found = texts.filter((text) => !words || text.toLowerCase().includes(words));
  const done = texts.filter((text) => table[text]).length;
  const put = (text: string, translation: string) => {
    const { [text]: _removed, ...rest } = table;
    void _removed;
    const next: Record<string, string> = translation ? { ...rest, [text]: translation } : rest;
    const locales: LocaleTable = { ...snapshot.content.locales, [language]: next };
    if (Object.keys(next).length === 0) delete locales[language];
    setContent({ locales }, `locales/${language}/${text}`);
  };
  return (
    <div className="space-y-3">
      <p className="text-[0.74rem] leading-snug text-cream-200/80">
        {t("Official names are already translated. Here you can translate what you wrote yourself. Text without a translation is shown as written.")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceControl
          value={language}
          options={LANGUAGES.map((item) => ({ value: item.code, label: item.native }))}
          label={t("Language")}
          className="w-44"
          onChange={(value) => setLanguage(value as Language)}
        />
        <input
          type="search"
          className="pixel-input min-w-[9rem] flex-1"
          value={query}
          placeholder={t("Search your texts")}
          aria-label={t("Search your texts")}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="text-[0.7rem] text-cream-300/70">{t("{done} of {count} translated", { done, count: texts.length })}</span>
      </div>
      {texts.length === 0 ? (
        <p className="pixel-inset px-3 py-6 text-center text-[0.76rem] text-cream-300/75">
          {t("You have not written any names or descriptions yet.")}
        </p>
      ) : (
        <ul className="pixel-panel-soft divide-y divide-white/5">
          {found.slice(0, shown).map((text) => (
            <li key={text} className="grid gap-1.5 px-2.5 py-1.5 sm:grid-cols-2 sm:items-center">
              <span className="text-[0.74rem] leading-snug text-cream-100/90">{text}</span>
              <TextControl
                value={table[text] ?? ""}
                max={CONTENT_LIMITS.localeText}
                label={t("Translation of “{text}”", { text })}
                placeholder={t("Not translated")}
                onChange={(value) => put(text, value)}
              />
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && (
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => setShown(shown + 60)}>
          {t("Show {count} more", { count: Math.min(60, found.length - shown) })}
        </button>
      )}
    </div>
  );
}

/** The rules as they are written to a file, for checking and support. */
export function DataPanel() {
  const { snapshot } = useEditor();
  const [open, setOpen] = useState(false);
  const text = useMemo(() => (open ? JSON.stringify(snapshot, null, 2) : ""), [open, snapshot]);
  const counts = CONTENT_LISTS.map((list) => `${t(contentType(list).plural)} ${snapshot.content[list].length}`).join(" · ");
  return (
    <div className="space-y-3 text-[0.74rem] text-cream-200/85">
      <p className="leading-snug">
        {t("The complete rules as data. Read only: change values in their sections, or export the profile, edit the file, and import it again.")}
      </p>
      <dl className="pixel-panel-soft grid gap-x-3 gap-y-1 p-2.5 sm:grid-cols-[8rem_1fr]">
        <dt className="text-cream-300/70">{t("Checksum")}</dt>
        <dd>
          <code className="font-pixel">{checksum(snapshot)}</code>
        </dd>
        <dt className="text-cream-300/70">{t("Contents")}</dt>
        <dd>{counts}</dd>
      </dl>
      <button type="button" className="pixel-btn pixel-btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t("Hide data") : t("Show data")}
      </button>
      {open && (
        <textarea
          readOnly
          rows={18}
          className="pixel-input custom-scroll font-mono text-[0.66rem] leading-snug"
          value={text}
          aria-label={t("Profile data")}
        />
      )}
    </div>
  );
}
