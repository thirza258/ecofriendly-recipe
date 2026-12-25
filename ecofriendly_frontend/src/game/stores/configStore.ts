/**
 * State of the Configuration Studio: the list of profiles and the one being
 * edited. Nothing here touches a running game. A game gets its own copy of the
 * rules when it starts.
 */
import { create } from "zustand";
import { t } from "../i18n";
import { exportProfile, parseProfileFile } from "../domain/configuration/configFiles";
import { CLASSIC_PRESET_ID, presetById } from "../domain/configuration/configPresets";
import {
  CONFIG_SCHEMA_VERSION,
  GAME_VERSION,
  type ConfigIssue,
  type ConfigurationProfile,
  type ProfileKind,
  type ProfileMeta,
  type RulesetContent,
  type RulesetSnapshot,
} from "../domain/configuration/configTypes";
import { idFieldOf, type ContentListKey } from "../domain/configuration/contentSchema";
import type { ContentEntry } from "../domain/configuration/configReader";
import {
  PARAM_BY_PATH,
  getParam,
  type ConfigLevel,
  type ParamValue,
  type SectionId,
} from "../domain/configuration/paramRegistry";
import {
  withContent,
  withEntry,
  withSectionReset,
  withValue,
  withoutEntry,
} from "../domain/configuration/rulesetEdits";
import { checksum } from "../domain/configuration/safeData";
import { uid } from "../domain/rng";
import {
  deleteProfile,
  listProfiles,
  loadProfile,
  loadStudioPreferences,
  saveProfile,
  saveStudioPreferences,
  type StudioPreferences,
} from "../services/configService";
import type { WriteResult } from "../services/localRecords";
import { createEditHistory } from "./editHistory";

export type ProfileDetails = Partial<Pick<ProfileMeta, "name" | "description" | "author">> & {
  kind?: Exclude<ProfileKind, "official">;
};

/** What an edit can change, and so what undo and redo bring back. */
type EditableProfile = Pick<ConfigurationProfile, "name" | "description" | "author" | "kind" | "ruleset">;

interface ConfigStore {
  profiles: ProfileMeta[];
  preferences: StudioPreferences;
  /** The profile on screen. An official preset is shown until the first edit. */
  draft: ConfigurationProfile;
  /** The last saved version of the draft, or null when it was never saved. */
  saved: ConfigurationProfile | null;
  /** Rules "reset" goes back to: the preset the profile started from. */
  original: RulesetSnapshot;
  undoStack: EditableProfile[];
  redoStack: EditableProfile[];
  /** Name of the preset an edit has just copied, for the notice in the Studio. */
  copiedFrom: string | null;
  /** Problems found while reading the opened or imported profile. */
  readIssues: ConfigIssue[];

  refresh: () => void;
  open: (id: string) => WriteResult;
  /** Store a copy of any profile and open it. Nothing changes when there is no room for one. */
  startFrom: (id: string, name?: string) => WriteResult;
  describe: (details: ProfileDetails) => void;
  save: () => WriteResult;
  revert: () => void;
  remove: (id: string) => void;
  importText: (text: string) => WriteResult;
  exportText: (id?: string) => string | null;

  edit: (change: (rules: RulesetSnapshot) => RulesetSnapshot, tag?: string) => void;
  setParam: (path: string, value: ParamValue) => void;
  resetParam: (path: string) => void;
  resetSection: (section: SectionId) => void;
  resetAll: () => void;
  setContent: (content: Partial<RulesetContent>, tag?: string) => void;
  putEntry: <L extends ContentListKey>(list: L, entry: ContentEntry<L>) => void;
  removeEntry: (list: ContentListKey, id: string) => void;
  undo: () => void;
  redo: () => void;

  setDefault: (id: string) => void;
  toggleFavorite: (path: string) => void;
  setLevel: (level: ConfigLevel) => void;
}

const newProfileId = () => uid("profile").replace(/[^a-z0-9_]/gi, "");

const editable = ({ name, description, author, kind, ruleset }: ConfigurationProfile): EditableProfile => ({
  name,
  description,
  author,
  kind,
  ruleset,
});

/** Presets are the only thing a profile can be reset to. */
function originalOf(profile: ConfigurationProfile): RulesetSnapshot {
  const preset = presetById(profile.parentId ?? CLASSIC_PRESET_ID) ?? presetById(CLASSIC_PRESET_ID);
  return (preset as ConfigurationProfile).ruleset;
}

