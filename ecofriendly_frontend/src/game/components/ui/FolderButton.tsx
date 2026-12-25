import { useRef, type ReactNode } from "react";

/** Phones have no folder dialog; the button is left out there. */
const SUPPORTED = typeof document !== "undefined" && "webkitdirectory" in document.createElement("input");
// React passes this attribute on, but its types do not know it.
const FOLDER_PROPS: Record<string, string> = { webkitdirectory: "" };

/** Button that opens a folder dialog and hands over every file in the folder. */
export function FolderButton({ onFiles, children, className = "pixel-btn pixel-btn-sm" }: { onFiles: (files: File[]) => void; children: ReactNode; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  if (!SUPPORTED) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        {...FOLDER_PROPS}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}
