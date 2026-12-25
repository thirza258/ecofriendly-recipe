import { useMemo, useState } from "react";
import { compileRuleset } from "../../domain/configuration/configResolver";
import { withinRanges } from "../../domain/configuration/numberRanges";
import type { Ruleset, RulesetSnapshot } from "../../domain/configuration/configTypes";
import { checksum } from "../../domain/configuration/safeData";
import { MAX_EXPERIMENTS, recordExperiment, testDish, usableRecipe } from "../../domain/laboratory";
import { dishKey, dishNameFromKey } from "../../domain/orders";
import { uid } from "../../domain/rng";
import { RulesContext } from "../../hooks/useRules";
import { useTextMemo } from "../../hooks/useTexts";
import { useExperimentStore } from "../../stores/experimentStore";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { LabPantry, LabPot } from "./Bench";
import { DishAnalysis } from "./DishAnalysis";
import { Experiments } from "./Experiments";
import { GuestResults, ScoreDetails } from "./GuestResults";
import { Suggestions } from "./Suggestions";

export interface LabProfile {
  id: string;
  name: string;
  snapshot: RulesetSnapshot;
}

function SaveExperiment({ profile, rules }: { profile: LabProfile; rules: Ruleset }) {
  const { recipe, guestIds, seed, record } = useExperimentStore();
  const notify = useGameStore((state) => state.notify);
  const [name, setName] = useState("");
  const usable = usableRecipe(recipe, rules);
  const tasted = guestIds.some((id) => rules.customerById[id]);
  const dishName = usable.length > 0 ? dishNameFromKey(dishKey(usable.map((item) => item.ingredientId)), rules) : "";
  const save = () => {
    const experiment = recordExperiment(
      {
        id: uid("experiment"),
        name: name.trim() || dishName,
        createdAt: new Date().toISOString(),
        profileId: profile.id,
        profileName: profile.name,
        checksum: checksum(profile.snapshot),
        seed,
      },
      recipe,
      testDish(recipe, guestIds, seed, rules),
      rules,
    );
    if (!experiment) return;
    const result = record(experiment);
    if (result.ok) {
      const { dropped } = result;
      notify(
        t("Experiment saved"),
        dropped
          ? t("Only {count} experiments are kept. The oldest one was removed: {name}.", { count: MAX_EXPERIMENTS, name: dropped.name })
          : experiment.name,
        dropped ? "info" : "success",
        "notebook",
      );
      setName("");
    } else notify(t("Could not save the experiment"), result.error, "error", "save");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <input
        type="text"
        className="pixel-input min-w-0 flex-1"
        value={name}
        maxLength={60}
        placeholder={dishName || t("Name of the experiment")}
        aria-label={t("Name of the experiment")}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-sm" disabled={usable.length === 0 || !tasted} onClick={save}>
        <PixelIcon name="save" size={9} />
        {t("Save experiment")}
      </button>
    </div>
  );
}

/**
 * Bench, tasting guests, and analysis under one set of rules. `original` adds a
 * comparison with the rules before the player's edits.
 */
export function LabWorkspace({ profile, original, wide }: { profile: LabProfile; original?: RulesetSnapshot; wide?: boolean }) {
  const { recipe, guestIds, focusId, seed, experiments } = useExperimentStore();
  const [view, setView] = useState<"bench" | "history">("bench");
  const rules = useMemo(() => compileRuleset(withinRanges(profile.snapshot)), [profile.snapshot]);
  const tests = useTextMemo(() => testDish(recipe, guestIds, seed, rules), [recipe, guestIds, seed, rules]);
  const baseline = useMemo(
    () => (original && original !== profile.snapshot ? testDish(recipe, guestIds, seed, compileRuleset(original)) : null),
    [original, profile.snapshot, recipe, guestIds, seed],
  );
  const focused = tests.find((test) => test.guest.id === focusId) ?? tests[0] ?? null;

  return (
    <RulesContext.Provider value={rules}>
      <div className="space-y-2.5">
        <div className="flex gap-1" role="tablist" aria-label={t("Laboratory")}>
          {(
            [
              ["bench", t("Bench")],
              ["history", t("Experiments ({count})", { count: experiments.length })],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} className={`pixel-chip ${view === id ? "pixel-chip-active" : ""}`} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        {view === "history" ? (
          <Experiments rules={rules} onRepeat={() => setView("bench")} />
        ) : (
          <div className={`grid items-start gap-2.5 ${wide ? "lg:grid-cols-[17rem_1fr]" : ""}`}>
            <LabPantry rules={rules} className={wide ? "h-72 lg:sticky lg:top-0 lg:h-[calc(100dvh-8.5rem)]" : "h-56"} />
            <div className="min-w-0 space-y-2.5">
              <div className={`grid items-start gap-2.5 ${wide ? "xl:grid-cols-2" : ""}`}>
                <div className="space-y-2.5">
                  <LabPot rules={rules} />
                  {recipe.length > 0 && <SaveExperiment profile={profile} rules={rules} />}
                  {focused && <Suggestions test={focused} recipe={recipe} rules={rules} />}
                </div>
                <GuestResults rules={rules} tests={tests} baseline={baseline} />
              </div>
              {focused && <ScoreDetails test={focused} rules={rules} />}
              <DishAnalysis recipe={recipe} target={focused?.target ?? null} targetName={focused?.guest.name ?? ""} rules={rules} />
            </div>
          </div>
        )}
      </div>
    </RulesContext.Provider>
  );
}
