import { THEME_OPTIONS, type ThemeId } from "../../domain/configuration/paramRegistry";
import type { ScenarioDefinition, SeedMode } from "../../domain/configuration/configTypes";
import { MAX_SEED } from "../../domain/runs";
import { SCENARIO_ICONS, SCENARIO_TEXT, goalSummary } from "../../domain/scenarios";
import { isTemplateId, templateById } from "../../domain/scenarioTemplates";
import { presetById } from "../../domain/configuration/configPresets";
import { scenarioText, scenarioTitle, type ScenarioFields } from "../../stores/scenarioStore";
import { t } from "../../i18n";
import { ChoiceControl, ColorControl, FormRow, NumberControl, TextControl } from "../configuration/controls";
import { ScenarioThumbnail } from "./ScenarioThumbnail";

const SEED_MODES: ReadonlyArray<{ value: SeedMode; label: string }> = [
  { value: "random", label: "Random every time" },
  { value: "fixed", label: "Always the same seed" },
  { value: "daily", label: "A new seed every day" },
];

/** Name, picture, author, and seed of a scenario. */
export function OverviewPage({ scenario, onChange }: { scenario: ScenarioDefinition; onChange: (fields: ScenarioFields, tag?: string) => void }) {
  const { thumbnail } = scenario;
  const parent = scenario.parentId ? (templateById(scenario.parentId) ?? presetById(scenario.parentId)) : null;
  return (
    <div className="space-y-3">
      <section className="pixel-panel-soft grid gap-3 p-3 sm:grid-cols-[14rem_1fr]" aria-label={t("Card")}>
        <ScenarioThumbnail thumbnail={thumbnail} className="h-28" />
        <div className="min-w-0 space-y-1">
          <h3 className="break-words font-pixel text-[1.05rem] font-bold text-cream-100">{scenarioTitle(scenario)}</h3>
          <p className="text-[0.76rem] leading-snug text-cream-200/85">{scenarioText(scenario) || t("No description.")}</p>
          <p className="text-[0.72rem] leading-snug text-cream-300/75">{goalSummary(scenario)}</p>
        </div>
      </section>
      <section className="pixel-panel-soft" aria-label={t("Details")}>
        <FormRow label={t("Name")}>
          {(describedBy) => (
            <TextControl value={scenarioTitle(scenario)} max={SCENARIO_TEXT.name} label={t("Name")} describedBy={describedBy} onChange={(name) => onChange({ name }, "name")} />
          )}
        </FormRow>
        <FormRow label={t("Description")} stacked>
          {(describedBy) => (
            <TextControl
              value={scenarioText(scenario)}
              max={SCENARIO_TEXT.description}
              multiline
              label={t("Description")}
              describedBy={describedBy}
              onChange={(description) => onChange({ description }, "description")}
            />
          )}
        </FormRow>
        <FormRow label={t("Author")} help={t("Shown to people you share this scenario with.")}>
          {(describedBy) => (
            <TextControl value={scenario.author} max={SCENARIO_TEXT.author} label={t("Author")} describedBy={describedBy} onChange={(author) => onChange({ author }, "author")} />
          )}
        </FormRow>
        <FormRow label={t("Version")} help={t("Raise it when you share a changed scenario.")}>
          {(describedBy) => (
            <TextControl value={scenario.version} max={SCENARIO_TEXT.version} label={t("Version")} describedBy={describedBy} onChange={(version) => onChange({ version }, "version")} />
          )}
        </FormRow>
      </section>
      <section className="pixel-panel-soft" aria-label={t("Picture")}>
        <FormRow label={t("Room")} help={t("Only for the picture. The room in the game is set under Visuals.")}>
          {(describedBy) => (
            <ChoiceControl
              value={thumbnail.theme}
              options={Object.entries(THEME_OPTIONS).map(([value, label]) => ({ value, label: t(label) }))}
              label={t("Room")}
              describedBy={describedBy}
              onChange={(theme) => onChange({ thumbnail: { ...thumbnail, theme: theme as ThemeId } })}
            />
          )}
        </FormRow>
        <FormRow label={t("Badge")}>
          {(describedBy) => (
            <ChoiceControl
              value={thumbnail.icon}
              options={SCENARIO_ICONS.map(([value, label]) => ({ value, label: t(label) }))}
              label={t("Badge")}
              describedBy={describedBy}
              onChange={(icon) => onChange({ thumbnail: { ...thumbnail, icon } })}
            />
          )}
        </FormRow>
        <FormRow label={t("Color")}>
          {() => <ColorControl value={thumbnail.accent} label={t("Color")} onChange={(accent) => onChange({ thumbnail: { ...thumbnail, accent } }, "accent")} />}
        </FormRow>
      </section>
      <section className="pixel-panel-soft" aria-label={t("Seed")}>
        <FormRow label={t("Seed")} help={t("With a fixed seed, everyone who plays this scenario meets the same guests on the same days.")}>
          {(describedBy) => (
            <ChoiceControl
              value={scenario.seedMode}
              options={SEED_MODES.map((mode) => ({ value: mode.value, label: t(mode.label) }))}
              label={t("Seed")}
              describedBy={describedBy}
              onChange={(seedMode) => onChange({ seedMode: seedMode as SeedMode })}
            />
          )}
        </FormRow>
        {scenario.seedMode === "fixed" && (
          <FormRow label={t("Seed number")}>
            {(describedBy) => (
              <NumberControl value={scenario.seed} min={1} max={MAX_SEED} step={1} unit="count" label={t("Seed number")} describedBy={describedBy} onChange={(seed) => onChange({ seed }, "seed")} />
            )}
          </FormRow>
        )}
        <FormRow label={t("Separate event seed")} help={t("0 uses the main seed for events and weather too.")}>
          {(describedBy) => (
            <NumberControl value={scenario.eventSeed} min={0} max={MAX_SEED} step={1} unit="count" label={t("Separate event seed")} describedBy={describedBy} onChange={(eventSeed) => onChange({ eventSeed }, "eventSeed")} />
          )}
        </FormRow>
      </section>
      {!isTemplateId(scenario.id) && (
        <p className="text-[0.68rem] text-cream-300/70">
          {parent && `${t("Started from: {name}", { name: t(parent.name) })} · `}
          {t("schema {schema}, game {game}", { schema: scenario.schemaVersion, game: scenario.gameVersion })}
          {scenario.checksum && ` · ${t("Checksum")} ${scenario.checksum}`}
        </p>
      )}
    </div>
  );
}
