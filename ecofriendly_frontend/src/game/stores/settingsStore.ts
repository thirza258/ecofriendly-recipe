import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GameDifficulty, GameSpeed, SettingsState } from "../domain/types";
import { DEFAULT_LANGUAGE, setLanguage, type Language } from "../i18n";

interface SettingsStore extends SettingsState {
  setMasterVolume: (value: number) => void;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  setGameSpeed: (value: GameSpeed) => void;
  toggleReducedMotion: () => void;
  toggleColorBlindLabels: () => void;
  setUiScale: (value: number) => void;
  setFullscreen: (value: boolean) => void;
  setAutoSave: (value: boolean) => void;
  toggleCloudSync: () => void;
  setGameplayDifficulty: (value: GameDifficulty) => void;
  toggleShowFlavorNumbers: () => void;
  toggleStoryScenes: () => void;
  setLanguage: (value: Language) => void;
  resetSettings: () => void;
}

export const DEFAULT_SETTINGS: SettingsState = {
  masterVolume: 0.6,
  musicVolume: 0.5,
  sfxVolume: 0.75,
  gameSpeed: 1,
  reducedMotion: false,
  colorBlindLabels: true,
  uiScale: 1,
  fullscreen: false,
  autoSave: true,
  cloudSync: true,
  gameplayDifficulty: "classic",
  showFlavorNumbers: true,
  storyScenes: true,
  language: DEFAULT_LANGUAGE,
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setMasterVolume: (value) =>
        set({ masterVolume: Math.max(0, Math.min(1, value)) }),
      setMusicVolume: (value) =>
        set({ musicVolume: Math.max(0, Math.min(1, value)) }),
      setSfxVolume: (value) =>
        set({ sfxVolume: Math.max(0, Math.min(1, value)) }),
      setGameSpeed: (value) => set({ gameSpeed: value }),
      toggleReducedMotion: () => set((state) => ({ reducedMotion: !state.reducedMotion })),
      toggleColorBlindLabels: () =>
        set((state) => ({ colorBlindLabels: !state.colorBlindLabels })),
      setUiScale: (value) =>
        set({ uiScale: Math.max(0.9, Math.min(1.2, Math.round(value * 10) / 10)) }),
      setFullscreen: (value) => set({ fullscreen: value }),
      setAutoSave: (value) => set({ autoSave: value }),
      toggleCloudSync: () => set((state) => ({ cloudSync: !state.cloudSync })),
      setGameplayDifficulty: (value) => set({ gameplayDifficulty: value }),
      toggleShowFlavorNumbers: () =>
        set((state) => ({ showFlavorNumbers: !state.showFlavorNumbers })),
      toggleStoryScenes: () => set((state) => ({ storyScenes: !state.storyScenes })),
      setLanguage: (value) => {
        setLanguage(value);
        set({ language: value });
      },
      resetSettings: () => {
        setLanguage(DEFAULT_SETTINGS.language);
        set({ ...DEFAULT_SETTINGS });
      },
    }),
    {
      name: "dinnerbits.settings.v1",
      version: 1,
      partialize: (state) => ({
        masterVolume: state.masterVolume,
        musicVolume: state.musicVolume,
        sfxVolume: state.sfxVolume,
        gameSpeed: state.gameSpeed,
        reducedMotion: state.reducedMotion,
        colorBlindLabels: state.colorBlindLabels,
        uiScale: state.uiScale,
        autoSave: state.autoSave,
        cloudSync: state.cloudSync,
        gameplayDifficulty: state.gameplayDifficulty,
        showFlavorNumbers: state.showFlavorNumbers,
        storyScenes: state.storyScenes,
        language: state.language,
      }),
      onRehydrateStorage: () => (state) => {
        // Keep the translation helper in sync with the persisted preference,
        // even when React has not mounted yet (and in offline restores).
        setLanguage(state?.language ?? DEFAULT_LANGUAGE);
      },
    },
  ),
);