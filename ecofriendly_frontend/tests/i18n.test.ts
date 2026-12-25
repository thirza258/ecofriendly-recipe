import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import "./support/browserEnv";
import {
  LANGUAGES,
  loadExtendedTexts,
  onTextsChanged,
  setLanguage,
  t,
  textVersion,
  type Language,
  type TranslationDict,
} from "../src/game/i18n";
import { sourceTexts, tableTexts } from "./support/interfaceTexts";

afterEach(() => setLanguage("en"));

const TRANSLATED = LANGUAGES.map((entry) => entry.code).filter((code) => code !== "en");

describe("interface translation", () => {
  it("falls back to the English source for unknown keys", () => {
    setLanguage("es");
    expect(t("A key that does not exist")).toBe("A key that does not exist");
  });

  it("is not confused by names that every object knows", () => {
    setLanguage("es");
    expect(t("constructor")).toBe("constructor");
    expect(t("toString", { count: 1 })).toBe("toString");
  });

  it("preserves interpolated values in every supported language", () => {
    for (const language of LANGUAGES) {
      setLanguage(language.code as Language);
      const result = t("Continue Day {day}", { day: 7 });
      expect(result).toContain("7");
      expect(result).not.toContain("{day}");
    }
  });

  it("ships a non-English Settings label for every added language", () => {
    for (const language of LANGUAGES.filter((entry) => entry.code !== "en")) {
      setLanguage(language.code as Language);
      expect(t("Settings"), language.code).not.toBe("Settings");
    }
  });

  it("keeps the brand and technical tokens intact", () => {
    setLanguage("zh");
    expect(t("Cozy Ember")).toBe("Cozy Ember");
    setLanguage("hi");
    expect(t("DinnerBits")).toBe("DinnerBits");
  });
});

describe("dictionaries", () => {
  /** What every screen can show, and what needs the larger dictionary. */
  const main: Record<string, TranslationDict> = {};
  const extended: Record<string, TranslationDict> = {};
  let source: ReturnType<typeof sourceTexts>;

  beforeAll(async () => {
    for (const code of TRANSLATED) {
      main[code] = (await import(`../src/game/i18n/locales/${code}.ts`))[code];
      extended[code] = (await import(`../src/game/i18n/extended/${code}.ts`)).texts;
    }
    source = sourceTexts();
  });

  /** Names stay as they are in every language. */
  const NAMES = new Set(["DinnerBits"]);

  it("translate everything the interface asks for", () => {
    const wanted = [...new Set([...source.translated.keys(), ...tableTexts()])].filter((text) => !NAMES.has(text));
    for (const code of TRANSLATED) {
      const missing = wanted.filter((text) => !(text in main[code]) && !(text in extended[code]));
      expect(missing, code).toEqual([]);
    }
  });

  it("keep the placeholders of every text", () => {
    const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
    for (const code of TRANSLATED) {
      for (const [text, translation] of Object.entries({ ...main[code], ...extended[code] })) {
        expect(placeholders(translation), `${code}: ${text}`).toEqual(placeholders(text));
        expect(translation.trim(), `${code}: ${text}`).not.toBe("");
      }
    }
  });

  it("hold the same texts in every language, none of them twice", () => {
    const keys = Object.keys(extended.es).sort();
    for (const code of TRANSLATED) {
      expect(Object.keys(extended[code]).sort(), code).toEqual(keys);
      expect(keys.filter((text) => text in main[code]), code).toEqual([]);
    }
  });

  it("hold no texts that the game no longer uses", () => {
    const known = new Set([...source.all, ...tableTexts()]);
    expect(Object.keys(extended.es).filter((text) => !known.has(text))).toEqual([]);
  });

  it("cover the first screens without the larger dictionary", () => {
    const screens = /^(App|game\/(screens\/(MainMenu|NewGameScreen|CreativeKitchen|ChallengeKitchen)|components\/modals\/(LoadGame|Credits)Modal|services\/saveService))\.tsx?$/;
    const shown = [...source.translated].filter(([, files]) => files.some((file) => screens.test(file))).map(([text]) => text);
    const menu = ["Custom Games", "Play with your own rules.", "Scenarios", "Play goals or build your own.", "Configuration Studio", "Change almost everything."];
    expect(shown.length).toBeGreaterThan(100);
    for (const code of TRANSLATED) {
      expect([...shown, ...menu].filter((text) => !NAMES.has(text) && !(text in main[code])), code).toEqual([]);
    }
  });
});

describe("the larger dictionary", () => {
  it("arrives on request, follows the language, and reports when it is there", async () => {
    vi.resetModules();
    const fresh = await import("../src/game/i18n");
    let changes = 0;
    const stop = fresh.onTextsChanged(() => (changes += 1));
    fresh.setLanguage("es");
    expect(changes).toBe(1);
    expect(fresh.t("Undo")).toBe("Undo");

    await fresh.loadExtendedTexts();
    expect(changes).toBe(2);
    expect(fresh.t("Undo")).not.toBe("Undo");

    // From now on it is fetched with every new language.
    const spanish = fresh.t("Undo");
    fresh.setLanguage("ja");
    await vi.waitFor(() => expect(fresh.t("Undo")).not.toBe("Undo"));
    expect(fresh.t("Undo")).not.toBe(spanish);
    expect(changes).toBe(4);

    // Both languages are here already.
    fresh.setLanguage("es");
    expect(fresh.t("Undo")).toBe(spanish);
    expect(changes).toBe(5);
    fresh.setLanguage("es");
    expect(changes).toBe(5);
    stop();
  });

  it("leaves the interface in English when it cannot be loaded", async () => {
    vi.resetModules();
    vi.doMock("../src/game/i18n/extended/hi", () => {
      throw new Error("offline");
    });
    const fresh = await import("../src/game/i18n");
    fresh.setLanguage("hi");
    await expect(fresh.loadExtendedTexts()).resolves.toBeUndefined();
    expect(fresh.t("Undo")).toBe("Undo");
    expect(fresh.t("Settings")).not.toBe("Settings");
    vi.doUnmock("../src/game/i18n/extended/hi");
  });

  it("is not needed in English", async () => {
    const before = textVersion();
    const stop = onTextsChanged(() => {
      throw new Error("nothing changed");
    });
    await loadExtendedTexts();
    stop();
    expect(textVersion()).toBe(before);
  });
});
