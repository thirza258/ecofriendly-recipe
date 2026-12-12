import type { FlavorDimension, FlavorKey, FlavorVector } from "./types";
import { localizeRecord } from "../i18n";

export const FLAVOR_ORDER: FlavorKey[] = [
  "salty",
  "sweet",
  "sour",
  "spicy",
  "bitter",
  "umami",
];

const FLAVOR_DATA: Record<FlavorKey, FlavorDimension> = {
  salty: {
    key: "salty",
    label: "Salty",
    short: "SAL",
    color: "#a5d8ef",
    dark: "#4f839d",
    adjectives: ["salty", "briny", "seasoned"],
    strongAdjectives: ["deeply salty", "ocean-brined", "boldly seasoned"],
    lightAdjectives: ["a little salty", "a light briny note", "a whisper of salt"],
    noun: "saltiness",
    description:
      "The clean, mouth-watering pull of salt. Anchors a dish and makes other flavors sing.",
    tip: "Salt is a spotlight, not a blanket. A little makes sweetness brighter and savoriness deeper.",
  },
  sweet: {
    key: "sweet",
    label: "Sweet",
    short: "SWE",
    color: "#ffb3cf",
    dark: "#a25c78",
    adjectives: ["sweet", "honeyed", "sugary"],
    strongAdjectives: ["lusciously sweet", "deeply honeyed", "unmistakably sugary"],
    lightAdjectives: ["a touch of sweetness", "a faint honeyed note", "a light sugary edge"],
    noun: "sweetness",
    description:
      "The round, comforting warmth of sugar and fruit. It softens heat and lifts sour notes.",
    tip: "Sweetness loves a tart counterpoint. Pair honey with lemon or fruit to keep it lively.",
  },
  sour: {
    key: "sour",
    label: "Sour",
    short: "SOU",
    color: "#ffe36e",
    dark: "#9a8628",
    adjectives: ["sour", "tangy", "citrusy"],
    strongAdjectives: ["brightly sour", "puckeringly tart", "zingy with citrus"],
    lightAdjectives: ["a gentle tang", "a little citrus lift", "a faint sour edge"],
    noun: "acidity",
    description:
      "The bright snap of acid. Cuts through richness, sharpens flavor, and leaves a clean finish.",
    tip: "Acid is a reset button. Too much and it masks everything; a squeeze can rescue a heavy dish.",
  },
  spicy: {
    key: "spicy",
    label: "Spicy",
    short: "SPI",
    color: "#ff7a59",
    dark: "#a34832",
    adjectives: ["spicy", "fiery", "peppery"],
    strongAdjectives: ["fiercely spicy", "fiery hot", "with a bold peppery burn"],
    lightAdjectives: ["a gentle warmth", "a little peppery kick", "a soft ember of heat"],
    noun: "heat",
    description:
      "The lively burn of chilies and pepper. It wakes up the palate and builds a lingering warmth.",
    tip: "Heat climbs as you add quantity. Sweetness and cream soften it; acid makes it feel sharper.",
  },
  bitter: {
    key: "bitter",
    label: "Bitter",
    short: "BIT",
    color: "#9ccc80",
    dark: "#557d43",
    adjectives: ["bitter", "earthy", "herbal"],
    strongAdjectives: ["pleasantly bitter", "deeply earthy", "herbaceous and green"],
    lightAdjectives: ["a hint of bitterness", "an earthy undertone", "a herbal whisper"],
    noun: "bitterness",
    description:
      "The green, roasted, grown-up edge of leaves and char. Adds depth and keeps rich dishes honest.",
    tip: "A little bitterness adds structure. Balance it with fat, sweetness, or a squeeze of acid.",
  },
  umami: {
    key: "umami",
    label: "Umami",
    short: "UMA",
    color: "#c49bdd",
    dark: "#74518d",
    adjectives: ["savory", "rich", "deep"],
    strongAdjectives: ["deeply savory", "richly umami", "meaty and profound"],
    lightAdjectives: ["a savory backbone", "a subtle depth", "a whisper of umami"],
    noun: "savoriness",
    description:
      "The deep, satisfying savoriness of mushrooms, aged sauces, and the sea. The backbone of comfort.",
    tip: "Umami compounds stack. Fish plus soy or mushroom plus miso creates more than the sum of its parts.",
  },
};

export const FLAVORS: Record<FlavorKey, FlavorDimension> = FLAVOR_ORDER.reduce(
  (localized, key) => {
    localized[key] = localizeRecord(FLAVOR_DATA[key], [
      "label",
      "description",
      "tip",
      "noun",
      "adjectives",
      "strongAdjectives",
      "lightAdjectives",
    ]);
    return localized;
  },
  {} as Record<FlavorKey, FlavorDimension>,
);

export function emptyFlavorVector(): FlavorVector {
  return { salty: 0, sweet: 0, sour: 0, spicy: 0, bitter: 0, umami: 0 };
}

export function clampFlavor(value: number): number {
  return Math.max(0, Math.min(5, Math.round(value)));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function totalFlavorIntensity(vector: FlavorVector): number {
  return FLAVOR_ORDER.reduce((sum, key) => sum + vector[key], 0);
}

export function dominantFlavor(vector: FlavorVector): FlavorKey {
  let best: FlavorKey = "umami";
  let bestValue = -1;
  for (const key of FLAVOR_ORDER) {
    if (vector[key] > bestValue) {
      best = key;
      bestValue = vector[key];
    }
  }
  return best;
}

export function describeFlavorVector(vector: FlavorVector): string {
  const ranked = FLAVOR_ORDER.filter((key) => vector[key] >= 2).sort(
    (a, b) => vector[b] - vector[a],
  );
  if (ranked.length === 0) return "mild and balanced";
  return ranked
    .slice(0, 3)
    .map((key) => `${FLAVORS[key].label.toLowerCase()} ${vector[key]}/5`)
    .join(", ");
}