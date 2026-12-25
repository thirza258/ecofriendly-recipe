import { createContext, useContext } from "react";
import type { Ruleset } from "../domain/configuration/configTypes";
import { useGameStore } from "../stores/gameStore";

/** Overrides the active rules for one part of the interface, such as the laboratory. */
export const RulesContext = createContext<Ruleset | null>(null);

/** The rules in effect here: the provided ones, otherwise those of the loaded game. */
export function useRules(): Ruleset {
  const active = useGameStore((state) => state.rules);
  return useContext(RulesContext) ?? active;
}
