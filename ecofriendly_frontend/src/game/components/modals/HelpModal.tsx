import { useGameStore } from "../../stores/gameStore";
import { FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import type { Ruleset } from "../../domain/configuration/configTypes";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

const STEPS = [
  {
    icon: "people" as const,
    title: "1 · Read the craving",
    body:
      "Click any seated guest. Their riddle is a flavor profile in disguise: words like 'fiery', 'earthy', or 'citrusy' map directly to the six flavor meters.",
    color: "#6cc7c3",
  },
  {
    icon: "pantry" as const,
    title: "2 · Build the dish",
    body:
      "Take their order, then drag ingredients into a cooking station (or tap the + on a pantry card). Each ingredient adds its flavors, scaled by quantity and freshness.",
    color: "#8fbf7f",
  },
  {
    icon: "pot" as const,
    title: "3 · Watch the meters",
    body:
      "The live meters show your flavor profile. Dashed bands mark the customer's target. Pairings add bonuses; overloads and too many ingredients muddy the result.",
    color: "#ffc857",
  },
  {
    icon: "bell" as const,
    title: "4 · Cook and serve",
    body:
      "Start cooking, then serve when the pot is ready. Score 95+ for a perfect dish. A guest whose patience reaches zero leaves and costs you reputation.",
    color: "#ffb3cf",
  },
];

/** The steps with this game's numbers. The official ones keep their wording. */
function stepBody(step: (typeof STEPS)[number], rules: Ruleset): string {
  const { perfect } = rules.params.scoring;
  if (step.icon === "bell" && perfect !== 95) {
    return t(
      "Start cooking, then serve when the pot is ready. Score {perfect}+ for a perfect dish. A guest whose patience reaches zero leaves and costs you reputation.",
      { perfect },
    );
  }
  if (step.icon === "people" && rules.visibleFlavors.length !== 6) {
    return t(
      "Click any seated guest. Their riddle is a flavor profile in disguise: words like 'fiery', 'earthy', or 'citrusy' map directly to the flavor meters.",
    );
  }
  return t(step.body);
}

/** Grade ranges. The official ones keep their translated wording. */
function gradeLines(rules: Ruleset): string[] {
  const { perfect, great, good, meh, poor } = rules.params.scoring;
  if (perfect === 95 && great === 80 && good === 65 && meh === 45 && poor === 25) {
    return [
      t("95–100 Perfect · 80–94 Excellent"),
      t("65–79 Good · 45–64 Acceptable"),
      t("25–44 Poor · 0–24 Terrible (no payment)"),
    ];
  }
  return [
    t("{perfect}+ Perfect · {great}+ Excellent", { perfect, great }),
    t("{good}+ Good · {meh}+ Acceptable", { good, meh }),
    t("{poor}+ Poor · below that Terrible (no payment)", { poor }),
  ];
}

export function HelpModal() {
  const rules = useRules();
  const open = useGameStore((state) => state.helpOpen);
  const setOpen = useGameStore((state) => state.setHelpOpen);
  return (
    <Modal
      open={open}
      title={t("How to Cook in DinnerBits")}
      subtitle={t("A cozy game about reading between the flavors.")}
      icon="book"
      onClose={() => setOpen(false)}
      size="lg"
      accent="#ffc857"
      footer={
        <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => setOpen(false)}>
          {t("Back to the kitchen")}
        </button>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {STEPS.map((step) => (
          <div
            key={step.title}
            className="flex items-start gap-2 border border-white/8 bg-white/[0.025] p-2"
            style={{ borderLeft: `3px solid ${step.color}` }}
          >
            <span
              className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center border border-black/40"
              style={{ color: step.color, background: `${step.color}10` }}
            >
              <PixelIcon name={step.icon} size={13} />
            </span>
            <div>
              <div className="text-[0.72rem] font-bold text-cream-100/85">{t(step.title)}</div>
              <p className="mt-0.5 text-[0.62rem] leading-relaxed text-cream-300/50">
                {stepBody(step, rules)}
              </p>
            </div>
          </div>
        ))}
      </div>

      <h3 className="micro-label mb-1.5 mt-4 text-cream-300/55">{rules.visibleFlavors.length === 6 ? t("The six flavors") : t("Flavors in this game")}</h3>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {rules.visibleFlavors.map((flavor) => (
          <div
            key={flavor}
            className="flex items-start gap-2 border border-white/8 bg-black/12 px-2 py-1.5"
          >
            <span style={{ color: rules.flavors[flavor].color }} className="mt-0.5">
              <FlavorIcon flavor={flavor} size={15} />
            </span>
            <div className="min-w-0">
              <div
                className="text-[0.68rem] font-bold"
                style={{ color: rules.flavors[flavor].color }}
              >
                {rules.flavors[flavor].label}
              </div>
              <p className="text-[0.58rem] leading-snug text-cream-300/45">
                {rules.flavors[flavor].description}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="border border-ember-400/20 bg-ember-400/[0.05] p-2">
          <div className="flex items-center gap-1.5 text-[0.66rem] font-bold text-ember-300">
            <PixelIcon name="star" size={10} />
            {t("Scoring, at a glance")}
          </div>
          <ul className="mt-1 space-y-0.5 text-[0.6rem] leading-relaxed text-cream-300/50">
            {gradeLines(rules).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div className="border border-tide-400/20 bg-tide-400/[0.04] p-2">
          <div className="flex items-center gap-1.5 text-[0.66rem] font-bold text-tide-300">
            <PixelIcon name="clock" size={10} />
            {t("Patience & pace")}
          </div>
          <p className="mt-1 text-[0.6rem] leading-relaxed text-cream-300/50">
            {t("Faster guests lose patience sooner. Serve while patience is high for bigger payments. You can change game speed and pause any time; flavor math never depends on the clock.")}
          </p>
        </div>
      </div>

      <div className="mt-3 border border-white/8 bg-black/12 p-2">
        <div className="flex items-center gap-1.5 text-[0.66rem] font-bold text-cream-200/75">
          <PixelIcon name="gear" size={9} />
          {t("Controls & accessibility")}
        </div>
        <p className="mt-1 text-[0.6rem] leading-relaxed text-cream-300/45">
          {t("Everything is reachable by keyboard: Tab to move, Enter or Space to activate, Escape to close dialogs. Drag-and-drop is optional — every ingredient has an “add to pot” button. Flavor names accompany every color, and timers can be paused from the top bar.")}
        </p>
      </div>
    </Modal>
  );
}
