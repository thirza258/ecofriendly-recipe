import type { DailyEventDefinition } from "../types";

/** Official daily events. The first entry doubles as the fallback event. */
export const EVENT_DATA: DailyEventDefinition[] = [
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

export interface EventRoll {
  weight?: number;
  minLevel?: number;
  days?: number[];
}

/**
 * How official events are rolled. Kept apart from the events themselves,
 * because a running event is copied into the save as is.
 */
export const EVENT_ROLLS: Record<string, EventRoll> = {
  opening_day: { weight: 0, days: [1] },
  critic_rumor: { days: [5], minLevel: 2 },
  food_festival: { days: [7] },
  anniversary: { days: [14] },
};
