import { useMemo, useState } from "react";
import { challengeRating } from "../../domain/configuration/difficultySummary";
import type { RulesetSnapshot, ScenarioDefinition, SeedMode } from "../../domain/configuration/configTypes";
import { placeOf } from "../../domain/configuration/configDiff";
import { validateSnapshot } from "../../domain/configuration/configValidation";
import { compileRuleset } from "../../domain/configuration/configResolver";
import { withinRanges } from "../../domain/configuration/numberRanges";
import { describeFailure, describeObjective } from "../../domain/goals";
import { MAX_SEED } from "../../domain/runs";
import { SCENARIO_PATH, validateGoals } from "../../domain/scenarios";
import { activePackages } from "../../services/modService";
import { MAX_RUN_SLOTS, hasFreeRunSlot, newSlotId } from "../../services/runSaveService";
import { ruleSourceOf } from "../../services/ruleSource";
import { useGameStore } from "../../stores/gameStore";
import { t } from "../../i18n";
import { ChoiceControl, FormRow, NumberControl, TextControl, ToggleControl } from "../configuration/controls";
import { Modal } from "../ui/Modal";

export interface GameSource {
  profileId: string;
  profileName: string;
  snapshot: RulesetSnapshot;
  scenario?: Pick<ScenarioDefinition, "objectives" | "winMode" | "failures" | "seedMode" | "seed" | "eventSeed">;
}

const SEED_MODES: ReadonlyArray<{ value: SeedMode; label: string }> = [
  { value: "random", label: "Random every time" },
  { value: "fixed", label: "A seed I choose" },
  { value: "daily", label: "Today's seed" },
];

