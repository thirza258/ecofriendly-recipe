import type { RulesetSnapshot } from "../domain/configuration/configTypes";
import { applyPackages, type ContentPackage } from "../domain/packages";
import type { RuleSource } from "../domain/runs";
import { activePackages } from "./modService";

/**
 * The rules a new game is started with: a profile together with the content
 * packages in use. Scenarios are complete on their own and take none.
 */
export function ruleSourceOf(
  profileId: string,
  profileName: string,
  snapshot: RulesetSnapshot,
  packages: readonly ContentPackage[] = activePackages(),
): RuleSource {
  const applied = applyPackages(snapshot, packages);
  return { profileId, profileName, snapshot: applied.snapshot, packages: applied.used };
}
