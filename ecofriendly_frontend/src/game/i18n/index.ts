import { es } from "./locales/es";
import { id } from "./locales/id";
import { ja } from "./locales/ja";
import { zh } from "./locales/zh";
import { hi } from "./locales/hi";

export type Language = "en" | "es" | "id" | "ja" | "zh" | "hi";

export interface LanguageInfo {
  code: Language;
  /** Name in the language itself. */
  native: string;
  english: string;
  flag: string;
  dir: "ltr";
}

export const LANGUAGES: LanguageInfo[] = [
  { code: "en", native: "English", english: "English", flag: "EN", dir: "ltr" },
  { code: "es", native: "Español", english: "Spanish", flag: "ES", dir: "ltr" },
  { code: "id", native: "Bahasa Indonesia", english: "Indonesian", flag: "ID", dir: "ltr" },
  { code: "ja", native: "日本語", english: "Japanese", flag: "JA", dir: "ltr" },
  { code: "zh", native: "简体中文", english: "Simplified Chinese", flag: "ZH", dir: "ltr" },
  { code: "hi", native: "हिन्दी", english: "Hindi", flag: "HI", dir: "ltr" },
];

export const DEFAULT_LANGUAGE: Language = "en";

export type TranslationDict = Record<string, string>;

const LOCALES: Record<Exclude<Language, "en">, TranslationDict> = {
  es,
  id,
  ja,
  zh,
  hi,
};

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.code === value);
}

let currentLanguage: Language = DEFAULT_LANGUAGE;

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(language: Language): void {
  currentLanguage = isLanguage(language) ? language : DEFAULT_LANGUAGE;
  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = "ltr";
  }
}

export function languageInfo(language: Language): LanguageInfo {
  return LANGUAGES.find((entry) => entry.code === language) ?? LANGUAGES[0];
}

function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

/**
 * Translate a source English string.
 *
 * English itself is the key, which keeps every call site readable and lets any
 * missing translation fall back gracefully instead of showing a raw token.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  if (currentLanguage === "en") return interpolate(text, vars);
  const dict = LOCALES[currentLanguage];
  return interpolate(dict[text] ?? text, vars);
}

/** Translate and join a list of display strings. */
export function tAll(values: readonly string[]): string[] {
  return values.map((value) => t(value));
}

type TextField = string;

/**
 * Wrap a data record so its display fields read through the dictionary while
 * IDs, numbers, and engine fields stay untouched. This lets all existing UI
 * code keep using `ingredient.name` and friends while still switching language.
 */
export function localizeRecord<T extends object>(
  record: T,
  fields: readonly TextField[],
): T {
  const fieldSet = new Set<string>(fields);
  return new Proxy(record, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof value === "string" && typeof property === "string" && fieldSet.has(property)) {
        return t(value);
      }
      if (Array.isArray(value) && typeof property === "string" && fieldSet.has(property)) {
        return value.map((item) => (typeof item === "string" ? t(item) : item));
      }
      return value;
    },
  }) as T;
}

/** Localize a nested reaction pool (`{ perfect: string[], ... }`). */
export function localizeReactionPool<T extends Record<string, string[]>>(pool: T): T {
  return new Proxy(pool, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (Array.isArray(value)) return value.map((line) => t(line));
      return value;
    },
  }) as T;
}
