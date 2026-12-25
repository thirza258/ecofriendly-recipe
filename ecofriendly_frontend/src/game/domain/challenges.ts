/** The puzzles of the Challenges screen: a craving and a small pantry to answer it with. */
import { OFFICIAL_RULES } from "./configuration/configResolver";
import { CUSTOMER_BY_ID, CUSTOMERS } from "./customers";
import { FLAVOR_ORDER } from "./flavors";
import { INGREDIENTS } from "./ingredients";
import { generateFlavorTarget, generateRiddle, targetFocusFlavors } from "./orders";
import { hashString, mulberry32, pick, shuffle } from "./rng";
import type { FlavorKey, FlavorRange, FlavorTarget, Riddle } from "./types";
import { t } from "../i18n";

export interface ChallengeDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  archetypeId: string;
  pantryIds: string[];
  target: FlavorTarget;
  riddle: Riddle;
  accent: string;
  isDaily?: boolean;
  dateKey?: string;
}

const BASE_RANGE: FlavorRange = { min: 0, max: 1, weight: 0.1 };

function makeTarget(parts: Partial<Record<FlavorKey, FlavorRange>>): FlavorTarget {
  const target = FLAVOR_ORDER.reduce((result, flavor) => {
    result[flavor] = { ...BASE_RANGE };
    return result;
  }, {} as FlavorTarget);
  for (const [flavor, range] of Object.entries(parts) as Array<[FlavorKey, FlavorRange]>) {
    target[flavor] = range;
  }
  return target;
}

/** Four puzzles that are always there. */
export function curatedChallenges(): ChallengeDef[] {
  const heatTarget = makeTarget({
    spicy: { min: 3, max: 5, weight: 1.65 },
    umami: { min: 3, max: 5, weight: 1.5 },
    sour: { min: 1, max: 2, weight: 0.8 },
    sweet: { min: 0, max: 1, weight: 0.45 },
  });
  const gardenTarget = makeTarget({
    bitter: { min: 3, max: 4, weight: 1.55 },
    umami: { min: 3, max: 4, weight: 1.55 },
    sweet: { min: 1, max: 2, weight: 0.7 },
    sour: { min: 0, max: 2, weight: 0.25 },
    spicy: { min: 0, max: 0, weight: 0.42 },
  });
  const dessertTarget = makeTarget({
    sweet: { min: 3, max: 5, weight: 1.7 },
    sour: { min: 2, max: 3, weight: 1.45 },
    bitter: { min: 0, max: 1, weight: 0.5 },
    umami: { min: 0, max: 2, weight: 0.2 },
    salty: { min: 0, max: 1, weight: 0.18 },
    spicy: { min: 0, max: 0, weight: 0.35 },
  });
  const oceanTarget = makeTarget({
    umami: { min: 3, max: 5, weight: 1.6 },
    salty: { min: 2, max: 3, weight: 1.4 },
    sour: { min: 1, max: 2, weight: 0.9 },
    sweet: { min: 0, max: 1, weight: 0.25 },
    bitter: { min: 0, max: 1, weight: 0.15 },
  });
  const definitions: Array<Omit<ChallengeDef, "riddle">> = [
    {
      id: "heatwave",
      name: "The Heatwave",
      tagline: "Enzo's three-note fire",
      description:
        "A dish with a bold burn, deep savor, and one bright note of acid. Sweets should stay in the background.",
      archetypeId: "spice_enzo",
      pantryIds: ["chili", "garlic", "shrimp", "soy_sauce", "ginger", "coconut_milk", "lime", "honey"],
      target: heatTarget,
      accent: "#ff7a59",
    },
    {
      id: "garden",
      name: "The Garden Table",
      tagline: "Mabel's green craving",
      description:
        "Earthy, green, and gently sweet. Build something that tastes like a warm afternoon in a vegetable garden.",
      archetypeId: "grandma_mabel",
      pantryIds: ["spinach", "mushroom", "garlic", "tomato", "basil", "butter", "salt", "lemon"],
      target: gardenTarget,
      accent: "#8fbf7f",
    },
    {
      id: "midnight",
      name: "Midnight Dessert",
      tagline: "Poppy's bittersweet mood",
      description:
        "Sweetness with a tart edge and only a whisper of bitterness. A dish for the end of the night.",
      archetypeId: "sweet_poppy",
      pantryIds: ["dark_chocolate", "honey", "passionfruit", "mango", "lemon", "coconut_milk", "butter", "sugar"],
      target: dessertTarget,
      accent: "#ffb3cf",
    },
    {
      id: "ocean",
      name: "Ocean's Edge",
      tagline: "Ravi's tide line",
      description:
        "Deep sea savor with a clean salt note and a squeeze of brightness. Keep it focused and elegant.",
      archetypeId: "traveler_ravi",
      pantryIds: ["fish", "salmon", "shrimp", "soy_sauce", "lemon", "lime", "ginger", "scallion"],
      target: oceanTarget,
      accent: "#6cc7c3",
    },
  ];

  return definitions.map((definition, index) => {
    const archetype = CUSTOMER_BY_ID[definition.archetypeId];
    const riddle = generateRiddle(
      definition.target,
      archetype,
      mulberry32(hashString(`${definition.id}-riddle-${index}`)),
      OFFICIAL_RULES,
    );
    return { ...definition, riddle };
  });
}

export function localDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

/** The puzzle of a date: one guest, one craving, and a pantry of eight that can answer it. */
export function makeDailyChallenge(dateKey: string): ChallengeDef {
  const rng = mulberry32(hashString(`dinnerbits-daily-${dateKey}`));
  const archetype = pick(rng, CUSTOMERS);
  const target = generateFlavorTarget(archetype, rng, 5, OFFICIAL_RULES);
  const riddle = generateRiddle(target, archetype, rng, OFFICIAL_RULES);
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = new Set<string>();

  for (const flavor of focus) {
    const candidates = INGREDIENTS.filter(
      (ingredient) => ingredient.flavors[flavor] >= 3,
    );
    if (candidates.length > 0) chosen.add(pick(rng, candidates).id);
  }

  const filler = shuffle(
    rng,
    INGREDIENTS.filter((ingredient) => !chosen.has(ingredient.id)),
  );
  for (const ingredient of filler) {
    if (chosen.size >= 8) break;
    chosen.add(ingredient.id);
  }

  return {
    id: `daily-${dateKey}`,
    name: "Daily Craving",
    tagline: t("{date} · a fresh puzzle", {
      date: new Date().toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
      }),
    }),
    description:
      "One seeded craving, one limited pantry, one plate. The same puzzle for everyone today.",
    archetypeId: archetype.id,
    pantryIds: [...chosen].slice(0, 8),
    target,
    riddle,
    accent: "#ffc857",
    isDaily: true,
    dateKey,
  };
}
