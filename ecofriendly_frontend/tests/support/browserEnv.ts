/**
 * Minimal browser stand-ins so the Zustand stores can run inside Vitest's Node
 * environment. Import this module before importing any store.
 *
 * localStorage is replaced on purpose: recent Node versions ship their own
 * implementation, which would persist between test files.
 */
import { vi } from "vitest";

export class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  /** When set, writes that would push the total past this size are rejected. */
  quota: number | null = null;

  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    const text = String(value);
    if (this.quota !== null) {
      let size = key.length + text.length;
      for (const [entryKey, entryValue] of this.map) {
        if (entryKey !== key) size += entryKey.length + entryValue.length;
      }
      if (size > this.quota) {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      }
    }
    this.map.set(key, text);
  }
  /** Plain copy of every stored entry, for before/after comparisons. */
  dump(): Record<string, string> {
    return Object.fromEntries(this.map);
  }
}

export const storage = new MemoryStorage();
export const fetchCalls: Array<{ url: string; method: string; body: string }> = [];

const globals = globalThis as unknown as Record<string, unknown>;
Object.defineProperty(globals, "localStorage", {
  value: storage,
  configurable: true,
  writable: true,
});
// The stores only touch window for timers. Toast timers must never keep a test alive.
globals.window = {
  setTimeout: () => 0,
  clearTimeout: () => undefined,
  setInterval: () => 0,
  clearInterval: () => undefined,
  localStorage: storage,
};
globals.fetch = vi.fn(async (url: string, init?: RequestInit) => {
  fetchCalls.push({
    url: String(url),
    method: init?.method ?? "GET",
    body: typeof init?.body === "string" ? init.body : "",
  });
  return { ok: true, status: 200, json: async () => ({}) };
});

export function resetBrowserEnv() {
  storage.quota = null;
  storage.clear();
  fetchCalls.length = 0;
}
