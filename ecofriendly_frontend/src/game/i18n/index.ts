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

type TranslatedLanguage = Exclude<Language, "en">;

const LOCALES: Record<TranslatedLanguage, TranslationDict> = {
  es,
  id,
  ja,
  zh,
  hi,
};

/**
 * Texts of the editors, the laboratory, custom games, and star guests, and of
 * newer ingredients and guests. They are larger than the rest of the interface
 * together, so only those of the chosen language are fetched, at the start.
 */
const EXTENDED_LOCALES: Record<TranslatedLanguage, () => Promise<{ texts: TranslationDict }>> = {
  es: () => import("./extended/es"),
  id: () => import("./extended/id"),
  ja: () => import("./extended/ja"),
  zh: () => import("./extended/zh"),
  hi: () => import("./extended/hi"),
};

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.code === value);
}

let currentLanguage: Language = DEFAULT_LANGUAGE;

const extended: Partial<Record<Language, TranslationDict>> = {};
let extendedWanted = false;

let version = 0;
const listeners = new Set<() => void>();

function textsChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

/** Grows whenever t() may answer differently: another language, or more texts. */
export function textVersion(): number {
  return version;
}

export function onTextsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function fetchExtended(language: Language): Promise<void> {
  if (language === "en" || extended[language]) return;
  try {
    extended[language] = (await EXTENDED_LOCALES[language]()).texts;
  } catch {
    // Without a connection these texts stay English and everything still works.
    return;
  }
  if (language === currentLanguage) textsChanged();
}

/** Get the texts beyond the main dictionary, now and after every language change. */
export function loadExtendedTexts(): Promise<void> {
  extendedWanted = true;
  return fetchExtended(currentLanguage);
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(language: Language): void {
  const previous = currentLanguage;
  currentLanguage = isLanguage(language) ? language : DEFAULT_LANGUAGE;
  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = "ltr";
  }
  if (extendedWanted) void fetchExtended(currentLanguage);
  if (previous !== currentLanguage) textsChanged();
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

/** Players name things too, so a text such as "constructor" must not reach the prototype. */
function find(dict: TranslationDict | undefined, text: string): string | undefined {
  return dict && Object.prototype.hasOwnProperty.call(dict, text) ? dict[text] : undefined;
}

/**
 * Translate a source English string.
 *
 * English itself is the key, which keeps every call site readable and lets any
 * missing translation fall back gracefully instead of showing a raw token.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  if (currentLanguage === "en") return interpolate(text, vars);
  const translated = find(LOCALES[currentLanguage], text) ?? find(extended[currentLanguage], text);
  return interpolate(translated ?? text, vars);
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
  translate: (text: string) => string = t,
): T {
  const fieldSet = new Set<string>(fields);
  return new Proxy(record, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof value === "string" && typeof property === "string" && fieldSet.has(property)) {
        return translate(value);
      }
      if (Array.isArray(value) && typeof property === "string" && fieldSet.has(property)) {
        return value.map((item) => (typeof item === "string" ? translate(item) : item));
      }
      return value;
    },
  }) as T;
}

/** Localize a nested reaction pool (`{ perfect: string[], ... }`). */
export function localizeReactionPool<T extends Record<string, string[]>>(
  pool: T,
  translate: (text: string) => string = t,
): T {
  return new Proxy(pool, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (Array.isArray(value)) return value.map((line) => translate(line));
      return value;
    },
  }) as T;
}
