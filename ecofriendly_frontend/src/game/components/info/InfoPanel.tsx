import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { FlavorGuide } from "./FlavorGuide";
import { ReputationPanel } from "./ReputationPanel";
import { ServedLog } from "./ServedLog";
import { onDemand } from "../ui/onDemand";
import { playSfx } from "../../services/audio";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

// Only configured games have these, so Story Mode does not load them.
const RunPanel = onDemand("panel", () => import("../run/RunPanel").then((module) => module.RunPanel));
const GuestsPanel = onDemand("panel", () => import("../run/GuestsPanel").then((module) => module.GuestsPanel));
const FinancePanel = onDemand("panel", () => import("../run/FinancePanel").then((module) => module.FinancePanel));

type InfoTab = "guide" | "reputation" | "log" | "run" | "guests" | "finance";

interface TabEntry {
  id: InfoTab;
  label: string;
  icon: "book" | "star" | "list" | "trophy" | "people" | "coin";
}

const TABS: TabEntry[] = [
  { id: "guide", label: "Flavor Guide", icon: "book" },
  { id: "reputation", label: "Reputation", icon: "star" },
  { id: "log", label: "Served Log", icon: "list" },
];
const RUN_TAB: TabEntry = { id: "run", label: "This game", icon: "trophy" };
const GUESTS_TAB: TabEntry = { id: "guests", label: "Regulars", icon: "people" };
const FINANCE_TAB: TabEntry = { id: "finance", label: "Finances", icon: "coin" };

export function InfoPanel() {
  const progress = useGameStore((state) => state.progress);
  const run = useGameStore((state) => state.run);
  const { finance } = useRules().params.upkeep;
  const [chosen, setTab] = useState<InfoTab>(run && run.objectives.length > 0 ? "run" : "guide");
  if (!progress) return null;
  const tabs = run ? [RUN_TAB, ...TABS, GUESTS_TAB, ...(finance ? [FINANCE_TAB] : [])] : TABS;
  const tab = tabs.some((entry) => entry.id === chosen) ? chosen : "guide";

  return (
    <section className="pane h-full" aria-label={t("Information")}>
      <header className="pane-header">
        <span className="text-plum-400">
          <PixelIcon name="book" size={13} />
        </span>
        <h2 className="pane-title">{t("Information")}</h2>
        <span className="ml-auto hidden items-center gap-1.5 text-[0.55rem] text-cream-300/40 sm:flex">
          <StarRating stars={progress.stars} size={7} />
          <span className="text-cream-300/20">·</span>
          <span>{t("{count} flavors tasted", { count: progress.discovered.length })}</span>
        </span>
      </header>

      <div
        className={`tab-strip ${run ? "hide-scrollbar overflow-x-auto overflow-y-hidden" : ""}`}
        role="tablist"
        aria-label={t("Information sections")}
      >
        {tabs.map((entry) => {
          const active = tab === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`info-${entry.id}`}
              id={`tab-${entry.id}`}
              className={`tab ${active ? "tab-active" : ""}`}
              onClick={() => {
                setTab(entry.id);
                playSfx("click");
              }}
            >
              <PixelIcon name={entry.icon} size={9} />
              {t(entry.label)}
              {entry.id === "log" && progress.servedLog.length > 0 && (
                <span className="ml-0.5 border border-white/10 bg-black/25 px-0.5 text-[0.45rem] text-cream-300/45">
                  {Math.min(progress.servedLog.length, 99)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col"
        role="tabpanel"
        id={`info-${tab}`}
        aria-labelledby={`tab-${tab}`}
      >
        {tab === "guide" && <FlavorGuide />}
        {tab === "reputation" && <ReputationPanel />}
        {tab === "log" && <ServedLog />}
        {tab === "run" && <RunPanel />}
        {tab === "guests" && <GuestsPanel />}
        {tab === "finance" && <FinancePanel />}
      </div>
    </section>
  );
}