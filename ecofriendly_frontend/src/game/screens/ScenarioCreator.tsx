import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import type { CompareSource } from "../components/configuration/ReviewPages";
import { RulesWorkbench, type WorkbenchPage } from "../components/configuration/RulesWorkbench";
import { ParamGroups } from "../components/configuration/ParamFields";
import { StartingState } from "../components/configuration/StartingState";
import { LabWorkspace } from "../components/flavor-laboratory/LabWorkspace";
import { StartGameDialog, type GameSource } from "../components/run/StartGameDialog";
import { CastPage } from "../components/scenario-editor/CastPage";
import { GoalsPage } from "../components/scenario-editor/GoalsPage";
import { OverviewPage } from "../components/scenario-editor/OverviewPage";
import { ScenarioThumbnail } from "../components/scenario-editor/ScenarioThumbnail";
import { FileButton } from "../components/ui/FileButton";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import type { ScenarioDefinition } from "../domain/configuration/configTypes";
import { PARAM_BY_PATH, type ParamEntry } from "../domain/configuration/paramRegistry";
import { SCENARIO_PATH, goalSummary, validateGoals } from "../domain/scenarios";
import { BLANK_TEMPLATE_ID, isTemplateId, scenarioTemplates } from "../domain/scenarioTemplates";
import { loadProfile } from "../services/configService";
import { downloadText } from "../services/download";
import { MAX_SCENARIOS, isFixedScenario } from "../services/scenarioService";
import { profileTitle, useConfigStore } from "../stores/configStore";
import { useGameStore } from "../stores/gameStore";
import { hasUnsavedScenario, scenarioText, scenarioTitle, useScenarioStore } from "../stores/scenarioStore";
import { PixelIcon } from "../sprites/icons";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { useTextMemo } from "../hooks/useTexts";
import { t } from "../i18n";

/** Settings of the first morning that people look for beside the stock. */
const START_PARAMS = [
  "economy.startingCoins",
  "progression.startingLevel",
  "progression.startingReputation",
  "progression.unlockEverything",
  "restaurant.name",
  "restaurant.tables",
  "restaurant.maxSeats",
  "restaurant.stations",
  "restaurant.maxStations",
]
  .map((path) => PARAM_BY_PATH.get(path))
  .filter((entry): entry is ParamEntry => Boolean(entry));

const gameOf = (scenario: ScenarioDefinition): GameSource => ({
  profileId: scenario.id,
  profileName: scenarioTitle(scenario),
  snapshot: scenario.ruleset,
  scenario,
});

function ScenarioCard({
  scenario,
  onPlay,
  onEdit,
  onCopy,
  onDelete,
}: {
  scenario: ScenarioDefinition;
  onPlay: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete?: () => void;
}) {
  const title = scenarioTitle(scenario);
  const goals = useTextMemo(() => goalSummary(scenario), [scenario]);
  const exportText = useScenarioStore((state) => state.exportText);
  return (
    <li className="pixel-panel-soft flex flex-col gap-2 p-2.5">
      <ScenarioThumbnail thumbnail={scenario.thumbnail} />
      <div>
        <h3 className="break-words font-pixel text-[0.98rem] font-bold leading-tight text-cream-100">{title}</h3>
        {!isTemplateId(scenario.id) && (
          <p className="text-[0.66rem] text-cream-300/65">
            {scenario.author && `${scenario.author} · `}
            {t("Version {version}", { version: scenario.version })}
          </p>
        )}
      </div>
      <p className="text-[0.74rem] leading-snug text-cream-200/85">{scenarioText(scenario) || t("No description.")}</p>
      <p className="flex-1 text-[0.7rem] leading-snug text-cream-300/75">{goals}</p>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-sm" aria-label={t("Play {name}", { name: title })} onClick={onPlay}>
          <PixelIcon name="play" size={8} />
          {t("Play")}
        </button>
        <button type="button" className="pixel-btn pixel-btn-sm" aria-label={t("Edit {name}", { name: title })} onClick={onEdit}>
          {t("Edit")}
        </button>
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" aria-label={t("Duplicate {name}", { name: title })} onClick={onCopy}>
          {t("Duplicate")}
        </button>
        <button
          type="button"
          className="pixel-btn pixel-btn-ghost pixel-btn-sm"
          aria-label={t("Export {name}", { name: title })}
          onClick={() => {
            const text = exportText(scenario.id);
            if (text) downloadText(`dinnerbits-scenario-${title}`, text);
          }}
        >
          {t("Export")}
        </button>
        {onDelete && (
          <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm ml-auto" aria-label={t("Delete {name}", { name: title })} onClick={onDelete}>
            <PixelIcon name="trash" size={9} />
          </button>
        )}
      </div>
    </li>
  );
}

