import { useEffect, useMemo, useState } from "react";
import { getLanguage } from "../../i18n";

const TICK_MS = 28;

/** Letter by letter. Hindi goes word by word, because its letters change shape while a word grows. */
function pieces(text: string): string[] {
  return getLanguage() === "hi" ? (text.match(/\S+\s*/g) ?? []) : Array.from(text);
}

/** Reveal a text bit by bit. `instant` shows all of it at once. */
export function useTypewriter(text: string, instant: boolean) {
  const parts = useMemo(() => pieces(text), [text]);
  const [progress, setProgress] = useState({ text, count: 0 });
  const count = instant ? parts.length : progress.text === text ? progress.count : 0;
  const finished = count >= parts.length;

  useEffect(() => {
    if (finished) return;
    const slow = parts.length < text.length / 3;
    const timer = window.setTimeout(
      () => setProgress({ text, count: count + 1 }),
      // Words take longer than letters, and a comma or a full stop is a breath.
      slow ? TICK_MS * 5 : /[.,!?…。、！？，]/.test(parts[count - 1] ?? "") ? TICK_MS * 6 : TICK_MS,
    );
    return () => window.clearTimeout(timer);
  }, [count, finished, parts, text]);

  return {
    shown: parts.slice(0, count).join(""),
    rest: parts.slice(count).join(""),
    count,
    finished,
    showAll: () => setProgress({ text, count: parts.length }),
  };
}
