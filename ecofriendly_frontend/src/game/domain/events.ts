import type { DailyEventDefinition } from "./types";
import { pick, chance, type Rng } from "./rng";
import { localizeRecord, t } from "../i18n";

const EVENT_DATA: DailyEventDefinition[] = [
  {
    id: "opening_day",
    title: "Opening Day",
    description:
      "The sign is painted, the chairs are wiped, and the whole street can smell your first pot of stock. Welcome to DinnerBits.",
    hint: "Read each craving, choose ingredients with care, and serve before patience runs out.",
    icon: "bell",
    accent: "#ffc857",
    spawnMultiplier: 1,
    patienceMultiplier: 1,
    rewardMultiplier: 1,
    freshnessBonus: 0,
  },
  {
    id: "rainy_rush",
    title: "Rainy-Day Rush",
    description:
      "Rain drums on the window and half the neighborhood ducks inside for something warm. The room fills fast.",
    hint: "More guests arrive, but a warm dish earns a little extra on a cold day.",
    icon: "rain",
    accent: "#6cc7c3",
    spawnMultiplier: 1.35,
    patienceMultiplier: 0.94,
    rewardMultiplier: 1.1,
    freshnessBonus: 0,
  },
  {
    id: "food_festival",
    title: "Local Food Festival",
    description:
      "Paper lanterns zigzag over the street and every table is full of curious eaters. Tonight, the whole neighborhood is watching.",
    hint: "A busier room and richer rewards. Keep the plates moving.",
    icon: "star",
    accent: "#ffc857",
    spawnMultiplier: 1.4,
    patienceMultiplier: 0.96,
    rewardMultiplier: 1.25,
    freshnessBonus: 0,
  },
  {
    id: "critic_rumor",
    title: "A Critic in Town",
    description:
      "A whispered rumor runs through the dining room: Vivienne has been seen on the street with a notebook. Everyone is suddenly sitting up straighter.",
    hint: "The Food Critic is guaranteed to visit today. Precision earns her praise.",
    icon: "moon",
    accent: "#b07acc",
    spawnMultiplier: 0.95,
    patienceMultiplier: 1,
    rewardMultiplier: 1.05,
    freshnessBonus: 0,
    forceArchetype: "critic_vivienne",
  },
  {
    id: "harvest_day",
    title: "Harvest Morning",
    description:
      "A farmer's cart stops outside before opening. Crates of glossy vegetables and herbs cool the whole kitchen.",
    hint: "Every ingredient starts the day a little fresher. Freshness improves quality.",
    icon: "leaf",
    accent: "#8fbf7f",
    spawnMultiplier: 1.05,
    patienceMultiplier: 1.03,
    rewardMultiplier: 1.05,
    freshnessBonus: 22,
  },
  {
    id: "shortage",
    title: "Thin Shelves",
    description:
      "The supply cart is late and the market stalls look bare. Today the pantry is a little less generous, and creativity matters more.",
    hint: "Your existing stock loses a little freshness. Shop wisely before service.",
    icon: "moon",
    accent: "#b98a63",
    spawnMultiplier: 0.9,
    patienceMultiplier: 1,
    rewardMultiplier: 1.08,
    freshnessBonus: -14,
  },
  {
    id: "anniversary",
    title: "Neighborhood Anniversary",
    description:
      "A hand-painted banner appears across the door: the restaurant has become part of the neighborhood. Regulars bring flowers and impossible appetites.",
    hint: "Rewards are boosted and returning guests feel extra loyal today.",
    icon: "heart",
    accent: "#ffb3cf",
    spawnMultiplier: 1.2,
    patienceMultiplier: 1.05,
    rewardMultiplier: 1.15,
    freshnessBonus: 0,
  },
  {
    id: "heatwave",
    title: "Heatwave",
    description:
      "The afternoon sun turns the windows to gold and the kitchen to a furnace. Guests fan themselves with menus and order in quick, breathless sentences.",
    hint: "Guests lose patience faster, but a bright, cooling dish pays a small bonus.",
    icon: "sun",
    accent: "#f28b50",
    spawnMultiplier: 1.18,
    patienceMultiplier: 0.86,
    rewardMultiplier: 1.08,
    freshnessBonus: 0,
  },
  {
    id: "quiet_evening",
    title: "Quiet Evening",
    description:
      "A soft, blue evening settles over the street. The candles burn low and conversation hums at half volume.",
    hint: "Fewer guests and slower patience. A good day to experiment.",
    icon: "moon",
    accent: "#8a7aa8",
    spawnMultiplier: 0.78,
    patienceMultiplier: 1.15,
    rewardMultiplier: 1,
    freshnessBonus: 0,
  },
  {
    id: "birthday",
    title: "A Birthday Reservation",
    description:
      "Someone has tied a ribbon around the door handle. A regular is turning another year older and has requested a table for a small, happy celebration.",
    hint: "A cozier crowd and generous tips. Make something worth remembering.",
    icon: "heart",
    accent: "#ffb3cf",
    spawnMultiplier: 1.1,
    patienceMultiplier: 1.08,
    rewardMultiplier: 1.18,
    freshnessBonus: 0,
  },
  {
    id: "market_day",
    title: "Market Day",
    description:
      "The square is full of striped awnings and shouting vendors. Baskets of produce crowd the back door by noon.",
    hint: "Ingredients start fresher and rewards get a small bump.",
    icon: "coin",
    accent: "#ffd27d",
    spawnMultiplier: 1.05,
    patienceMultiplier: 1,
    rewardMultiplier: 1.1,
    freshnessBonus: 12,
  },
  {
    id: "starry_night",
    title: "Starry Night",
    description:
      "The sky is absurdly clear. A pair of musicians asks to play by the window, and the whole room seems to lean toward the music.",
    hint: "A warm, generous evening. Tips are richer than usual.",
    icon: "star",
    accent: "#a5e6e0",
    spawnMultiplier: 1.08,
    patienceMultiplier: 1.04,
    rewardMultiplier: 1.2,
    freshnessBonus: 0,
  },
];

