import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { useGameStore } from "./game/stores/gameStore";
import { useSettingsStore } from "./game/stores/settingsStore";
import { useAccountStore } from "./game/stores/accountStore";
import { ACCOUNT_KEY } from "./game/services/identity";
import { SAVE_KEYS } from "./game/services/saveService";
import { useAudioUnlock, useSettingsEffects } from "./game/hooks/useEnvironment";
import { MainMenu } from "./game/screens/MainMenu";
import { NewGameScreen } from "./game/screens/NewGameScreen";
import { Gameplay } from "./game/screens/Gameplay";
import { CreativeKitchen } from "./game/screens/CreativeKitchen";
import { ChallengeKitchen } from "./game/screens/ChallengeKitchen";
import { SettingsModal } from "./game/components/modals/SettingsModal";
import { HelpModal } from "./game/components/modals/HelpModal";
import { CreditsModal } from "./game/components/modals/CreditsModal";
import { LoadGameModal } from "./game/components/modals/LoadGameModal";
import { SaveChoiceModal } from "./game/components/modals/SaveChoiceModal";
import { ToastStack } from "./game/components/ui/ToastStack";
import { fetchRemainingParts, onDemand } from "./game/components/ui/onDemand";
import { PixelIcon } from "./game/sprites/icons";
import { useTextVersion } from "./game/hooks/useTexts";
import { isLanguage, loadExtendedTexts, setLanguage } from "./game/i18n";

// The editors are large and many players never open them, so the game starts without them.
const ConfigurationStudio = onDemand("screen", () => import("./game/screens/ConfigurationStudio").then((module) => module.ConfigurationStudio));
const CustomGames = onDemand("screen", () => import("./game/screens/CustomGames").then((module) => module.CustomGames));
const ScenarioCreator = onDemand("screen", () => import("./game/screens/ScenarioCreator").then((module) => module.ScenarioCreator));

/** Time the menu gets for itself before the rest of the game is fetched in the background. */
const BACKGROUND_FETCH_DELAY = 2500;

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("DinnerBits crashed", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app-bg flex min-h-screen items-center justify-center p-4">
          <div className="pixel-panel max-w-md p-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center border-2 border-black/50 bg-tomato-500/10 text-tomato-400">
              <PixelIcon name="flame" size={28} />
            </div>
            <h1 className="mt-3 font-arcade text-[0.7rem] text-cream-100">
              The kitchen caught fire
            </h1>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-cream-300/55">
              Something unexpected happened. Your autosave is kept in local storage and should
              still be available when you reload.
            </p>
            <pre className="mt-2 max-h-24 overflow-auto border border-white/10 bg-black/25 p-2 text-left text-[0.55rem] text-tomato-400/80">
              {this.state.error.message}
            </pre>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload DinnerBits
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  try {
                    localStorage.removeItem("dinnerbits.settings.v1");
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
              >
                Reset settings
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function DinnerBitsApp() {
  const screen = useGameStore((state) => state.screen);
  const language = useSettingsStore((state) => state.language);
  const texts = useTextVersion();
  useEffect(() => setLanguage(language), [language]);
  useEffect(() => void loadExtendedTexts(), []);
  useEffect(() => useGameStore.getState().refreshGeneratedText(), [texts]);
  useAudioUnlock();
  useSettingsEffects();
  useEffect(() => {
    const timer = window.setTimeout(() => void fetchRemainingParts(), BACKGROUND_FETCH_DELAY);
    return () => window.clearTimeout(timer);
  }, []);
  const setFullscreen = useSettingsStore((state) => state.setFullscreen);
  const setLanguagePreference = useSettingsStore((state) => state.setLanguage);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("lang");
    if (requested && isLanguage(requested)) {
      setLanguagePreference(requested);
    }
  }, [setLanguagePreference]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [setFullscreen]);

  useEffect(() => {
    const saveOnExit = () => {
      const { progress, saveNow } = useGameStore.getState();
      if (progress) saveNow(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") saveOnExit();
      // The player may come back from another device.
      else void useAccountStore.getState().check();
    };
    // Other tabs share the storage. `clear()` has no key.
    const onStorage = ({ key }: StorageEvent) => {
      if (key === null || key === ACCOUNT_KEY || key === SAVE_KEYS.AUTO_KEY) useAccountStore.getState().refresh();
    };
    window.addEventListener("beforeunload", saveOnExit);
    window.addEventListener("pagehide", saveOnExit);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("beforeunload", saveOnExit);
      window.removeEventListener("pagehide", saveOnExit);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="app-bg min-h-[100dvh]">
      {screen === "menu" && <MainMenu />}
      {screen === "newgame" && <NewGameScreen />}
      {screen === "gameplay" && <Gameplay />}
      {screen === "creative" && <CreativeKitchen />}
      {screen === "challenge" && <ChallengeKitchen />}
      {screen === "studio" && <ConfigurationStudio />}
      {screen === "custom" && <CustomGames />}
      {screen === "scenarios" && <ScenarioCreator />}

      <SettingsModal />
      <HelpModal />
      <CreditsModal />
      <LoadGameModal />
      <SaveChoiceModal />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DinnerBitsApp />
    </ErrorBoundary>
  );
}