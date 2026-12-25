import { useMemo, useSyncExternalStore } from "react";
import { onTextsChanged, textVersion } from "../i18n";

/** Renders again when the language changes or more translations arrive. */
export function useTextVersion(): number {
  return useSyncExternalStore(onTextsChanged, textVersion);
}

/** useMemo for values that contain translated text. */
export function useTextMemo<T>(build: () => T, deps: readonly unknown[]): T {
  const version = useTextVersion();
  return useMemo(build, [version, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}
