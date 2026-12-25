import { useMemo } from "react";
import { challengeRating } from "../../domain/configuration/difficultySummary";
import { hasErrors, validateSnapshot } from "../../domain/configuration/configValidation";
import { pendingRuleChanges } from "../../domain/rulesUpdate";
import { loadProfile } from "../../services/configService";
import { ruleSourceOf } from "../../services/ruleSource";
import { loadScenario } from "../../services/scenarioService";
import { profileTitle } from "../../stores/configStore";
import { useGameStore } from "../../stores/gameStore";
import { scenarioTitle } from "../../stores/scenarioStore";
import { t } from "../../i18n";
import { Modal } from "../ui/Modal";

const MOST_ROWS = 60;

/** The rules this game runs on, and an offer to adopt a newer version of them. */
export function RulesDialog({ onClose }: { onClose: () => void }) {
  const run = useGameStore((state) => state.run);
  const seed = useGameStore((state) => state.progress?.seed);
  const eventSeed = useGameStore((state) => state.progress?.ext?.eventSeed);
  const updateRunRules = useGameStore((state) => state.updateRunRules);

  const source = useMemo(() => {
    if (!run) return null;
    if (run.kind === "scenario") {
      const result = loadScenario(run.profileId);
      if (!result.ok) return null;
      const { scenario } = result;
      return ruleSourceOf(scenario.id, scenarioTitle(scenario), scenario.ruleset, []);
    }
    const result = loadProfile(run.profileId);
    return result.ok ? ruleSourceOf(result.profile.id, profileTitle(result.profile), result.profile.ruleset) : null;
  }, [run]);
  const changes = useMemo(() => (run && source ? pendingRuleChanges(run, source.snapshot) : []), [run, source]);
  const blocked = useMemo(() => changes.length > 0 && source !== null && hasErrors(validateSnapshot(source.snapshot)), [changes, source]);
  const rating = useMemo(() => (run ? challengeRating(run.snapshot) : null), [run]);
  if (!run) return null;

  return (
    <Modal
      open
      size="lg"
      icon="gear"
      title={t("Rules of this game")}
      subtitle={t("A game keeps the rules it started with, even when their profile changes.")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onClose}>
            {t("Close")}
          </button>
          {changes.length > 0 && (
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              disabled={blocked}
              onClick={() => {
                if (source && updateRunRules(source)) onClose();
              }}
            >
              {t("Apply these changes")}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-[0.76rem] text-cream-200/90">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
          {(
            [
              [t("Rules"), run.profileName],
              [t("Challenge"), rating ? `${t(rating.label)} (${rating.score}/100)` : "–"],
              [t("Seed"), eventSeed && eventSeed !== seed ? `${seed} / ${eventSeed}` : String(seed ?? "–")],
              [t("Checksum"), run.checksum],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[0.66rem] text-cream-300/75">{label}</dt>
              <dd className="break-words font-bold text-cream-100">{value}</dd>
            </div>
          ))}
        </dl>
        {run.packages.length > 0 && (
          <p>{t("Content packages: {names}", { names: run.packages.map((entry) => `${entry.name} ${entry.version}`).join(", ") })}</p>
        )}
        {!source ? (
          <p className="pixel-inset px-3 py-2">
            {t("“{name}” is no longer stored on this device. This game has its own copy of the rules and is not affected.", { name: run.profileName })}
          </p>
        ) : changes.length === 0 ? (
          <p className="pixel-inset px-3 py-2">{t("This game already follows the current version of “{name}”.", { name: source.profileName })}</p>
        ) : (
          <section className="space-y-2" aria-label={t("Changes since this game started")}>
            <h3 className="font-pixel text-[0.95rem] font-bold text-ember-300">{t("Changes since this game started")}</h3>
            <p>
              {t("“{name}” has changed. You can keep playing with the old rules, or adopt the new ones. Goals, coins, and progress stay as they are, and content that was removed remains usable where you already own it.", {
                name: source.profileName,
              })}
            </p>
            {blocked && (
              <p role="alert" className="text-tomato-400">
                {t("The new rules contain errors. Fix them in the editor first.")}
              </p>
            )}
            <div className="custom-scroll max-h-72 overflow-auto border border-white/10">
              <table className="w-full min-w-[26rem] text-left text-[0.72rem]">
                <thead>
                  <tr className="text-cream-300/75">
                    <th className="px-2 py-1 font-normal">{t("Setting")}</th>
                    <th className="px-2 py-1 font-normal">{t("Now")}</th>
                    <th className="px-2 py-1 font-normal">{t("After the update")}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.slice(0, MOST_ROWS).map((change) => (
                    <tr key={`${change.path}-${change.label}`} className="border-t border-white/8 align-top">
                      <td className="px-2 py-1 text-cream-100/90">{change.label}</td>
                      <td className="break-words px-2 py-1 text-cream-300/80">{change.before}</td>
                      <td className="break-words px-2 py-1 font-bold text-cream-100">{change.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {changes.length > MOST_ROWS && <p>{t("And {count} more.", { count: changes.length - MOST_ROWS })}</p>}
          </section>
        )}
      </div>
    </Modal>
  );
}
