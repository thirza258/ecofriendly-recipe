/**
 * Storage for configuration profiles.
 *
 * One record per profile, written in a single step: a save either replaces the
 * whole record or changes nothing. Up to three earlier versions are kept
 * beside it. When storage runs out, `localRecords` gives those up first.
 */
import { t } from "../i18n";
import { profileRecord, readProfile, type ProfileResult } from "../domain/configuration/configFiles";
import { CLASSIC_PRESET_ID, isPresetId, officialPresets, presetById } from "../domain/configuration/configPresets";
import { readSnapshot } from "../domain/configuration/configReader";
import type { ConfigurationProfile, ProfileMeta, RulesetSnapshot } from "../domain/configuration/configTypes";
import { PARAM_BY_PATH, type ConfigLevel } from "../domain/configuration/paramRegistry";
import { line, listOf, oneOf, shape, stamp } from "../domain/configuration/readers";
import { isPlainRecord } from "../domain/configuration/safeData";
import { VERSIONS_PREFIX, keysWithPrefix, readJson, removeRecord, writeJson, type WriteResult } from "./localRecords";

const PROFILE_PREFIX = "dinnerbits.config.profile.";
const HISTORY_PREFIX = VERSIONS_PREFIX;
const STUDIO_KEY = "dinnerbits.config.studio.v1";

export const CONFIG_KEYS = { PROFILE_PREFIX, HISTORY_PREFIX, STUDIO_KEY } as const;
export const MAX_PROFILES = 20;
const MAX_VERSIONS = 3;

export function metaOf(profile: ConfigurationProfile): ProfileMeta {
  const { ruleset: _ruleset, ...meta } = profile;
  void _ruleset;
  return meta;
}

const storedIds = () => keysWithPrefix(PROFILE_PREFIX).map((key) => key.slice(PROFILE_PREFIX.length));

/** Official presets first, then the player's profiles by most recent change. */
export function listProfiles(): ProfileMeta[] {
  const own: ProfileMeta[] = [];
  for (const id of storedIds()) {
    const result = loadProfile(id);
    if (result.ok) own.push(metaOf(result.profile));
  }
  own.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return [...officialPresets().map(metaOf), ...own];
}

export function loadProfile(id: string): ProfileResult {
  const preset = presetById(id);
  if (preset) return { ok: true, profile: preset, issues: [] };
  const raw = readJson(PROFILE_PREFIX + id);
  if (raw === null) return { ok: false, error: t("This profile no longer exists.") };
  const result = readProfile(raw);
  // The key is what the rest of the game refers to.
  if (result.ok) result.profile.id = id;
  return result;
}

/** Records that cannot be read are not listed anywhere, so they do not take up a place. */
export function hasProfileRoom(): boolean {
  const stored = storedIds();
  return stored.length < MAX_PROFILES || stored.filter((id) => loadProfile(id).ok).length < MAX_PROFILES;
}

export interface ProfileVersion {
  savedAt: string;
  name: string;
  ruleset: RulesetSnapshot;
}

function readVersions(id: string): unknown[] {
  const raw = readJson(HISTORY_PREFIX + id);
  return Array.isArray(raw) ? raw.slice(0, MAX_VERSIONS) : [];
}

const versionReader = shape<{ savedAt: string; name: string }>({ savedAt: stamp, name: line(60, "") });

/** Earlier saved versions of a profile, newest first. */
export function profileHistory(id: string): ProfileVersion[] {
  return readVersions(id).flatMap((raw) => {
    const meta = versionReader(raw);
    const ruleset = isPlainRecord(raw) ? readSnapshot(raw.ruleset) : null;
    return meta && ruleset ? [{ ...meta, ruleset }] : [];
  });
}

function writeHistory(id: string, versions: unknown[]) {
  let kept = versions.slice(0, MAX_VERSIONS);
  // Without enough room, only profiles with more versions than this one give some up.
  while (kept.length > 0 && !writeJson(HISTORY_PREFIX + id, kept, kept.length).ok) kept = kept.slice(0, -1);
  if (kept.length === 0) removeRecord(HISTORY_PREFIX + id);
}

export function saveProfile(profile: ConfigurationProfile): WriteResult {
  if (isPresetId(profile.id) || profile.kind === "official") {
    return { ok: false, error: t("Official presets cannot be changed.") };
  }
  const key = PROFILE_PREFIX + profile.id;
  const previous = readJson(key);
  if (previous === null && !hasProfileRoom()) {
    return {
      ok: false,
      error: t("You can keep up to {count} profiles. Export or delete one first.", { count: MAX_PROFILES }),
    };
  }
  const versions = readVersions(profile.id);
  const written = writeJson(key, profileRecord(profile));
  if (!written.ok) return written;
  // Only rule changes are worth going back to, not a new name.
  if (isPlainRecord(previous) && previous.checksum !== profile.checksum) {
    writeHistory(profile.id, [
      { savedAt: previous.updatedAt, name: previous.name, ruleset: previous.ruleset },
      ...versions,
    ]);
  }
  return written;
}

export function deleteProfile(id: string): void {
  removeRecord(PROFILE_PREFIX + id);
  removeRecord(HISTORY_PREFIX + id);
}

/** Studio preferences. They belong to this browser and are never exported. */
export interface StudioPreferences {
  defaultProfileId: string;
  favorites: string[];
  level: ConfigLevel;
}

const preferencesReader = shape<StudioPreferences>({
  defaultProfileId: line(80, CLASSIC_PRESET_ID),
  favorites: listOf((value) => (typeof value === "string" && PARAM_BY_PATH.has(value) ? value : undefined), 200),
  level: oneOf<ConfigLevel>(["basic", "advanced", "expert"], "basic"),
});

export function loadStudioPreferences(): StudioPreferences {
  return (
    preferencesReader(readJson(STUDIO_KEY) ?? {}) ?? {
      defaultProfileId: CLASSIC_PRESET_ID,
      favorites: [],
      level: "basic",
    }
  );
}

export function saveStudioPreferences(preferences: StudioPreferences): WriteResult {
  return writeJson(STUDIO_KEY, preferences);
}
