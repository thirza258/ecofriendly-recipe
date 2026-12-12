import { useEffect } from "react";
import { useGameStore } from "../stores/gameStore";

/**
 * Drives the real-time simulation while the gameplay screen is mounted.
 * 250ms ticks keep timers readable while CSS transitions smooth the bars.
 */
export function useGameTick() {
  const tick = useGameStore((state) => state.tick);
  useEffect(() => {
    let last = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      if (document.hidden) return;
      tick(delta);
    }, 250);
    const onVisibility = () => {
      last = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tick]);
}