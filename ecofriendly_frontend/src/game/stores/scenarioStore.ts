/**
 * State of the Scenario Creator: the list of scenarios and the one being
 * edited. Goals and rules share one undo history.
 */
import { create } from "zustand";
import { t } from "../i18n";
import { CLASSIC_PRESET_ID, presetById } from "../domain/configuration/configPresets";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type ConfigurationProfile,
  type RulesetSnapshot,
  type ScenarioDefinition,
} from "../domain/configuration/configTypes";
import { checksum } from "../domain/configuration/safeData";
import { uid } from "../domain/rng";
import { isPackagedId } from "../domain/packages";
import { exportScenario, parseScenarioFile } from "../domain/scenarios";
import { BLANK_TEMPLATE_ID, isTemplateId, templateById } from "../domain/scenarioTemplates";
import type { WriteResult } from "../services/localRecords";
import { deleteScenario, isFixedScenario, listScenarios, loadScenario, saveScenario } from "../services/scenarioService";
import { freeName, issuesAfterReading } from "./configStore";
import { createEditHistory } from "./editHistory";

export type ScenarioFields = Partial<Omit<ScenarioDefinition, "id" | "ruleset" | "parentId">>;

interface ScenarioStore {
  scenarios: ScenarioDefinition[];
  draft: ScenarioDefinition;
  saved: ScenarioDefinition | null;
  /** Rules "reset" goes back to. */
  original: RulesetSnapshot;
  undoStack: ScenarioDefinition[];
  redoStack: ScenarioDefinition[];
  copiedFrom: string | null;
  readIssues: ConfigIssue[];

  refresh: () => void;
  open: (id: string) => WriteResult;
  /** Store a new scenario made from another one, or from a profile's rules, and open it. */
  startFrom: (id: string) => WriteResult;
  startFromProfile: (profile: ConfigurationProfile) => WriteResult;
  change: (fields: ScenarioFields, tag?: string) => void;
  edit: (change: (rules: RulesetSnapshot) => RulesetSnapshot, tag?: string) => void;
  undo: () => void;
  redo: () => void;
  save: () => WriteResult;
  revert: () => void;
  remove: (id: string) => void;
  importText: (text: string) => WriteResult;
  exportText: (id: string) => string | null;
}

const newScenarioId = () => uid("scenario").replace(/[^a-z0-9_]/gi, "");

function originalOf(scenario: ScenarioDefinition): RulesetSnapshot {
  if (isPackagedId(scenario.id)) return scenario.ruleset;
  const id = isTemplateId(scenario.id) ? scenario.id : (scenario.parentId ?? "");
  const source = templateById(id) ?? presetById(id) ?? presetById(CLASSIC_PRESET_ID);
  return (source as { ruleset: RulesetSnapshot }).ruleset;
}

function copyOf(source: ScenarioDefinition, name: string): ScenarioDefinition {
  const now = new Date().toISOString();
  const official = isTemplateId(source.id);
  return {
    ...source,
    id: newScenarioId(),
    name,
    // Names of templates are translated on screen; a copy holds plain text.
    description: official ? t(source.description) : source.description,
    author: official ? "" : source.author,
    version: "1.0.0",
    parentId: official ? source.id : source.parentId,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    createdAt: now,
    updatedAt: now,
    checksum: checksum(source.ruleset),
  };
}

