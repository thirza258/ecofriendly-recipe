import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { FlavorGuide } from "./FlavorGuide";
import { ReputationPanel } from "./ReputationPanel";
import { ServedLog } from "./ServedLog";
import { playSfx } from "../../services/audio";
import { t } from "../../i18n";

type InfoTab = "guide" | "reputation" | "log";

const TABS: Array<{
  id: InfoTab;
  label: string;
  icon: "book" | "star" | "list";
}> = [
  { id: "guide", label: "Flavor Guide", icon: "book" },
  { id: "reputation", label: "Reputation", icon: "star" },
  { id: "log", label: "Served Log", icon: "list" },
];

export function InfoPanel() {
  const progress = useGameStore((state) => state.progress);
  const [tab, setTab] = useState<InfoTab>("guide");
  if (!progress) return null;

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

      <div className="tab-strip" role="tablist" aria-label={t("Information sections")}>
        {TABS.map((entry) => {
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
      </div>
    </section>
  );
}