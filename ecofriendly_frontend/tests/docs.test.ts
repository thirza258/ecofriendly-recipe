/** Keeps the guides in ../docs in step with the game. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import "./support/browserEnv";
import { contentReference } from "./support/contentReference";
import { OFFICIAL_SNAPSHOT } from "../src/game/domain/configuration/configDefaults";
import { readSprite } from "../src/game/domain/configuration/configReader";
import { compileRuleset } from "../src/game/domain/configuration/configResolver";
import { computeDish } from "../src/game/domain/flavorEngine";
import { PACKAGE_FILES, applyPackages, checkPackage, parsePackageFolder } from "../src/game/domain/packages";
import { setLanguage } from "../src/game/i18n";

const guide = (name: string) => readFileSync(new URL(`../../docs/${name}`, import.meta.url), "utf8");

beforeEach(() => setLanguage("en"));

describe("guides", () => {
  it("list every field, rule, and setting (npm run docs:reference updates the file)", async () => {
    await expect(contentReference()).toMatchFileSnapshot("../../docs/CONTENT_REFERENCE.md");
  });

  it("show a content package that installs and works", () => {
    const text = guide("CONTENT_PACKAGES.md");
    const files = [...text.matchAll(/^`([^`\n]+\.json)`\n+```json\n([\s\S]*?)```/gm)].map(([, path, json]) => ({
      path: `tropical-harmony/${path}`,
      text: json,
    }));
    expect(files.length).toBeGreaterThan(5);
    for (const { path } of files) expect(text).toContain(path.split("/").pop());

    const result = parsePackageFolder(files);
    if (!result.ok) throw new Error(result.error);
    expect(result.issues).toEqual([]);
    expect(result.ignored).toEqual([]);
    expect(checkPackage(result.pack, [])).toEqual([]);
    expect(Object.keys(result.pack.sprites)).toEqual(["tropical-harmony.papaya"]);

    const rules = compileRuleset(applyPackages(OFFICIAL_SNAPSHOT, [result.pack]).snapshot);
    const recipe = [
      { ingredientId: "tropical-harmony.papaya", quantity: 3 },
      { ingredientId: "coconut_milk", quantity: 1 },
    ];
    const dish = computeDish(recipe, rules);
    expect(dish.synergies.map((hit) => hit.id)).toContain("tropical-harmony.papaya_coconut");
    expect(rules.params.progression.startingLevel).toBe(2);
  });

  it("name every package file", () => {
    const text = guide("CONTENT_PACKAGES.md");
    for (const path of Object.keys(PACKAGE_FILES)) expect(text).toContain(`\`${path}\``);
  });

  it("show a valid drawing of an ingredient and of a person", () => {
    const examples = [...guide("SPRITE_SPECIFICATION.md").matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) => JSON.parse(json));
    expect(examples).toHaveLength(2);
    expect(readSprite(examples[0], "icon")?.rows).toHaveLength(16);
    expect(readSprite(examples[1], "person")?.rows).toHaveLength(20);
  });
});
