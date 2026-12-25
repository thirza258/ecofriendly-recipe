import { formatCoins } from "../../domain/config";
import { completedDays, describeOutcome } from "../../domain/goals";
import { isRunOpen } from "../../domain/service";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";
import { Modal } from "../ui/Modal";
import { GoalList } from "./GoalList";

/** Shown once a scenario is won or lost. */
export function RunResultModal() {
  const progress = useGameStore((state) => state.progress);
  const run = useGameStore((state) => state.run);
  const { keepPlaying, quitToMenu, startCustomGame } = useGameStore.getState();
  const rules = useRules();
  if (!progress?.ext || !run || isRunOpen(progress)) return null;
  const { ext, stats } = progress;
  const won = ext.outcome === "won";

  const again = () =>
    startCustomGame({
      profileId: run.profileId,
      profileName: run.profileName,
      snapshot: run.snapshot,
      packages: run.packages,
      slotId: run.slotId,
      name: run.name,
      chefName: progress.chefName,
      restaurantName: progress.restaurantName,
      seedMode: run.seedMode,
      seed: progress.seed,
      eventSeed: ext.eventSeed === progress.seed ? 0 : ext.eventSeed,
      scenario: { objectives: run.objectives, winMode: run.winMode, failures: run.failures },
    });

  const facts: Array<[string, string]> = [
    [t("Days"), String(Math.max(completedDays(progress), 1))],
    [t("Guests served"), String(stats.served)],
    [t("Perfect dishes"), String(stats.perfect)],
    [t("Coins earned"), formatCoins(stats.totalCoinsEarned)],
    [t("Reputation"), String(progress.reputation)],
    [t("Seed"), String(progress.seed)],
  ];

  return (
    <Modal
      open
      dismissible={false}
      size="md"
      icon={won ? "trophy" : "moon"}
      accent={won ? "#ffc857" : "#e4574f"}
      title={won ? t("Scenario won") : t("Scenario lost")}
      subtitle={`${run.name} · ${describeOutcome(ext, run)}`}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={() => quitToMenu()}>
            {t("Main Menu")}
          </button>
          <button type="button" className="pixel-btn" onClick={keepPlaying}>
            {t("Keep playing without goals")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={again}>
            <PixelIcon name="play" size={9} />
            {won ? t("Play again") : t("Try again")}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <dl className="grid grid-cols-3 gap-1.5">
          {facts.map(([label, value]) => (
            <div key={label} className="border border-white/10 bg-black/15 px-2 py-1">
              <dt className="text-[0.64rem] text-cream-300/75">{label}</dt>
              <dd className="truncate text-[0.92rem] font-bold tabular-nums text-cream-100">{value}</dd>
            </div>
          ))}
        </dl>
        <GoalList run={run} progress={progress} rules={rules} />
        <p className="text-[0.68rem] text-cream-300/75">{t("Playing again replaces this saved game.")}</p>
      </div>
    </Modal>
  );
}