/** Names and seed for a new custom game. Mount it only while it is open. */
export function StartGameDialog({ source, onClose }: { source: GameSource; onClose: () => void }) {
  const startCustomGame = useGameStore((state) => state.startCustomGame);
  const { scenario } = source;
  const [available] = useState(() => (scenario ? [] : activePackages()));
  const [withPackages, setWithPackages] = useState(true);
  const ready = useMemo(
    () => ruleSourceOf(source.profileId, source.profileName, source.snapshot, withPackages ? available : []),
    [source, available, withPackages],
  );
  const { snapshot } = ready;
  const rules = useMemo(() => compileRuleset(withinRanges(snapshot)), [snapshot]);
  const [name, setName] = useState(source.profileName);
  const [chefName, setChefName] = useState("Chef Rowan");
  const [restaurantName, setRestaurantName] = useState(() => t(source.snapshot.params.restaurant.name));
  const [seedMode, setSeedMode] = useState<SeedMode>(scenario?.seedMode ?? "random");
  const [seed, setSeed] = useState(scenario?.seed || 1);
  const [eventSeed, setEventSeed] = useState(scenario?.eventSeed ?? 0);
  // Checked here as well, because the caller's result may lag behind an edit.
  const errors = useMemo(
    () =>
      [...validateSnapshot(snapshot), ...(scenario ? validateGoals(scenario, snapshot) : [])]
        .filter((issue) => issue.severity === "error")
        .map(({ path, message }) => {
          const place = path.startsWith(SCENARIO_PATH) ? t("Goals") : placeOf(path, snapshot.content);
          return place ? `${place}: ${message}` : message;
        }),
    [snapshot, scenario],
  );
  const blocked = errors.length > 0;
  const rating = useMemo(() => (blocked ? null : challengeRating(snapshot)), [blocked, snapshot]);
  const room = hasFreeRunSlot();

  const start = () => {
    const started = startCustomGame({
      ...ready,
      slotId: newSlotId(),
      name: name.trim() || source.profileName,
      chefName: chefName.trim() || "Chef",
      restaurantName: restaurantName.trim() || t("The Little Ladle"),
      seedMode,
      seed,
      eventSeed,
      ...(scenario
        ? { scenario: { objectives: scenario.objectives, winMode: scenario.winMode, failures: scenario.failures } }
        : {}),
    });
    if (started) onClose();
  };

  return (
    <Modal
      open
      size="md"
      icon="play"
      title={t("Start a custom game")}
      subtitle={t("The game keeps its own copy of these rules. Story Mode is not affected.")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" disabled={blocked || !room} onClick={start}>
            {t("Start game")}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {blocked && (
          <div role="alert" className="border border-tomato-500/50 bg-tomato-500/10 px-3 py-2 text-[0.76rem] text-cream-100">
            {ready.packages.length > 0
              ? t("These rules contain errors. Fix them in the editor, or start without content packages.")
              : t("These rules contain errors. Fix them in the editor before you start.")}
            <ul className="mt-1 list-disc pl-4 text-[0.72rem] text-cream-200/90">
              {errors.slice(0, 3).map((text, index) => (
                <li key={index}>{text}</li>
              ))}
            </ul>
          </div>
        )}
        {!room && (
          <p role="alert" className="border border-tomato-500/50 bg-tomato-500/10 px-3 py-2 text-[0.76rem] text-cream-100">
            {t("All {count} custom save slots are in use. Delete one first.", { count: MAX_RUN_SLOTS })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.76rem] text-cream-200/85">
          <span>
            {t("Rules")}: <strong className="text-cream-100">{source.profileName}</strong>
          </span>
          {rating && (
            <span>
              {t("Challenge")}: <strong className="text-cream-100">{t(rating.label)}</strong> ({rating.score}/100)
            </span>
          )}
        </div>
        {scenario && (scenario.objectives.length > 0 || scenario.failures.length > 0) && (
          <div className="pixel-inset space-y-1 px-3 py-2 text-[0.74rem] text-cream-200/85">
            {scenario.objectives.length > 0 && (
              <p>
                <strong className="text-sage-300">{scenario.winMode === "all" ? t("Reach every goal") : t("Reach one goal")}: </strong>
                {scenario.objectives.map((objective) => describeObjective(objective, rules)).join(" · ")}
              </p>
            )}
            {scenario.failures.length > 0 && (
              <p>
                <strong className="text-tomato-400">{t("You lose if")}: </strong>
                {scenario.failures.map((failure) => describeFailure(failure)).join(" · ")}
              </p>
            )}
          </div>
        )}
        <div className="pixel-panel-soft">
          <FormRow label={t("Name of this game")}>
            {(describedBy) => <TextControl value={name} max={60} label={t("Name of this game")} describedBy={describedBy} onChange={setName} />}
          </FormRow>
          <FormRow label={t("Chef name")}>
            {(describedBy) => <TextControl value={chefName} max={24} label={t("Chef name")} describedBy={describedBy} onChange={setChefName} />}
          </FormRow>
          <FormRow label={t("Restaurant name")}>
            {(describedBy) => (
              <TextControl value={restaurantName} max={28} label={t("Restaurant name")} describedBy={describedBy} onChange={setRestaurantName} />
            )}
          </FormRow>
          {available.length > 0 && (
            <FormRow label={t("Content packages")} help={available.map(({ manifest }) => `${manifest.name} ${manifest.version}`).join(", ")}>
              {(describedBy) => <ToggleControl value={withPackages} label={t("Use content packages")} describedBy={describedBy} onChange={setWithPackages} />}
            </FormRow>
          )}
          <FormRow
            label={t("Seed")}
            help={t("The seed decides guests, cravings, events, and weather. The same rules, seed, and actions always give the same game.")}
          >
            {(describedBy) => (
              <ChoiceControl
                value={seedMode}
                options={SEED_MODES.map((mode) => ({ value: mode.value, label: t(mode.label) }))}
                label={t("Seed")}
                describedBy={describedBy}
                onChange={(value) => setSeedMode(value as SeedMode)}
              />
            )}
          </FormRow>
          {seedMode === "fixed" && (
            <FormRow label={t("Seed number")}>
              {(describedBy) => (
                <NumberControl value={seed} min={1} max={MAX_SEED} step={1} unit="count" label={t("Seed number")} describedBy={describedBy} onChange={setSeed} />
              )}
            </FormRow>
          )}
          <FormRow label={t("Separate event seed")} help={t("0 uses the main seed for events and weather too.")}>
            {(describedBy) => (
              <NumberControl value={eventSeed} min={0} max={MAX_SEED} step={1} unit="count" label={t("Separate event seed")} describedBy={describedBy} onChange={setEventSeed} />
            )}
          </FormRow>
        </div>
      </div>
    </Modal>
  );
}
