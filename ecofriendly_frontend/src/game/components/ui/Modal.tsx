import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { useGameStore } from "../../stores/gameStore";
import { t } from "../../i18n";

export type ModalSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

export function Modal({
  open,
  title,
  subtitle,
  icon,
  onClose,
  dismissible = true,
  size = "md",
  children,
  footer,
  accent = "#ffc857",
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  icon?: IconName;
  onClose?: () => void;
  dismissible?: boolean;
  size?: ModalSize;
  children: ReactNode;
  footer?: ReactNode;
  accent?: string;
}) {
  const pushModal = useGameStore((state) => state.pushModal);
  const popModal = useGameStore((state) => state.popModal);

  useEffect(() => {
    if (!open) return;
    pushModal();
    return () => popModal();
  }, [open, pushModal, popModal]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissible) onClose?.();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, dismissible, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
      role="presentation"
    >
      <div
        className="absolute inset-0 bg-[#08050d]/80 backdrop-blur-[3px]"
        onClick={() => {
          if (dismissible) onClose?.();
        }}
      />
      <div
        className={`pixel-panel anim-bounce-in relative flex max-h-[90vh] w-full ${SIZE_CLASS[size]} flex-col overflow-hidden`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 6px 0 rgba(0,0,0,0.5), 0 0 0 1px ${accent}22, 0 0 60px ${accent}12`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1"
          style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
        />
        {(title || icon) && (
          <div className="flex flex-none items-start gap-3 border-b-2 border-black/50 bg-black/20 px-4 py-3 sm:px-5">
            {icon && (
              <div
                className="mt-0.5 flex h-9 w-9 flex-none items-center justify-center border-2 border-black/50"
                style={{ background: `${accent}1f`, color: accent }}
              >
                <PixelIcon name={icon} size={17} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {title && (
                <h2 className="font-arcade text-[0.64rem] leading-relaxed text-cream-100 text-shadow-pixel sm:text-[0.7rem]">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-1 text-[0.78rem] leading-snug text-cream-300/75">
                  {subtitle}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                className="pixel-btn pixel-btn-ghost pixel-btn-sm"
                aria-label={t("Close dialog")}
              >
                <PixelIcon name="close" size={11} />
              </button>
            )}
          </div>
        )}
        <div className="custom-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {children}
        </div>
        {footer && (
          <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-t-2 border-black/40 bg-black/15 px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = t("Confirm"),
  cancelLabel = t("Cancel"),
  tone = "primary",
  onConfirm,
  onCancel,
  icon = "help",
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger" | "success";
  onConfirm: () => void;
  onCancel: () => void;
  icon?: IconName;
}) {
  return (
    <Modal
      open={open}
      title={title}
      icon={icon}
      onClose={onCancel}
      size="sm"
      accent={tone === "danger" ? "#e4574f" : "#ffc857"}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`pixel-btn ${
              tone === "danger"
                ? "pixel-btn-danger"
                : tone === "success"
                  ? "pixel-btn-success"
                  : "pixel-btn-primary"
            }`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-cream-200/90">{message}</p>
    </Modal>
  );
}