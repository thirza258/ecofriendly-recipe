import { afterEach, describe, expect, it } from "vitest";
import { LANGUAGES, setLanguage, t, type Language } from "../src/game/i18n";

afterEach(() => setLanguage("en"));

describe("interface translation", () => {
  it("falls back to the English source for unknown keys", () => {
    setLanguage("es");
    expect(t("A key that does not exist")).toBe("A key that does not exist");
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
