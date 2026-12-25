/**
 * Scenarios: templates of the game, those the player made or imported (one
 * record each), and those that come with content packages.
 */
import { t } from "../i18n";
import type { ScenarioDefinition } from "../domain/configuration/configTypes";
import { readScenario, scenarioRecord, type ScenarioResult } from "../domain/scenarios";
import { isPackagedId, scenariosOf } from "../domain/packages";
import { isTemplateId, scenarioTemplates, templateById } from "../domain/scenarioTemplates";
import { keysWithPrefix, readJson, removeRecord, writeJson, type WriteResult } from "./localRecords";
import { activePackages } from "./modService";

const PREFIX = "dinnerbits.scenario.";
export const SCENARIO_KEYS = { PREFIX } as const;
export const MAX_SCENARIOS = 20;

/** Templates and packaged scenarios stay as they are. Editing one makes a copy. */
export const isFixedScenario = (id: string) => isTemplateId(id) || isPackagedId(id);

const packagedScenarios = () => activePackages().flatMap(scenariosOf);

const storedIds = () => keysWithPrefix(PREFIX).map((key) => key.slice(PREFIX.length));

export function loadScenario(id: string): ScenarioResult {
  const template = templateById(id);
  if (template) return { ok: true, scenario: template, issues: [] };
  if (isPackagedId(id)) {
    const scenario = packagedScenarios().find((entry) => entry.id === id);
    return scenario ? { ok: true, scenario, issues: [] } : { ok: false, error: t("The content package with this scenario is not in use.") };
  }
  const raw = readJson(PREFIX + id);
  if (raw === null) return { ok: false, error: t("This scenario no longer exists.") };
  const result = readScenario(raw);
  if (result.ok) result.scenario.id = id;
  return result;
}

/** Templates, then packaged scenarios, then the player's by most recent change. */
export function listScenarios(): ScenarioDefinition[] {
  const own: ScenarioDefinition[] = [];
  for (const id of storedIds()) {
    const result = loadScenario(id);
    if (result.ok) own.push(result.scenario);
  }
  own.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return [...scenarioTemplates(), ...packagedScenarios(), ...own];
}

export function saveScenario(scenario: ScenarioDefinition): WriteResult {
  if (isFixedScenario(scenario.id)) return { ok: false, error: t("Templates cannot be changed. Save a copy instead.") };
  // Records that cannot be read are not listed anywhere, so they do not take up a place.
  const known = storedIds();
  const full = () => known.length >= MAX_SCENARIOS && known.filter((id) => loadScenario(id).ok).length >= MAX_SCENARIOS;
  if (!known.includes(scenario.id) && full()) {
    return { ok: false, error: t("You can keep {count} scenarios. Delete one first.", { count: MAX_SCENARIOS }) };
  }
  return writeJson(PREFIX + scenario.id, scenarioRecord(scenario));
}

export function deleteScenario(id: string): void {
  removeRecord(PREFIX + id);
}
