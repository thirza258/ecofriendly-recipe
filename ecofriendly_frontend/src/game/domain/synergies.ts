import type { ConflictHit, SynergyRule } from "./types";
import { CONFLICT_DATA, SYNERGY_DATA } from "./content/synergyData";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { conditionsHold, type RuleContext } from "./configuration/ruleEngine";
import { localizeRecord } from "../i18n";

// The official pairings. Configured games read `rules.synergies`.

export const SYNERGIES: SynergyRule[] = SYNERGY_DATA.map((synergy) =>
  localizeRecord(synergy, ["label", "description"]),
);

export const CONFLICT_RULES = CONFLICT_DATA.map((conflict) =>
  localizeRecord(conflict, ["label", "description"]),
);

export const CONFLICT_BY_ID: Record<string, ConflictHit> = Object.fromEntries(
  CONFLICT_RULES.map((rule) => [rule.id, rule]),
);

export const SYNERGY_BY_PAIR: Record<string, SynergyRule> = Object.fromEntries(
  SYNERGIES.map((rule) => [[...rule.ingredients].sort().join("+"), rule]),
);

/**
 * Pairings a dish triggers, strongest priority first, up to the profile limit.
 * `context` supplies values for conditional pairings; without it they stay off.
 */
export function findSynergies(
  ingredientIds: string[],
  rules: Ruleset,
  context?: RuleContext,
  level = 8,
): SynergyRule[] {
  rules ??= OFFICIAL_RULES;
  const set = new Set(ingredientIds);
  return rules.synergies
    .filter(
      (rule) =>
        rule.ingredients.every((id) => set.has(id)) &&
        (rule.minLevel ?? 1) <= level &&
        conditionsHold(rule.conditions, context ?? {}),
    )
    .slice(0, rules.params.synergy.limit);
}
