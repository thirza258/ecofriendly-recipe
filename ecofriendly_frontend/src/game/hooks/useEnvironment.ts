import { useEffect } from "react";
import { useSettingsStore } from "../stores/settingsStore";
import { refreshAudioVolumes, unlockAudio } from "../services/audio";

export function useSettingsEffects() {
  const uiScale = useSettingsStore((state) => state.uiScale);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);
  const masterVolume = useSettingsStore((state) => state.masterVolume);
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const sfxVolume = useSettingsStore((state) => state.sfxVolume);

  useEffect(() => {
    document.documentElement.style.setProperty("--ui-scale", String(uiScale));
    return () => {
      document.documentElement.style.removeProperty("--ui-scale");
    };
  }, [uiScale]);

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reducedMotion);
    return () => document.documentElement.classList.remove("reduce-motion");
  }, [reducedMotion]);

  useEffect(() => {
    refreshAudioVolumes();
  }, [masterVolume, musicVolume, sfxVolume]);
}

export function useAudioUnlock() {
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true, capture: true });
    window.addEventListener("keydown", unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, []);
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = "DinnerBits — A Cozy Flavor-Deduction Restaurant Game";
    };
  }, [title]);
}