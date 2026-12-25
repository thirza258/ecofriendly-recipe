import { useEffect, useState } from "react";
import { useGameStore } from "../stores/gameStore";
import { useGameTick } from "../hooks/useGameTick";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { TopBar } from "../components/layout/TopBar";
import { DiningRoom } from "../components/dining/DiningRoom";
import { CookingStation } from "../components/kitchen/CookingStation";
import { Pantry } from "../components/pantry/Pantry";
import { InfoPanel } from "../components/info/InfoPanel";
import { EventIntroModal } from "../components/modals/EventIntroModal";
import { DailyReportModal } from "../components/modals/DailyReportModal";
import { PauseModal } from "../components/modals/PauseModal";
import { UnsavedGameDialog } from "../components/run/UnsavedGameDialog";
import { ServeResultCard } from "../components/ui/ServeResultCard";
import { onDemand } from "../components/ui/onDemand";
import { PixelIcon, type IconName } from "../sprites/icons";
import { playSfx } from "../services/audio";
import { t } from "../i18n";

// Only scenarios can be won or lost, so Story Mode does not load this.
const RunResultModal = onDemand("dialog", () => import("../components/run/RunResultModal").then((module) => module.RunResultModal));

const StoryScene = onDemand("dialog", () => import("../components/story/StoryScene").then((module) => module.StoryScene));

/** Get past a scene that could not be loaded. */
function leaveStory() {
  const { progress, answerStory, finishStory } = useGameStore.getState();
  if (progress?.stories?.open?.stage === "offer") answerStory("decline");
  else finishStory();
}

type MobilePane = "dining" | "kitchen" | "pantry" | "info";

const MOBILE_TABS: Array<{ id: MobilePane; label: string; icon: IconName }> = [
  { id: "dining", label: "Dining", icon: "people" },
  { id: "kitchen", label: "Kitchen", icon: "station" },
  { id: "pantry", label: "Pantry", icon: "pantry" },
  { id: "info", label: "Info", icon: "book" },
];

export function Gameplay() {
  const progress = useGameStore((state) => state.progress);
  const eventIntroOpen = useGameStore((state) => state.eventIntroOpen);
  const pendingReport = useGameStore((state) => state.progress?.pendingReport);
  const settingsOpen = useGameStore((state) => state.settingsOpen);
  const helpOpen = useGameStore((state) => state.helpOpen);
  const loadOpen = useGameStore((state) => state.loadOpen);
  const creditsOpen = useGameStore((state) => state.creditsOpen);
  const paused = useGameStore((state) => state.paused);
  const isRun = useGameStore((state) => state.run !== null);
  const storyOpen = useGameStore((state) => Boolean(state.progress?.stories?.open));
  const setPaused = useGameStore((state) => state.setPaused);
  const isDesktop = useMediaQuery("(min-width: 1200px)");
  const [pane, setPane] = useState<MobilePane>("dining");

  useGameTick();
  useDocumentTitle(
    progress
      ? t("Day {day} — {restaurant} — DinnerBits", {
          day: progress.day,
          restaurant: progress.restaurantName,
        })
      : "DinnerBits",
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      if (
        paused ||
        eventIntroOpen ||
        Boolean(pendingReport) ||
        settingsOpen ||
        helpOpen ||
        loadOpen ||
        creditsOpen
      ) {
        return;
      }
      setPaused(true);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    paused,
    eventIntroOpen,
    pendingReport,
    settingsOpen,
    helpOpen,
    loadOpen,
    creditsOpen,
    setPaused,
  ]);

  if (!progress) {
    return (
      <div className="app-bg flex h-screen items-center justify-center">
        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          onClick={() => useGameStore.getState().quitToMenu()}
        >
          {t("Return to the main menu")}
        </button>
      </div>
    );
  }

  const waiting = progress.customers.filter((customer) => customer.state === "waiting").length;
  const ready = progress.slots.filter((slot) => slot.phase === "ready").length;
  const activeStation = progress.slots.filter((slot) => slot.visitId !== null).length;

  const badges: Record<MobilePane, number> = {
    dining: waiting,
    kitchen: ready > 0 ? ready : activeStation,
    pantry: 0,
    info: 0,
  };

  const changePane = (next: MobilePane) => {
    setPane(next);
    playSfx("click");
  };

  const renderPane = (id: MobilePane) => {
    switch (id) {
      case "dining":
        return <DiningRoom />;
      case "kitchen":
        return <CookingStation />;
      case "pantry":
        return <Pantry />;
      case "info":
        return <InfoPanel />;
      default:
        return null;
    }
  };

  return (
    <div className="app-bg flex h-[100dvh] min-h-[32rem] w-full flex-col overflow-hidden">
      <TopBar />

      <main className="relative min-h-0 flex-1 p-1.5 sm:p-2 lg:pb-2">
        {isDesktop ? (
          <div className="grid h-full min-h-0 grid-cols-[1.14fr_0.86fr] grid-rows-[1.04fr_0.96fr] gap-2">
            <DiningRoom />
            <CookingStation />
            <Pantry />
            <InfoPanel />
          </div>
        ) : (
          <div className="flex h-full min-h-0 flex-col">{renderPane(pane)}</div>
        )}
      </main>

      <nav
        className="z-30 flex flex-none items-stretch gap-1 border-t-2 border-black/70 bg-[#171020]/98 px-1.5 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur min-[1200px]:hidden"
        aria-label={t("Game panes")}
      >
        {MOBILE_TABS.map((tab) => {
          const active = pane === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => changePane(tab.id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 border px-1 py-1 transition ${
                active
                  ? "border-ember-400/60 bg-ember-400/10 text-ember-300"
                  : "border-transparent text-cream-300/45 hover:bg-white/[0.04] hover:text-cream-200/70"
              }`}
            >
              <span className="relative">
                <PixelIcon name={tab.icon} size={14} />
                {badges[tab.id] > 0 && (
                  <span
                    className={`absolute -right-2 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center border border-black px-0.5 text-[0.44rem] font-bold ${
                      tab.id === "kitchen" ? "bg-sage-500 text-ink-900" : "bg-tomato-500 text-white"
                    }`}
                  >
                    {badges[tab.id]}
                  </span>
                )}
              </span>
              <span className="text-[0.55rem] font-bold leading-none">{t(tab.label)}</span>
              {active && (
                <span className="absolute inset-x-2 -bottom-px h-0.5 bg-ember-400" />
              )}
            </button>
          );
        })}
      </nav>

      <PauseModal />
      <EventIntroModal />
      <DailyReportModal />
      <ServeResultCard />
      {isRun && <RunResultModal />}
      {storyOpen && !eventIntroOpen && !pendingReport && <StoryScene onClose={leaveStory} />}
      <UnsavedGameDialog />

      {activeStation > 0 && !isDesktop && (pane === "pantry" || pane === "info") && (
        <button
          type="button"
          onClick={() => changePane("kitchen")}
          className="pixel-btn pixel-btn-tide pixel-btn-sm fixed bottom-[4.4rem] right-2 z-40 shadow-[0_3px_0_rgba(0,0,0,0.5)]"
        >
          <PixelIcon name="station" size={10} />
          {ready > 0
            ? t("{count} ready to serve", { count: ready })
            : t("{count} pots on the stove", { count: activeStation })}
          <PixelIcon name="right" size={8} />
        </button>
      )}
    </div>
  );
}