export const EVENTS: DailyEventDefinition[] = EVENT_DATA.map((event) =>
  localizeRecord(event, ["title", "description", "hint"]),
);

export const EVENT_BY_ID: Record<string, DailyEventDefinition> = Object.fromEntries(
  EVENTS.map((event) => [event.id, event]),
);

function makeEvent(id: string): DailyEventDefinition {
  const event = EVENT_DATA.find((item) => item.id === id) ?? EVENT_DATA[0];
  // Return a plain clone so saved games do not share mutable references.
  return structuredClone(event);
}

export function rollDailyEvent(
  rng: Rng,
  day: number,
  level: number,
): DailyEventDefinition | null {
  if (day === 1) return makeEvent("opening_day");
  if (day === 7) return makeEvent("food_festival");
  if (day === 14) return makeEvent("neighborhood_anniversary");
  if (day === 5 && level >= 2) return makeEvent("critic_rumor");

  if (!chance(rng, 0.52)) return null;

  const pool = EVENT_DATA.filter((event) => {
    if (event.id === "opening_day") return false;
    if (event.id === "critic_rumor") return level >= 2;
    return true;
  });
  return structuredClone(pick(rng, pool));
}

export function pickSeasonalIngredients(
  rng: Rng,
  unlocked: string[],
  count = 3,
): string[] {
  const pool = [...unlocked];
  const chosen: string[] = [];
  while (pool.length > 0 && chosen.length < count) {
    const index = Math.floor(rng() * pool.length);
    chosen.push(pool.splice(index, 1)[0]);
  }
  return chosen;
}

export function createInitialEvent(): DailyEventDefinition {
  return structuredClone(EVENT_DATA[0]);
}

export function eventIconLabel(icon: DailyEventDefinition["icon"]): string {
  switch (icon) {
    case "rain":
      return t("Rain");
    case "sun":
      return t("Sun");
    case "star":
      return t("Stars");
    case "leaf":
      return t("Harvest");
    case "bell":
      return t("Opening");
    case "fire":
      return t("Fire");
    case "moon":
      return t("Night");
    case "heart":
      return t("Celebration");
    case "coin":
      return t("Market");
    default:
      return t("Event");
  }
}