export const useScenarioStore = create<ScenarioStore>((set, get) => {
  const edits = createEditHistory<ScenarioDefinition>();

  const show = (draft: ScenarioDefinition, saved: ScenarioDefinition | null, issues: ConfigIssue[] = []) => {
    edits.split();
    set({ draft, saved, original: originalOf(draft), undoStack: [], redoStack: [], copiedFrom: null, readIssues: issues });
  };
  const names = () => get().scenarios.map(scenarioTitle);
  const copyName = (scenario: ScenarioDefinition) => freeName(t("{name} copy", { name: scenarioTitle(scenario) }), names());

  /** Change the draft, continuing in a copy when a fixed scenario is on screen. */
  const apply = (change: Partial<ScenarioDefinition>, tag: string) => {
    const { draft, undoStack } = get();
    const fixed = isFixedScenario(draft.id);
    const base = fixed ? copyOf(draft, copyName(draft)) : draft;
    set({
      draft: { ...base, ...change },
      undoStack: edits.push(undoStack, base, tag),
      redoStack: [],
      ...(fixed ? { saved: null, copiedFrom: draft.name, readIssues: [] } : {}),
    });
  };

  /** Store a new scenario and open it. Nothing changes when there is no room for one. */
  const add = (scenario: ScenarioDefinition): WriteResult => {
    const stored = saveScenario(scenario);
    if (!stored.ok) return stored;
    show(scenario, scenario);
    get().refresh();
    return stored;
  };

  const blank = templateById(BLANK_TEMPLATE_ID) as ScenarioDefinition;

  return {
    scenarios: listScenarios(),
    draft: blank,
    saved: blank,
    original: blank.ruleset,
    undoStack: [],
    redoStack: [],
    copiedFrom: null,
    readIssues: [],

    refresh: () => set({ scenarios: listScenarios() }),

    open: (id) => {
      const result = loadScenario(id);
      if (!result.ok) {
        get().refresh();
        return result;
      }
      show(result.scenario, result.scenario, issuesAfterReading(result.scenario, result.issues, get()));
      return { ok: true };
    },

    startFrom: (id) => {
      const result = loadScenario(id);
      return result.ok ? add(copyOf(result.scenario, copyName(result.scenario))) : result;
    },

    startFromProfile: (profile) => {
      const official = profile.kind === "official";
      const name = official ? t(profile.name) : profile.name;
      return add({
        ...copyOf(blank, freeName(t("{name} scenario", { name }), names())),
        description: official ? t(profile.description) : profile.description,
        parentId: official ? profile.id : profile.parentId,
        checksum: checksum(profile.ruleset),
        ruleset: profile.ruleset,
        thumbnail: { ...blank.thumbnail, theme: profile.ruleset.params.visuals.theme },
      });
    },

    change: (fields, tag = "") => {
      const { draft } = get();
      const changed = Object.entries(fields).filter(([key, value]) => value !== draft[key as keyof ScenarioDefinition]);
      if (changed.length > 0) apply(Object.fromEntries(changed), tag);
    },

    edit: (change, tag = "") => {
      const { draft } = get();
      const ruleset = change(draft.ruleset);
      if (ruleset !== draft.ruleset) apply({ ruleset }, tag);
    },

    undo: () => {
      const { draft, undoStack, redoStack } = get();
      const previous = undoStack[undoStack.length - 1];
      if (!previous) return;
      edits.split();
      set({ draft: previous, undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, draft] });
    },

    redo: () => {
      const { draft, undoStack, redoStack } = get();
      const next = redoStack[redoStack.length - 1];
      if (!next) return;
      edits.split();
      set({ draft: next, undoStack: [...undoStack, draft], redoStack: redoStack.slice(0, -1) });
    },

    save: () => {
      const { draft, saved } = get();
      if (isFixedScenario(draft.id)) return { ok: true };
      const next: ScenarioDefinition = {
        ...draft,
        name: draft.name.trim() || t("Unnamed scenario"),
        schemaVersion: CONFIG_SCHEMA_VERSION,
        gameVersion: GAME_VERSION,
        updatedAt: new Date().toISOString(),
        checksum: saved?.ruleset === draft.ruleset ? saved.checksum : checksum(draft.ruleset),
      };
      const result = saveScenario(next);
      if (!result.ok) return result;
      set({ draft: next, saved: next, copiedFrom: null, readIssues: [], scenarios: listScenarios() });
      return result;
    },

    revert: () => {
      const { saved } = get();
      if (saved) show(saved, saved);
      else get().open(BLANK_TEMPLATE_ID);
    },

    remove: (id) => {
      deleteScenario(id);
      if (get().draft.id === id) get().open(BLANK_TEMPLATE_ID);
      get().refresh();
    },

    importText: (text) => {
      const result = parseScenarioFile(text);
      if (!result.ok) return result;
      // A new ID and name, so an import can never land on an existing scenario.
      const scenario = { ...result.scenario, id: newScenarioId(), name: freeName(result.scenario.name, names()) };
      const stored = saveScenario(scenario);
      if (!stored.ok) return stored;
      show(scenario, scenario, result.issues);
      get().refresh();
      return stored;
    },

    exportText: (id) => {
      const { draft } = get();
      if (id === draft.id) return exportScenario({ ...draft, checksum: checksum(draft.ruleset) });
      const result = loadScenario(id);
      return result.ok ? exportScenario(result.scenario) : null;
    },
  };
});

/** Templates are translated, everything else is shown as written. */
export const scenarioTitle = (scenario: Pick<ScenarioDefinition, "id" | "name">) =>
  isTemplateId(scenario.id) ? t(scenario.name) : scenario.name;

export const scenarioText = (scenario: Pick<ScenarioDefinition, "id" | "description">) =>
  isTemplateId(scenario.id) ? t(scenario.description) : scenario.description;

export function hasUnsavedScenario({ draft, saved }: Pick<ScenarioStore, "draft" | "saved">): boolean {
  if (isFixedScenario(draft.id)) return false;
  if (!saved) return true;
  return (Object.keys(draft) as Array<keyof ScenarioDefinition>).some((key) => draft[key] !== saved[key]);
}
