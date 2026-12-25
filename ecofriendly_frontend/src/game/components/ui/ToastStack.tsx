import { useGameStore, type Toast } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";

const TONE_STYLES: Record<
  Toast["tone"],
  { border: string; bg: string; icon: string; label: string }
> = {
  info: {
    border: "#6cc7c3",
    bg: "rgba(20, 48, 49, 0.96)",
    icon: "#a5e6e0",
    label: "Notice",
  },
  success: {
    border: "#8fbf7f",
    bg: "rgba(29, 52, 29, 0.96)",
    icon: "#b7d9a8",
    label: "Good news",
  },
  error: {
    border: "#e4574f",
    bg: "rgba(61, 24, 26, 0.97)",
    icon: "#f07a6e",
    label: "Uh oh",
  },
  reward: {
    border: "#ffc857",
    bg: "rgba(58, 42, 20, 0.97)",
    icon: "#ffd27d",
    label: "Reward",
  },
  achievement: {
    border: "#b07acc",
    bg: "rgba(45, 30, 58, 0.97)",
    icon: "#d5b6e8",
    label: "Achievement",
  },
};

export function ToastStack() {
  const toasts = useGameStore((state) => state.toasts);
  const dismiss = useGameStore((state) => state.dismissToast);
  // The editors keep "Undo" at the top right, so messages appear above their footer.
  const editing = useGameStore((state) => state.screen === "studio" || state.screen === "scenarios");

  if (toasts.length === 0) return null;

  return (
    <div
      className={`pointer-events-none fixed right-2 z-[90] flex w-[min(92vw,22rem)] flex-col gap-2 sm:right-3 ${
        editing ? "bottom-28 sm:bottom-16" : "top-2 sm:top-3"
      }`}
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const tone = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            className="anim-toast pointer-events-auto flex items-start gap-2 border-2 p-2.5 shadow-[0_4px_0_rgba(0,0,0,0.45)]"
            style={{
              borderColor: tone.border,
              background: `linear-gradient(180deg, rgba(255,255,255,0.06), transparent 30%), ${tone.bg}`,
              borderRadius: 3,
            }}
            role="status"
          >
            <div
              className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center border border-black/40"
              style={{ color: tone.icon, background: "rgba(0,0,0,0.22)" }}
            >
              <PixelIcon name={toast.icon ?? "sparkle"} size={13} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-arcade text-[0.47rem] leading-relaxed" style={{ color: tone.icon }}>
                {t(tone.label)}
              </div>
              <div className="mt-1 text-[0.82rem] font-bold leading-tight text-cream-100">
                {toast.title}
              </div>
              {toast.message && (
                <div className="mt-0.5 text-[0.72rem] leading-snug text-cream-200/75">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="flex-none p-0.5 text-cream-300/50 hover:text-cream-100"
              aria-label={t("Dismiss notification")}
            >
              <PixelIcon name="close" size={9} />
            </button>
          </div>
        );
      })}
    </div>
  );
}