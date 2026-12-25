import { IMPORT_LIMITS } from "../domain/configuration/safeData";

/** Save text as a file. The name is reduced to characters every system accepts. */
export function downloadText(name: string, text: string): void {
  const safe = name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safe || "dinnerbits"}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Larger files are refused before they are read into memory. */
export async function readChosenFile(file: File): Promise<string | null> {
  if (file.size > IMPORT_LIMITS.bytes) return null;
  try {
    return await file.text();
  } catch {
    return null;
  }
}
