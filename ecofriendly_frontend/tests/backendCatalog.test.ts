import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_DATA } from "../src/game/domain/content/achievementData";
import { CUSTOMER_DATA } from "../src/game/domain/content/customerData";
import { INGREDIENT_DATA } from "../src/game/domain/content/ingredientData";
import { STAR_GUESTS } from "../src/game/domain/content/storyData";
import { SYNERGY_DATA } from "../src/game/domain/content/synergyData";
import { EMPLOYEE_DATA, UPGRADE_DATA } from "../src/game/domain/content/upgradeData";

/** What the server knows of each kind of content. Other fields only matter to the game. */
const FIELDS = {
  ingredients: ["id", "name", "category", "shape", "colors", "flavors", "cost", "rarity", "unlockLevel", "description", "note", "sustainable"],
  customers: ["id", "name", "title", "description", "sprite", "patience", "difficulty", "favorites", "disliked", "tolerance", "tipMultiplier", "unlockLevel", "special", "accent", "quote", "reactions"],
  upgrades: ["id", "name", "description", "effectText", "baseCost", "costGrowth", "maxLevel", "prerequisiteLevel", "icon"],
  employees: ["id", "name", "role", "description", "ability", "hireCost", "baseSalary", "maxLevel", "prerequisiteLevel", "accent"],
  achievements: ["id", "name", "description", "icon"],
  synergies: ["id", "ingredients", "bonus", "label"],
} as const;

function entries(list: keyof typeof FIELDS, data: readonly object[]) {
  return data.map((entry) =>
    Object.fromEntries(FIELDS[list].map((field) => [field, (entry as Record<string, unknown>)[field]])),
  );
}

describe("the server's catalog", () => {
  it("matches the game (npm run catalog:backend updates the file)", async () => {
    const catalog = {
      ingredients: entries("ingredients", INGREDIENT_DATA),
      // Star guests order dishes too, which the server scores like all others.
      customers: entries("customers", [...CUSTOMER_DATA, ...STAR_GUESTS]),
      upgrades: entries("upgrades", UPGRADE_DATA),
      employees: entries("employees", EMPLOYEE_DATA),
      achievements: entries("achievements", ACHIEVEMENT_DATA),
      synergies: entries("synergies", SYNERGY_DATA),
    };
    await expect(`${JSON.stringify(catalog)}\n`).toMatchFileSnapshot("../../ecofriendly-backend/game/data/catalogs.json");
  });
});