function copyOf(source: ConfigurationProfile, name: string): ConfigurationProfile {
  const now = new Date().toISOString();
  const official = source.kind === "official";
  return {
    ...source,
    id: newProfileId(),
    name,
    // Descriptions of presets are translated on screen; a copy holds plain text.
    description: official ? t(source.description) : source.description,
    kind: "custom",
    author: official ? "" : source.author,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    createdAt: now,
    updatedAt: now,
    // A copy of a copy still belongs to the preset it all started with.
    parentId: official ? source.id : source.parentId,
    checksum: checksum(source.ruleset),
  };
}

/**
 * What was repaired in a file stays listed when the same record is opened
 * again. The stored record is already clean, so reading it finds nothing.
 */
export function issuesAfterReading(
  record: { id: string; updatedAt: string },
  found: ConfigIssue[],
  open: { saved: { id: string; updatedAt: string } | null; readIssues: ConfigIssue[] },
): ConfigIssue[] {
  const same = open.saved?.id === record.id && open.saved.updatedAt === record.updatedAt;
  return found.length === 0 && same ? open.readIssues : found;
}

/** "Name", "Name 2", "Name 3" … so copies stay distinguishable. */
export function freeName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  const stem = name.replace(/ \d+$/, "");
  for (let number = 2; ; number++) {
    const candidate = `${stem} ${number}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

export const useConfigStore = create<ConfigStore>((set, get) => {
  const edits = createEditHistory<EditableProfile>();

  const show = (profile: ConfigurationProfile, saved: ConfigurationProfile | null, issues: ConfigIssue[] = []) => {
    edits.split();
    set({
      draft: profile,
      saved,
      original: originalOf(profile),
      undoStack: [],
      redoStack: [],
      copiedFrom: null,
      readIssues: issues,
    });
  };

  const names = () => get().profiles.map(profileTitle);
  const copyName = (profile: ConfigurationProfile) => freeName(t("{name} copy", { name: profileTitle(profile) }), names());

  /** Change the draft. Presets are templates: the first change continues in a new profile. */
  const apply = (change: Partial<EditableProfile>, tag: string) => {
    const { draft, undoStack } = get();
    const official = draft.kind === "official";
    const base = official ? copyOf(draft, copyName(draft)) : draft;
    set({
      draft: { ...base, ...change },
      undoStack: edits.push(undoStack, editable(base), tag),
      redoStack: [],
      ...(official ? { saved: null, copiedFrom: draft.name, readIssues: [] } : {}),
    });
  };

  const updatePreferences = (change: Partial<StudioPreferences>) => {
    const preferences = { ...get().preferences, ...change };
    set({ preferences });
    saveStudioPreferences(preferences);
  };

  const classic = presetById(CLASSIC_PRESET_ID) as ConfigurationProfile;

  return {
    profiles: listProfiles(),
    preferences: loadStudioPreferences(),
    draft: classic,
    saved: classic,
    original: classic.ruleset,
    undoStack: [],
    redoStack: [],
    copiedFrom: null,
    readIssues: [],

    refresh: () => set({ profiles: listProfiles(), preferences: loadStudioPreferences() }),

    open: (id) => {
      const result = loadProfile(id);
      if (!result.ok) {
        get().refresh();
        return result;
      }
      show(result.profile, result.profile, issuesAfterReading(result.profile, result.issues, get()));
      return { ok: true };
    },

    startFrom: (id, name) => {
      // The draft may hold unsaved edits; copying it copies what is on screen.
      const source = get().draft.id === id ? { ok: true as const, profile: get().draft } : loadProfile(id);
      if (!source.ok) return source;
      const copy = copyOf(source.profile, name ? freeName(name, names()) : copyName(source.profile));
      const stored = saveProfile(copy);
      if (!stored.ok) return stored;
      show(copy, copy);
      set({ profiles: listProfiles() });
      return stored;
    },

    describe: (details) => {
      const { draft } = get();
      const fields = Object.keys(details) as Array<keyof ProfileDetails>;
      if (draft.kind === "official" || fields.every((field) => details[field] === draft[field])) return;
      apply(details, `details/${fields.join()}`);
    },

    save: () => {
      const { draft, saved } = get();
      if (draft.kind === "official") return { ok: true };
      const name = draft.name.trim() || t("Unnamed profile");
      const next: ConfigurationProfile = {
        ...draft,
        name,
        schemaVersion: CONFIG_SCHEMA_VERSION,
        gameVersion: GAME_VERSION,
        updatedAt: new Date().toISOString(),
        checksum: saved?.ruleset === draft.ruleset ? saved.checksum : checksum(draft.ruleset),
      };
      const result = saveProfile(next);
      if (!result.ok) return result;
      set({ draft: next, saved: next, copiedFrom: null, readIssues: [], profiles: listProfiles() });
      return result;
    },

    revert: () => {
      const { saved } = get();
      if (saved) show(saved, saved);
      else get().open(CLASSIC_PRESET_ID);
    },

    remove: (id) => {
      deleteProfile(id);
      if (get().preferences.defaultProfileId === id) updatePreferences({ defaultProfileId: CLASSIC_PRESET_ID });
      if (get().draft.id === id) get().open(CLASSIC_PRESET_ID);
      set({ profiles: listProfiles() });
    },

    importText: (text) => {
      const result = parseProfileFile(text);
      if (!result.ok) return result;
      // A new ID and name, so an import can never land on an existing profile.
      const profile: ConfigurationProfile = {
        ...result.profile,
        id: newProfileId(),
        name: freeName(result.profile.name, names()),
        kind: "community",
      };
      const stored = saveProfile(profile);
      if (!stored.ok) return stored;
      show(profile, profile, result.issues);
      set({ profiles: listProfiles() });
      return stored;
    },

    exportText: (id) => {
      const { draft } = get();
      if (id === undefined || id === draft.id) {
        return exportProfile({ ...draft, checksum: checksum(draft.ruleset) });
      }
      const result = loadProfile(id);
      return result.ok ? exportProfile(result.profile) : null;
    },

    edit: (change, tag = "") => {
      const { draft } = get();
      const ruleset = change(draft.ruleset);
      if (ruleset !== draft.ruleset) apply({ ruleset }, tag);
    },

    setParam: (path, value) => get().edit((rules) => withValue(rules, path, value), path),

    resetParam: (path) => {
      const entry = PARAM_BY_PATH.get(path);
      if (entry) get().setParam(path, getParam(get().original.params, entry));
    },

    resetSection: (section) => get().edit((rules) => withSectionReset(rules, get().original, section)),

    resetAll: () => get().edit(() => get().original),

    setContent: (content, tag) => get().edit((rules) => withContent(rules, content), tag),

    putEntry: (list, entry) => {
      const id = String((entry as unknown as Record<string, unknown>)[idFieldOf(list)]);
      get().edit((rules) => withEntry(rules, list, entry), `${list}/${id}`);
    },

    removeEntry: (list, id) => get().edit((rules) => withoutEntry(rules, list, id)),

    undo: () => {
      const { draft, undoStack, redoStack } = get();
      const previous = undoStack[undoStack.length - 1];
      if (!previous) return;
      edits.split();
      set({
        draft: { ...draft, ...previous },
        undoStack: undoStack.slice(0, -1),
        redoStack: [...redoStack, editable(draft)],
      });
    },

    redo: () => {
      const { draft, undoStack, redoStack } = get();
      const next = redoStack[redoStack.length - 1];
      if (!next) return;
      edits.split();
      set({
        draft: { ...draft, ...next },
        undoStack: [...undoStack, editable(draft)],
        redoStack: redoStack.slice(0, -1),
      });
    },

    setDefault: (id) => updatePreferences({ defaultProfileId: id }),

    toggleFavorite: (path) => {
      const { favorites } = get().preferences;
      updatePreferences({
        favorites: favorites.includes(path) ? favorites.filter((item) => item !== path) : [...favorites, path],
      });
    },

    setLevel: (level) => updatePreferences({ level }),
  };
});

/** True while the draft holds changes that are not saved yet. */
export function hasUnsavedChanges(state: Pick<ConfigStore, "draft" | "saved">): boolean {
  const { draft, saved } = state;
  if (draft.kind === "official") return false;
  if (!saved) return true;
  const fields: Array<keyof EditableProfile> = ["ruleset", "name", "description", "author", "kind"];
  return fields.some((field) => draft[field] !== saved[field]);
}

export const profileTitle = (profile: Pick<ProfileMeta, "kind" | "name">) =>
  profile.kind === "official" ? t(profile.name) : profile.name;

