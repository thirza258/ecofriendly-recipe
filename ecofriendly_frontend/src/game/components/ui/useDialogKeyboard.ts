import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = "a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex]:not([tabindex='-1'])";

/** Tab goes around inside the dialog instead of reaching the page behind it. */
function keepFocusInside(event: KeyboardEvent, panel: HTMLElement) {
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0);
  const edge = event.shiftKey ? items[0] : items[items.length - 1];
  const active = document.activeElement;
  if (items.length > 0 && active !== edge && active !== panel && panel.contains(active)) return;
  event.preventDefault();
  (event.shiftKey ? items[items.length - 1] : items[0])?.focus();
}

/**
 * Keyboard behavior of an open dialog: Escape closes it, Tab stays inside, and
 * the focus returns to where it was. It starts at the field marked with
 * `data-autofocus`, if there is one. (React's `autoFocus` would move it before
 * the old place is known.) With several dialogs open, only the one on top
 * reacts. They share one layer, so that is the last one in the document.
 */
export function useDialogKeyboard(panel: RefObject<HTMLDivElement | null>, open: boolean, onEscape?: () => void) {
  const escape = useRef(onEscape);
  const before = useRef<Element | null>(null);
  useEffect(() => {
    escape.current = onEscape;
  });

  useEffect(() => {
    if (!open) return;
    const openedAt = performance.now();
    if (!panel.current?.contains(document.activeElement)) {
      before.current = document.activeElement;
      const start = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
      start?.focus({ preventScroll: true });
    }
    const onKey = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      const onTop = panel.current !== null && dialogs[dialogs.length - 1] === panel.current;
      // The key press that opened this dialog may still be on its way here.
      if (!onTop || event.timeStamp < openedAt || event.isComposing) return;
      if (event.key === "Escape" && !event.repeat) escape.current?.();
      else if (event.key === "Tab") keepFocusInside(event, panel.current as HTMLDivElement);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // Focus is on the body once the dialog is gone, unless something else has claimed it.
      const { activeElement } = document;
      if (activeElement && activeElement !== document.body) return;
      if (before.current instanceof HTMLElement) before.current.focus({ preventScroll: true });
    };
  }, [open, panel]);
}