function ScenarioList({ onEdit, onPlay }: { onEdit: () => void; onPlay: (source: GameSource) => void }) {
  const scenarios = useScenarioStore((state) => state.scenarios);
  const { open, startFrom, startFromProfile, remove, importText } = useScenarioStore.getState();
  const profiles = useConfigStore((state) => state.profiles);
  const { goToScreen, notify } = useGameStore.getState();
  const [doomed, setDoomed] = useState<ScenarioDefinition | null>(null);
  const [base, setBase] = useState("");
  const own = scenarios.filter((scenario) => !isFixedScenario(scenario.id));
  const packaged = scenarios.filter((scenario) => isFixedScenario(scenario.id) && !isTemplateId(scenario.id));

  const attempt = (result: { ok: true } | { ok: false; error: string }, title: string) => {
    if (!result.ok) notify(title, result.error, "error", "save");
    return result.ok;
  };
  const edit = (id: string) => {
    if (attempt(open(id), t("Could not open the scenario"))) onEdit();
  };
  const create = () => {
    if (base === "") {
      if (attempt(startFrom(BLANK_TEMPLATE_ID), t("Could not create the scenario"))) onEdit();
      return;
    }
    const result = loadProfile(base);
    if (!attempt(result, t("Could not open the profile")) || !result.ok) return;
    if (attempt(startFromProfile(result.profile), t("Could not create the scenario"))) onEdit();
  };
  const card = (scenario: ScenarioDefinition) => (
    <ScenarioCard
      key={scenario.id}
      scenario={scenario}
      onPlay={() => onPlay(gameOf(scenario))}
      onEdit={() => edit(scenario.id)}
      onCopy={() => {
        if (attempt(startFrom(scenario.id), t("Could not create the scenario"))) {
          notify(t("Scenario created"), useScenarioStore.getState().draft.name, "success", "save");
        }
      }}
      onDelete={isFixedScenario(scenario.id) ? undefined : () => setDoomed(scenario)}
    />
  );

  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-[76rem] space-y-4 px-3 py-3 text-cream-100 sm:px-6 sm:py-5">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => goToScreen("menu")}>
          <PixelIcon name="left" size={9} />
          {t("Main menu")}
        </button>
        <div className="min-w-[12rem] flex-1">
          <h1 className="font-arcade text-[0.8rem] leading-relaxed">{t("Scenarios")}</h1>
          <p className="text-[0.76rem] text-cream-300/80">{t("Restaurants with their own rules, goals, and ways to lose.")}</p>
        </div>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => goToScreen("custom")}>
          {t("Saved games")}
        </button>
      </header>
      <section className="space-y-2" aria-label={t("Your scenarios")}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-pixel text-[1.05rem] font-bold text-ember-300">{t("Your scenarios")}</h2>
          <span className="text-[0.7rem] text-cream-300/70">{t("{count} of {max}", { count: own.length, max: MAX_SCENARIOS })}</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <select className="pixel-select w-52" value={base} aria-label={t("Rules for the new scenario")} onChange={(event) => setBase(event.target.value)}>
              <option value="">{t("Start with Story Mode rules")}</option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {t("Start with {name}", { name: profileTitle(profile) })}
                </option>
              ))}
            </select>
            <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-sm" onClick={create}>
              <PixelIcon name="plus" size={8} />
              {t("New scenario")}
            </button>
            <FileButton
              onError={(message) => notify(t("Import failed"), message, "error")}
              onText={(text) => {
                if (!attempt(importText(text), t("Import failed"))) return;
                const { draft, readIssues } = useScenarioStore.getState();
                notify(
                  t("Scenario imported"),
                  readIssues.length > 0
                    ? t("{name}: {count} entries were repaired. See Validation.", { name: draft.name, count: readIssues.length })
                    : draft.name,
                  readIssues.length > 0 ? "info" : "success",
                  "save",
                );
              }}
            >
              {t("Import")}
            </FileButton>
          </div>
        </div>
        {own.length === 0 ? (
          <p className="pixel-inset px-3 py-5 text-[0.78rem] text-cream-300/80">
            {t("Nothing here yet. Create a scenario, or edit a template: it stays as it is and you get a copy.")}
          </p>
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{own.map(card)}</ul>
        )}
      </section>
      {packaged.length > 0 && (
        <section className="space-y-2" aria-label={t("From content packages")}>
          <h2 className="font-pixel text-[1.05rem] font-bold text-ember-300">{t("From content packages")}</h2>
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{packaged.map(card)}</ul>
        </section>
      )}
      <section className="space-y-2" aria-label={t("Templates")}>
        <h2 className="font-pixel text-[1.05rem] font-bold text-ember-300">{t("Templates")}</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {scenarios.filter((scenario) => isTemplateId(scenario.id)).map(card)}
        </ul>
      </section>
      <ConfirmDialog
        open={doomed !== null}
        title={t("Delete this scenario?")}
        message={t("{name} will be removed. Games already started with it keep working.", { name: doomed?.name ?? "" })}
        confirmLabel={t("Delete")}
        tone="danger"
        icon="trash"
        onCancel={() => setDoomed(null)}
        onConfirm={() => {
          if (doomed) remove(doomed.id);
          setDoomed(null);
        }}
      />
    </div>
  );
}

