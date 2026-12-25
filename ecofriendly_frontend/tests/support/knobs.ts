/**
 * Nothing in the Studio may be decoration that pretends to be a setting.
 *
 * The tests in tests/knobs move one value at a time and compare what the
 * engine does. A new setting or content field without a visible effect fails
 * there until it is wired up or listed as display only. They are split over
 * several files because each runs a few hundred small games.
 */
import { PARAM_ENTRIES, type ParamGroupId, type ParamOverrides } from "../../src/game/domain/configuration/paramRegistry";
import { PARAM_SETUPS, busySnapshot, changedParam } from "./busyRules";
import { fingerprint } from "./fingerprint";

/** Settings the interface or the store reads, and the engine never needs. */
export const INTERFACE_ONLY = PARAM_ENTRIES.filter(
  ({ path, group }) =>
    group === "visuals" ||
    ["time.autosaveSeconds", "restaurant.description", "upkeep.finance", "weather.visible"].includes(path),
);

/** Which file checks which settings. The last part takes whatever is left. */
const PARTS: Record<"world" | "kitchen", readonly ParamGroupId[]> = {
  world: ["time", "arrivals", "limits", "difficulty", "restaurant", "service", "events", "weather", "seasons"],
  kitchen: ["cooking", "freshness", "quality", "flavor", "synergy", "conflicts", "scoring", "targets"],
};

const bases = new Map<string, string>();

/** The unchanged restaurant, worked out once for each setup. */
export function baseOf(setup?: ParamOverrides): string {
  const name = JSON.stringify(setup ?? null);
  let base = bases.get(name);
  if (!base) {
    base = fingerprint(busySnapshot(setup));
    bases.set(name, base);
  }
  return base;
}

/** Settings of one part that change nothing in the game. */
export function idleSettings(part: "world" | "kitchen" | "business"): string[] {
  const listed: readonly ParamGroupId[] = part === "business" ? [...PARTS.world, ...PARTS.kitchen] : PARTS[part];
  return PARAM_ENTRIES.filter((entry) => {
    if (INTERFACE_ONLY.includes(entry) || listed.includes(entry.group) === (part === "business")) return false;
    const setup = PARAM_SETUPS[entry.path];
    return fingerprint(changedParam(busySnapshot(setup), entry)) === baseOf(setup);
  }).map((entry) => entry.path);
}
