import { useRef, type ReactNode } from "react";
import { readChosenFile } from "../../services/download";
import { t } from "../../i18n";

/** Button that opens a file dialog and hands over the text of the chosen file. */
export function FileButton({
  onText,
  onError,
  children,
  className = "pixel-btn pixel-btn-sm",
  disabled,
}: {
  onText: (text: string) => void;
  onError: (message: string) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void readChosenFile(file).then((text) => {
            if (text === null) onError(t("The file could not be read or is too large."));
            else onText(text);
          });
        }}
      />
    </>
  );
}
