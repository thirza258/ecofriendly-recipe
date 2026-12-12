import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { useGameStore } from "./game/stores/gameStore";
import { useSettingsStore } from "./game/stores/settingsStore";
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
import { ToastStack } from "./game/components/ui/ToastStack";
import { PixelIcon } from "./game/sprites/icons";
import { isLanguage, setLanguage } from "./game/i18n";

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
  useEffect(() => {
    setLanguage(language);
    useGameStore.getState().refreshGeneratedText();
  }, [language]);
  useAudioUnlock();
  useSettingsEffects();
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
    };
    window.addEventListener("beforeunload", saveOnExit);
    window.addEventListener("pagehide", saveOnExit);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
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

      <SettingsModal />
      <HelpModal />
      <CreditsModal />
      <LoadGameModal />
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