function ScenarioEditor({ onClose, onPlay }: { onClose: () => void; onPlay: (source: GameSource) => void }) {
  const store = useScenarioStore();
  const preferences = useConfigStore((state) => state.preferences);
  const { setLevel, toggleFavorite } = useConfigStore.getState();
  const profiles = useConfigStore((state) => state.profiles);
  const notify = useGameStore((state) => state.notify);
  const [leaving, setLeaving] = useState(false);
  const { draft, change, edit, original } = store;
  const unsaved = hasUnsavedScenario(store);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const save = useCallback((): boolean => {
    const { save: write, draft: current } = useScenarioStore.getState();
    if (isFixedScenario(current.id)) return true;
    const result = write();
    if (result.ok) notify(t("Scenario saved"), useScenarioStore.getState().draft.name, "success", "save");
    else notify(t("Could not save the scenario"), result.error, "error", "save");
    return result.ok;
  }, [notify]);

  const settled = useDeferredValue(draft);
  const goalIssues = useTextMemo(() => validateGoals(settled, settled.ruleset), [settled]);
  const goals = useMemo(
    () => ({ objectives: draft.objectives, winMode: draft.winMode, failures: draft.failures }),
    [draft.objectives, draft.winMode, draft.failures],
  );

  const pages: WorkbenchPage[] = [
    {
      id: "overview",
      label: t("Overview"),
      icon: "notebook",
      description: t("Name, picture, author, and seed."),
      render: () => <OverviewPage scenario={draft} onChange={change} />,
    },
    {
      id: "goals",
      label: t("Goals"),
      icon: "trophy",
      issuePrefix: SCENARIO_PATH,
      description: t("What wins this scenario, and what ends it early."),
      render: () => <GoalsPage scenario={draft} onChange={change} />,
    },
    {
      id: "cast",
      label: t("Ingredients and guests"),
      icon: "people",
      description: t("Choose what the market sells, who visits, and what may happen."),
      render: () => <CastPage />,
    },
    {
      id: "start",
      label: t("First morning"),
      icon: "play",
      description: t("What the restaurant owns when the doors open."),
      render: () => (
        <div className="space-y-3">
          <ParamGroups entries={START_PARAMS} showAllLevels />
          <StartingState />
        </div>
      ),
    },
  ];

  const saved = isFixedScenario(draft.id) ? null : store.saved;
  const compareSources = useTextMemo<CompareSource[]>(
    () => [
      ...(saved ? [{ id: "saved", label: t("The last saved version"), load: () => saved.ruleset }] : []),
      ...scenarioTemplates()
        .filter((template) => template.id !== draft.id)
        .map((template) => ({ id: template.id, label: scenarioTitle(template), load: () => template.ruleset })),
      ...profiles.map((profile) => ({
        id: profile.id,
        label: profileTitle(profile),
        load: () => {
          const result = loadProfile(profile.id);
          return result.ok ? result.profile.ruleset : null;
        },
      })),
    ],
    [saved, draft.id, profiles],
  );

  return (
    <>
      <RulesWorkbench
        rules={draft.ruleset}
        original={original}
        edit={edit}
        undo={store.undoStack.length > 0 ? store.undo : null}
        redo={store.redoStack.length > 0 ? store.redo : null}
        level={preferences.level}
        setLevel={setLevel}
        favorites={preferences.favorites}
        toggleFavorite={toggleFavorite}
        pages={pages}
        startPage="overview"
        hiddenSections={["audio", "accessibility"]}
        extraIssues={goalIssues}
        readIssues={store.readIssues}
        compareSources={compareSources}
        tabPanels={{
          test: <LabWorkspace profile={{ id: draft.id, name: scenarioTitle(draft), snapshot: draft.ruleset }} original={original} />,
        }}
        scenario={goals}
        onSave={save}
        title={
          <>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm"
              aria-label={t("All scenarios")}
              onClick={() => (unsaved ? setLeaving(true) : onClose())}
            >
              <PixelIcon name="left" size={9} />
              <span className="hidden sm:inline">{t("All scenarios")}</span>
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="line-clamp-2 font-arcade text-[0.55rem] leading-relaxed text-cream-100 sm:text-[0.62rem]">{t("Scenario Creator")}</h1>
              <p className="truncate text-[0.72rem] text-cream-300/80">
                {scenarioTitle(draft)}
                {unsaved && <span className="ml-1.5 text-ember-300">{t("(not saved)")}</span>}
              </p>
            </div>
          </>
        }
        notice={
          store.copiedFrom && (
            <p role="status" className="flex-none border-b-2 border-black/50 bg-ember-400/10 px-3 py-1.5 text-[0.74rem] text-cream-100">
              {t("{name} stays as it is. You are now editing your own copy.", { name: t(store.copiedFrom) })}
            </p>
          )
        }
        footer={(status) => (
          <>
            <p className="mr-auto basis-full text-[0.72rem] text-cream-300/80 sm:basis-auto" aria-live="polite">
              {status.errors > 0 ? (
                <span className="text-tomato-400">{t("Errors: {count}", { count: status.errors })}</span>
              ) : (
                <span className="text-sage-300">{t("Ready to play")}</span>
              )}
              {status.warnings > 0 && <span className="ml-2 text-ember-300">{t("Warnings: {count}", { count: status.warnings })}</span>}
              <span className="ml-2">{t("Rule changes: {count}", { count: status.changes })}</span>
            </p>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm"
              disabled={isFixedScenario(draft.id) || status.changes === 0}
              onClick={() => {
                status.resetAll();
                notify(t("Rules reset"), t("Goals are unchanged. Undo brings your rules back."), "info", "gear");
              }}
            >
              {t("Reset rules")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => status.goTo("simulation")}>
              {t("Test")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => status.goTo("issues")}>
              {t("Validate")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" disabled={!unsaved} onClick={save}>
              {t("Save")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-primary pixel-btn-sm"
              onClick={() => {
                if (status.errors > 0) status.goTo("issues");
                else if (!unsaved || save()) onPlay(gameOf(useScenarioStore.getState().draft));
              }}
            >
              <PixelIcon name="play" size={9} />
              {t("Play")}
            </button>
          </>
        )}
      />
      <Modal
        open={leaving}
        size="sm"
        icon="save"
        title={t("Save your changes?")}
        onClose={() => setLeaving(false)}
        footer={
          <>
            <button type="button" className="pixel-btn pixel-btn-ghost" onClick={() => setLeaving(false)}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-danger"
              onClick={() => {
                store.revert();
                onClose();
              }}
            >
              {t("Discard")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => save() && onClose()}>
              {t("Save")}
            </button>
          </>
        }
      >
        <p className="text-[0.8rem] leading-relaxed text-cream-200/90">
          {t("{name} has changes that are not saved yet.", { name: scenarioTitle(draft) })}
        </p>
      </Modal>
    </>
  );
}

/** Browse, play, and build scenarios. */
export function ScenarioCreator() {
  useDocumentTitle(t("Scenarios — DinnerBits"));
  // Unsaved work survives a trip to another screen, so go straight back to it.
  const [editing, setEditing] = useState(() => hasUnsavedScenario(useScenarioStore.getState()));
  const [starting, setStarting] = useState<GameSource | null>(null);
  return (
    <>
      {editing ? (
        <ScenarioEditor onClose={() => setEditing(false)} onPlay={setStarting} />
      ) : (
        <ScenarioList onEdit={() => setEditing(true)} onPlay={setStarting} />
      )}
      {starting && <StartGameDialog source={starting} onClose={() => setStarting(null)} />}
    </>
  );
}
