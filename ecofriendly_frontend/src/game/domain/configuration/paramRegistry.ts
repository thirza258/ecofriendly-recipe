/**
 * Every configurable number, toggle, and choice in the game.
 *
 * This table is the only place a parameter is declared. The parameter types,
 * the official defaults, range validation, search, diffs, resets, and the
 * Configuration Studio forms are all derived from it. Adding a parameter means
 * adding one entry here and reading it in the engine; a test fails if the
 * engine never does.
 */
import { GAME_CONFIG, LEVELS, STAR_THRESHOLDS } from "../content/baseRules";

/** Technical ceilings of the room and the kitchen, whatever adds to them. */
export const SEAT_LIMIT = 24;
export const STATION_LIMIT = 8;

export type ConfigLevel = "basic" | "advanced" | "expert";

export type SectionId =
  | "presets"
  | "gameplay"
  | "restaurant"
  | "cooking"
  | "flavor"
  | "ingredients"
  | "customers"
  | "economy"
  | "progression"
  | "events"
  | "environment"
  | "visuals"
  | "audio"
  | "accessibility"
  | "advanced";

export type ParamUnit =
  | "clock"
  | "minutes"
  | "seconds"
  | "days"
  | "coins"
  | "points"
  | "percent"
  | "factor"
  | "count";

interface ParamMeta {
  label: string;
  help: string;
  level?: ConfigLevel;
}

export interface NumberParam extends Required<ParamMeta> {
  kind: "number";
  default: number;
  min: number;
  max: number;
  step: number;
  unit: ParamUnit;
}
export interface ToggleParam extends Required<ParamMeta> {
  kind: "toggle";
  default: boolean;
}
export interface ChoiceParam<T extends string = string> extends Required<ParamMeta> {
  kind: "choice";
  default: T;
  options: Record<T, string>;
}
export interface TextParam extends Required<ParamMeta> {
  kind: "text";
  default: string;
  maxLength: number;
}
export type ParamDefinition = NumberParam | ToggleParam | ChoiceParam | TextParam;

function num(
  value: number,
  min: number,
  max: number,
  step: number,
  unit: ParamUnit,
  meta: ParamMeta,
): NumberParam {
  return { kind: "number", default: value, min, max, step, unit, level: "advanced", ...meta };
}
function toggle(value: boolean, meta: ParamMeta): ToggleParam {
  return { kind: "toggle", default: value, level: "advanced", ...meta };
}
function choice<T extends string>(
  value: NoInfer<T>,
  options: Record<T, string>,
  meta: ParamMeta,
): ChoiceParam<T> {
  return { kind: "choice", default: value, options, level: "advanced", ...meta };
}
function text(value: string, maxLength: number, meta: ParamMeta): TextParam {
  return { kind: "text", default: value, maxLength, level: "basic", ...meta };
}

interface ParamGroup<P> {
  section: SectionId;
  title: string;
  /** Gameplay system named in comparisons and warnings. */
  system: string;
  params: P;
}
function group<P extends Record<string, ParamDefinition>>(
  section: SectionId,
  title: string,
  system: string,
  params: P,
): ParamGroup<P> {
  return { section, title, system, params };
}

export const THEME_OPTIONS = {
  cozy_cottage: "Cozy Cottage",
  modern_bistro: "Modern Bistro",
  japanese: "Japanese Restaurant",
  trattoria: "Italian Trattoria",
  retro_diner: "Retro Diner",
  fantasy_tavern: "Fantasy Tavern",
  tropical: "Tropical Restaurant",
  minimalist: "Minimalist Restaurant",
} as const;
export type ThemeId = keyof typeof THEME_OPTIONS;

function decorPart(label: string, help: string) {
  return choice<ThemeId | "theme">("theme", { theme: "Follow theme", ...THEME_OPTIONS }, {
    label,
    help,
  });
}

export const PARAM_GROUPS = {
  time: group("gameplay", "Clock and pace", "Day cycle", {
    flow: choice(
      "realtime",
      {
        realtime: "Real time",
        slow: "Slow (half speed)",
        accelerated: "Accelerated (double speed)",
        turns: "Turn-based",
        manual: "Manual",
      },
      {
        level: "basic",
        label: "How time passes",
        help: "Turn-based time moves only when you act. Manual time moves only when you press the advance button.",
      },
    ),
    turnMinutes: num(10, 1, 120, 1, "minutes", {
      label: "Minutes per turn",
      help: "How far the clock moves per action in turn-based time, or per press in manual time.",
    }),
    openMinute: num(GAME_CONFIG.openMinute, 0, 1320, 15, "clock", {
      level: "basic",
      label: "Opening time",
      help: "When each day starts.",
    }),
    lastSeatingMinute: num(GAME_CONFIG.lastSeatingMinute, 30, 1440, 15, "clock", {
      label: "Last seating",
      help: "No new guests arrive after this time.",
    }),
    closeMinute: num(GAME_CONFIG.closeMinute, 60, 1440, 15, "clock", {
      level: "basic",
      label: "Closing time",
      help: "When service ends for the day.",
    }),
    closing: choice(
      "automatic",
      {
        automatic: "Close and show the daily report",
        manual: "Stay open until you close",
        continuous: "Never stop: roll into the next day",
      },
      {
        label: "Closing behavior",
        help: "What happens when the clock reaches closing time.",
      },
    ),
    firstArrivalDelay: num(
      GAME_CONFIG.firstArrivalMinute - GAME_CONFIG.openMinute, 0, 240, 1, "minutes", {
        level: "expert",
        label: "First guest delay",
        help: "Minutes between opening and the first possible guest.",
      },
    ),
    minutesPerSecond: num(GAME_CONFIG.minutesPerSecond, 0.25, 12, 0.25, "count", {
      label: "Game minutes per second",
      help: "How many restaurant minutes pass during one real second at 1x speed.",
    }),
    maxSpeed: num(3, 1, 8, 1, "count", {
      label: "Fastest game speed",
      help: "Highest speed offered by the speed control.",
    }),
    autosaveSeconds: num(GAME_CONFIG.autoSaveIntervalMs / 1000, 10, 600, 5, "seconds", {
      label: "Autosave interval",
      help: "Real seconds between automatic saves.",
    }),
  }),

  arrivals: group("gameplay", "Guest arrivals", "Guest arrivals", {
    mode: choice(
      "random",
      {
        random: "Random gaps",
        fixed: "Fixed gap",
        rush: "Rush hours",
        chance: "Chance per interval",
      },
      {
        level: "basic",
        label: "Arrival pattern",
        help: "How the time until the next guest is decided.",
      },
    ),
    gapMin: num(GAME_CONFIG.arrivalGapMin, 1, 600, 1, "minutes", {
      label: "Shortest random gap",
      help: "Fewest minutes between two guests with random gaps or rush hours.",
    }),
    gapMax: num(GAME_CONFIG.arrivalGapMax, 1, 600, 1, "minutes", {
      label: "Longest random gap",
      help: "Most minutes between two guests with random gaps or rush hours.",
    }),
    fixedGap: num(45, 1, 600, 1, "minutes", {
      label: "Fixed gap",
      help: "Minutes between guests with no randomness. Events and difficulty still scale it.",
    }),
    chance: num(0.25, 0.01, 1, 0.01, "percent", {
      label: "Arrival chance",
      help: "Probability that a guest walks in at each check.",
    }),
    chanceEvery: num(10, 1, 120, 1, "minutes", {
      label: "Check interval",
      help: "Minutes between arrival checks when guests arrive by chance.",
    }),
    lunchStart: num(720, 0, 1440, 15, "clock", {
      label: "Lunch rush starts",
      help: "Start of the first rush hour window.",
    }),
    lunchEnd: num(810, 0, 1440, 15, "clock", {
      label: "Lunch rush ends",
      help: "End of the first rush hour window.",
    }),
    dinnerStart: num(1080, 0, 1440, 15, "clock", {
      label: "Dinner rush starts",
      help: "Start of the second rush hour window.",
    }),
    dinnerEnd: num(1200, 0, 1440, 15, "clock", {
      label: "Dinner rush ends",
      help: "End of the second rush hour window.",
    }),
    rushRate: num(2, 0.25, 6, 0.05, "factor", {
      label: "Rush arrival rate",
      help: "How much faster guests arrive during a rush.",
    }),
    quietRate: num(0.8, 0.1, 3, 0.05, "factor", {
      label: "Quiet arrival rate",
      help: "Arrival rate outside rush hours.",
    }),
    eventInfluence: num(1, 0, 3, 0.1, "factor", {
      label: "Event influence on arrivals",
      help: "0 ignores events, 1 is normal, and higher values exaggerate busy and quiet days.",
    }),
    levelSpeedup: num(0.022, 0, 0.2, 0.001, "percent", {
      level: "expert",
      label: "Extra guests per level",
      help: "Share by which gaps shrink with every restaurant level.",
    }),
    levelSpeedupCap: num(0.16, 0, 0.8, 0.01, "percent", {
      level: "expert",
      label: "Extra guests cap",
      help: "Largest total shortening from restaurant levels.",
    }),
    minimumGap: num(16, 1, 240, 1, "minutes", {
      level: "expert",
      label: "Smallest possible gap",
      help: "Gaps never drop below this, whatever the modifiers.",
    }),
  }),

  limits: group("gameplay", "Simulation limits", "Simulation limits", {
    activeGuests: num(10, 1, 24, 1, "count", {
      level: "basic",
      label: "Most guests at once",
      help: "Guests in the room at the same time. Seats also limit this.",
    }),
    ingredientsPerDish: num(GAME_CONFIG.maxIngredientsPerDish, 1, 12, 1, "count", {
      label: "Ingredients per dish",
      help: "Different ingredients one dish can hold.",
    }),
    unitsPerIngredient: num(GAME_CONFIG.maxQuantityPerIngredient, 1, 6, 1, "count", {
      label: "Units per ingredient",
      help: "How many units of one ingredient a dish can hold.",
    }),
    dailyOrders: num(0, 0, 300, 1, "count", {
      label: "Guests per day",
      help: "No more guests arrive after this many. 0 means no limit.",
    }),
    dailyEvents: num(1, 0, 3, 1, "count", {
      label: "Events per day",
      help: "Events that can run on the same day. Fixed days come first, then events that are still going on.",
    }),
    queue: num(0, 0, 12, 1, "count", {
      label: "Waiting line",
      help: "Guests who wait outside when every seat is taken. 0 sends them away.",
    }),
    queuePatience: num(30, 5, 240, 5, "minutes", {
      label: "Waiting line patience",
      help: "Minutes a guest waits outside before giving up.",
    }),
  }),

  difficulty: group("gameplay", "Difficulty", "Difficulty", {
    patience: num(1, 0.25, 4, 0.05, "factor", {
      level: "basic",
      label: "Guest patience",
      help: "Higher is more forgiving.",
    }),
    flavorMatching: num(0, -15, 15, 1, "points", {
      level: "basic",
      label: "Flavor matching",
      help: "Points added to every dish score. Negative values demand precision.",
    }),
    ingredientCost: num(1, 0.1, 5, 0.05, "factor", {
      level: "basic",
      label: "Ingredient costs",
      help: "Multiplies every market price.",
    }),
    guestFrequency: num(1, 0.25, 4, 0.05, "factor", {
      level: "basic",
      label: "Guest frequency",
      help: "Higher values bring guests more often.",
    }),
    cookingTime: num(1, 0.25, 4, 0.05, "factor", {
      level: "basic",
      label: "Cooking time",
      help: "Higher values cook more slowly.",
    }),
    freshnessLoss: num(1, 0, 5, 0.05, "factor", {
      level: "basic",
      label: "Freshness loss",
      help: "0 stops overnight decay. Higher values spoil food faster.",
    }),
    expectations: num(0, -1, 2, 1, "count", {
      level: "basic",
      label: "Guest expectations",
      help: "Flavors added to, or removed from, what each guest cares about.",
    }),
    reputationPenalty: num(1, 0, 4, 0.1, "factor", {
      level: "basic",
      label: "Reputation penalties",
      help: "0 disables reputation loss.",
    }),
    dailyExpenses: num(1, 0, 5, 0.1, "factor", {
      level: "basic",
      label: "Daily expenses",
      help: "Multiplies salaries, rent, utilities, and other running costs.",
    }),
    eventFrequency: num(1, 0, 3, 0.1, "factor", {
      level: "basic",
      label: "Event frequency",
      help: "Multiplies the chance of a daily event.",
    }),
    progressionSpeed: num(1, 0.1, 10, 0.1, "factor", {
      level: "basic",
      label: "Progression speed",
      help: "Multiplies reputation gains.",
    }),
    dynamic: toggle(false, {
      level: "basic",
      label: "Adaptive difficulty",
      help: "Adjusts arrivals and patience after each day, and shows you the change. It never touches flavor targets or scoring.",
    }),
    dynamicStep: num(0.05, 0.01, 0.2, 0.01, "percent", {
      level: "expert",
      label: "Adaptive step",
      help: "Change in arrivals and patience per adaptive step.",
    }),
  }),

  restaurant: group("restaurant", "Room and kitchen", "Restaurant capacity", {
    name: text("The Little Ladle", 40, {
      label: "Restaurant name",
      help: "Suggested name for new games.",
    }),
    description: text("", 240, {
      label: "Restaurant description",
      help: "Shown when a game with this configuration starts.",
    }),
    tables: num(GAME_CONFIG.baseSeats, 1, SEAT_LIMIT, 1, "count", {
      level: "basic",
      label: "Tables",
      help: "Tables in the room before upgrades.",
    }),
    seatsPerTable: num(1, 1, 4, 1, "count", {
      label: "Seats per table",
      help: "Tables times seats gives the starting capacity.",
    }),
    maxSeats: num(10, 1, SEAT_LIMIT, 1, "count", {
      label: "Seat ceiling",
      help: "Upgrades can never add seats beyond this. Skills can.",
    }),
    stations: num(GAME_CONFIG.baseCookingStations, 1, STATION_LIMIT, 1, "count", {
      level: "basic",
      label: "Cooking stations",
      help: "Stations available before upgrades.",
    }),
    maxStations: num(4, 1, STATION_LIMIT, 1, "count", {
      label: "Station ceiling",
      help: "Upgrades can never add stations beyond this. Skills can.",
    }),
    shelfCapacity: num(GAME_CONFIG.baseStockCap, 1, 500, 1, "count", {
      label: "Stock per ingredient",
      help: "Units of one ingredient the pantry can hold before upgrades.",
    }),
    pantryCapacity: num(0, 0, 5000, 10, "count", {
      label: "Pantry capacity",
      help: "Total units of dry goods. 0 means no limit.",
    }),
    coldCapacity: num(0, 0, 5000, 10, "count", {
      label: "Cold storage capacity",
      help: "Total units of chilled goods. 0 means no limit.",
    }),
    staffCapacity: num(5, 0, 20, 1, "count", {
      label: "Staff capacity",
      help: "Employees you can have on the team.",
    }),
  }),

  service: group("restaurant", "Operations", "Service", {
    efficiency: num(1, 0.25, 4, 0.05, "factor", {
      level: "basic",
      label: "Service efficiency",
      help: "Higher values slow down patience loss for everyone.",
    }),
    breakStart: num(0, 0, 1440, 15, "clock", {
      label: "Break starts",
      help: "No guests arrive and nobody loses patience during the break. Set both times equal for no break.",
    }),
    breakEnd: num(0, 0, 1440, 15, "clock", {
      label: "Break ends",
      help: "End of the daily break.",
    }),
    staffStart: num(0, 0, 1440, 15, "clock", {
      label: "Staff start work",
      help: "Employee bonuses apply from this time.",
    }),
    staffEnd: num(1440, 0, 1440, 15, "clock", {
      label: "Staff finish work",
      help: "Employee bonuses stop at this time.",
    }),
    workload: num(0, 0, 0.5, 0.01, "percent", {
      label: "Kitchen workload",
      help: "Extra cooking time for each other station already cooking.",
    }),
    patienceDrain: num(GAME_CONFIG.patienceDrainPerSecond, 0, 5, 0.05, "factor", {
      level: "expert",
      label: "Patience loss per second",
      help: "Patience points a waiting guest loses each second.",
    }),
    eatingMinutes: num(GAME_CONFIG.eatingMinutes, 1, 180, 1, "minutes", {
      label: "Eating time",
      help: "Minutes a served guest keeps their seat.",
    }),
    leavingMinutes: num(GAME_CONFIG.leavingMinutes, 0, 60, 1, "minutes", {
      level: "expert",
      label: "Leaving time",
      help: "Minutes a guest takes to leave.",
    }),
    fastServe: num(0.8, 0, 1, 0.05, "percent", {
      level: "expert",
      label: "Fast service mark",
      help: "Patience that must remain for a dish to count as fast.",
    }),
    restockKinds: num(2, 0, 20, 1, "count", {
      level: "expert",
      label: "Morning restock variety",
      help: "Ingredients an inventory manager restocks, plus one per level.",
    }),
    restockUnits: num(2, 0, 50, 1, "count", {
      level: "expert",
      label: "Morning restock amount",
      help: "Units added to each restocked ingredient, plus one per level.",
    }),
    restockBelow: num(8, 0, 100, 1, "count", {
      level: "expert",
      label: "Restock threshold",
      help: "Only shelves below this count are restocked.",
    }),
  }),

  cooking: group("cooking", "Cooking time", "Cooking time", {
    baseSeconds: num(7, 0, 120, 0.5, "seconds", {
      level: "basic",
      label: "Base cooking time",
      help: "Seconds every dish needs, whatever is in it.",
    }),
    secondsPerIngredient: num(1.3, 0, 30, 0.1, "seconds", {
      label: "Time per ingredient",
      help: "Seconds added for each different ingredient.",
    }),
    secondsPerUnit: num(0.7, 0, 30, 0.1, "seconds", {
      label: "Time per unit",
      help: "Seconds added for each unit in the pot.",
    }),
    minimumSeconds: num(3.5, 0, 60, 0.5, "seconds", {
      label: "Fastest dish",
      help: "No dish cooks faster than this.",
    }),
  }),

  freshness: group("cooking", "Freshness", "Freshness", {
    enabled: toggle(true, {
      level: "basic",
      label: "Ingredients lose freshness",
      help: "Turn off to keep every ingredient perfect forever.",
    }),
    seasonalBonus: num(4, 0, 50, 1, "points", {
      level: "expert",
      label: "Specials stay fresh",
      help: "Freshness that today's seasonal ingredients keep overnight.",
    }),
  }),

  quality: group("cooking", "Dish quality", "Dish quality", {
    base: num(0.6, 0, 1.5, 0.01, "percent", {
      label: "Starting quality",
      help: "Quality of a dish before freshness and technique.",
    }),
    freshness: num(0.28, 0, 1, 0.01, "percent", {
      label: "Freshness contribution",
      help: "Quality added by perfectly fresh ingredients.",
    }),
    singlePenalty: num(0.02, 0, 0.5, 0.005, "percent", {
      level: "expert",
      label: "Single-ingredient penalty",
      help: "Quality lost by a dish with only one ingredient.",
    }),
    crowdFree: num(4, 1, 12, 1, "count", {
      level: "expert",
      label: "Comfortable ingredient count",
      help: "Each ingredient beyond this lowers quality.",
    }),
    crowdPenalty: num(0.025, 0, 0.3, 0.005, "percent", {
      level: "expert",
      label: "Crowding penalty",
      help: "Quality lost per ingredient beyond the comfortable count.",
    }),
    textureBonus: num(0, 0, 0.3, 0.01, "percent", {
      label: "Texture contrast bonus",
      help: "Quality added when a dish combines two or more textures.",
    }),
    clashPenalty: num(0.05, 0, 0.5, 0.01, "percent", {
      label: "Incompatible ingredient penalty",
      help: "Quality lost per pair of ingredients marked as incompatible.",
    }),
    minimum: num(0.45, 0, 1, 0.01, "percent", {
      level: "expert",
      label: "Lowest quality",
      help: "Quality never drops below this.",
    }),
    maximum: num(1.1, 0.5, 2, 0.01, "percent", {
      level: "expert",
      label: "Highest quality",
      help: "Quality never rises above this.",
    }),
  }),

  flavor: group("flavor", "Ingredient contributions", "Flavor calculation", {
    quantity1: num(0.7, 0, 5, 0.05, "factor", {
      label: "1 unit",
      help: "Share of an ingredient's flavor that one unit contributes.",
    }),
    quantity2: num(1, 0, 5, 0.05, "factor", {
      label: "2 units",
      help: "Share of an ingredient's flavor that two units contribute.",
    }),
    quantity3: num(1.25, 0, 5, 0.05, "factor", {
      label: "3 units",
      help: "Share of an ingredient's flavor that three units contribute.",
    }),
    quantity4: num(1.4, 0, 5, 0.05, "factor", {
      level: "expert",
      label: "4 units",
      help: "Only used when a dish may hold four or more units of one ingredient.",
    }),
    quantity5: num(1.5, 0, 5, 0.05, "factor", {
      level: "expert",
      label: "5 units",
      help: "Only used when a dish may hold five or more units of one ingredient.",
    }),
    quantity6: num(1.6, 0, 5, 0.05, "factor", {
      level: "expert",
      label: "6 units",
      help: "Only used when a dish may hold six units of one ingredient.",
    }),
    freshnessFloor: num(0.85, 0, 2, 0.01, "factor", {
      label: "Flavor when stale",
      help: "Flavor strength of an ingredient with no freshness left.",
    }),
    freshnessRange: num(0.15, 0, 2, 0.01, "factor", {
      label: "Flavor gained by freshness",
      help: "Strength added on top when the ingredient is perfectly fresh.",
    }),
    contributionCap: num(10, 0.5, 10, 0.5, "points", {
      label: "Contribution cap",
      help: "Most points one ingredient can add to one flavor.",
    }),
    duplicates: choice(
      "merge",
      {
        merge: "Add the units together",
        first: "Keep the first entry",
        strongest: "Keep the largest entry",
      },
      {
        level: "expert",
        label: "Duplicate ingredients",
        help: "What happens when a recipe lists the same ingredient twice.",
      },
    ),
    rounding: choice(
      "nearest",
      {
        nearest: "Nearest whole point",
        down: "Round down",
        up: "Round up",
        half: "Nearest half point",
      },
      {
        level: "expert",
        label: "Flavor rounding",
        help: "How the final flavor values are rounded.",
      },
    ),
    dominanceBonus: num(0.02, 0, 0.5, 0.01, "percent", {
      label: "Clear focus bonus",
      help: "Quality added when one flavor clearly leads the dish.",
    }),
    dominanceLevel: num(3, 1, 5, 0.5, "points", {
      level: "expert",
      label: "Clear focus level",
      help: "Points the leading flavor needs for the focus bonus.",
    }),
    dominanceLead: num(2, 0, 5, 0.5, "points", {
      level: "expert",
      label: "Clear focus lead",
      help: "Points the leading flavor must be ahead of the next one.",
    }),
  }),

  synergy: group("flavor", "Pairings", "Synergies", {
    enabled: toggle(true, {
      level: "basic",
      label: "Pairing bonuses",
      help: "Turn off to ignore every synergy.",
    }),
    strength: num(1, 0, 3, 0.1, "factor", {
      label: "Pairing strength",
      help: "Multiplies every synergy bonus and penalty.",
    }),
    limit: num(20, 0, 50, 1, "count", {
      label: "Pairings per dish",
      help: "Most synergies one dish can trigger.",
    }),
    qualityBonus: num(0.035, 0, 0.3, 0.005, "percent", {
      level: "expert",
      label: "Quality per pairing",
      help: "Quality added by each synergy.",
    }),
    qualityCap: num(3, 0, 20, 1, "count", {
      level: "expert",
      label: "Pairings that add quality",
      help: "Synergies beyond this no longer raise quality.",
    }),
  }),

  conflicts: group("flavor", "Built-in conflicts", "Flavor conflicts", {
    flavorLoss: num(1, 0, 5, 0.5, "points", {
      label: "Flavor lost per conflict",
      help: "Points removed from the flavor a conflict drowns out.",
    }),
    qualityLoss: num(0.045, 0, 0.5, 0.005, "percent", {
      label: "Quality lost per conflict",
      help: "Quality removed by each conflict.",
    }),
    salt: toggle(true, {
      label: "Salt Overload",
      help: "Heavy salt flattens sweetness.",
    }),
    saltLevel: num(4.5, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Salt Overload: salty from",
      help: "Salty value that starts the conflict.",
    }),
    saltSweet: num(1.5, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Salt Overload: sweet from",
      help: "Sweet value needed for salt to have something to flatten.",
    }),
    heat: toggle(true, {
      label: "Heat Overload",
      help: "Heavy spice overwhelms gentler flavors.",
    }),
    heatLevel: num(4.6, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Heat Overload: spicy from",
      help: "Spicy value that starts the conflict.",
    }),
    heatUmami: num(1.5, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Heat Overload: umami from",
      help: "Umami is reduced first when it is at least this strong.",
    }),
    heatSweet: num(2, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Heat Overload: sweet from",
      help: "Sweet is reduced instead when umami is weak and sweet is at least this strong.",
    }),
    sour: toggle(true, {
      label: "Sour Overload",
      help: "Heavy acid drowns out umami.",
    }),
    sourLevel: num(4.6, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Sour Overload: sour from",
      help: "Sour value that starts the conflict.",
    }),
    sourUmami: num(1.5, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Sour Overload: umami from",
      help: "Umami value needed for the conflict.",
    }),
    bitter: toggle(true, {
      label: "Bitter Overload",
      help: "Heavy bitterness without sweetness buries depth.",
    }),
    bitterLevel: num(3.8, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Bitter Overload: bitter from",
      help: "Bitter value that starts the conflict.",
    }),
    bitterSweet: num(1.3, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Bitter Overload: sweet up to",
      help: "Sweetness above this softens the bitterness and prevents the conflict.",
    }),
    crowding: toggle(true, {
      label: "Muddled Flavors",
      help: "Too many ingredients dull every strong flavor.",
    }),
    crowdingCount: num(GAME_CONFIG.maxIngredientsPerDish, 1, 13, 1, "count", {
      level: "expert",
      label: "Muddled Flavors: ingredients from",
      help: "Ingredient count that starts the conflict.",
    }),
    crowdingLevel: num(3.4, 0, 12, 0.1, "points", {
      level: "expert",
      label: "Muddled Flavors: flavors from",
      help: "Flavors at least this strong are dulled.",
    }),
    intensity: toggle(true, {
      label: "Overwhelming",
      help: "A dish with too much of everything loses its strongest note.",
    }),
    intensityTotal: num(21, 1, 80, 0.5, "points", {
      level: "expert",
      label: "Overwhelming: total above",
      help: "Sum of all flavors that starts the conflict.",
    }),
  }),

  scoring: group("flavor", "Scoring", "Scoring", {
    perfect: num(95, 1, 100, 1, "points", {
      level: "basic",
      label: "Perfect from",
      help: "Lowest score that counts as Perfect.",
    }),
    great: num(80, 1, 100, 1, "points", {
      label: "Excellent from",
      help: "Lowest score that counts as Excellent.",
    }),
    good: num(65, 1, 100, 1, "points", {
      label: "Good from",
      help: "Lowest score that counts as Good.",
    }),
    meh: num(45, 1, 100, 1, "points", {
      label: "Acceptable from",
      help: "Lowest score that counts as Acceptable. Below this, guests pay less.",
    }),
    poor: num(25, 0, 100, 1, "points", {
      label: "Poor from",
      help: "Below this a dish is Terrible and guests refuse to pay.",
    }),
    errorScale: num(5, 1, 15, 0.5, "points", {
      level: "expert",
      label: "Scoring leniency",
      help: "Points of average error that bring the score to zero. Higher is more lenient.",
    }),
    headlineWeight: num(0.6, 0, 3, 0.05, "count", {
      level: "expert",
      label: "Headline flavor weight",
      help: "Flavors weighted at least this much are scored against the middle of their range.",
    }),
    background: choice(
      "band",
      {
        band: "Only penalize outside the range",
        midpoint: "Score like headline flavors",
        ignore: "Do not score",
      },
      {
        label: "Background flavors",
        help: "How flavors the guest did not focus on affect the score.",
      },
    ),
    coverageWeight: num(1, 0, 3, 0.05, "count", {
      level: "expert",
      label: "Coverage check weight",
      help: "Flavors weighted at least this much can trigger a miss penalty.",
    }),
    coverageGap: num(2, 0.5, 5, 0.5, "points", {
      level: "expert",
      label: "Miss distance",
      help: "Distance from the target that counts as a miss.",
    }),
    coveragePenalty: num(8, 0, 50, 1, "points", {
      label: "Miss penalty",
      help: "Points lost for each important flavor that misses.",
    }),
    coverageSevereGap: num(3, 0.5, 5, 0.5, "points", {
      level: "expert",
      label: "Severe miss distance",
      help: "Distance from the target that counts as a severe miss.",
    }),
    coverageSeverePenalty: num(12, 0, 50, 1, "points", {
      label: "Severe miss penalty",
      help: "Points lost for each important flavor that misses badly.",
    }),
    qualityWeight: num(22, 0, 100, 1, "points", {
      label: "Quality weight",
      help: "How strongly dish quality moves the score.",
    }),
    qualityPivot: num(0.85, 0, 1.5, 0.01, "percent", {
      level: "expert",
      label: "Neutral quality",
      help: "Quality that neither adds nor removes points.",
    }),
    favoriteBonus: num(2, 0, 25, 1, "points", {
      label: "Favorite flavor bonus",
      help: "Points for each favorite flavor that comes through clearly.",
    }),
    favoriteLevel: num(3, 0, 5, 0.5, "points", {
      level: "expert",
      label: "Favorite flavor level",
      help: "Strength a favorite flavor needs to earn its bonus.",
    }),
    favoriteCap: num(4, 0, 50, 1, "points", {
      level: "expert",
      label: "Favorite bonus cap",
      help: "Most points favorite flavors can add.",
    }),
    dislikePenalty: num(7, 0, 50, 1, "points", {
      label: "Disliked flavor penalty",
      help: "Points lost when a disliked flavor is strong.",
    }),
    dislikeLevel: num(3, 0, 5, 0.5, "points", {
      level: "expert",
      label: "Strong dislike level",
      help: "Strength at which a disliked flavor costs the full penalty.",
    }),
    dislikeMildPenalty: num(3, 0, 50, 1, "points", {
      level: "expert",
      label: "Mild dislike penalty",
      help: "Points lost when a disliked flavor is noticeable.",
    }),
    dislikeMildLevel: num(2, 0, 5, 0.5, "points", {
      level: "expert",
      label: "Mild dislike level",
      help: "Strength at which a disliked flavor becomes noticeable.",
    }),
    dislikeCap: num(10, 0, 100, 1, "points", {
      level: "expert",
      label: "Dislike penalty cap",
      help: "Most points disliked flavors can remove.",
    }),
    ecoBonus: num(2, 0, 25, 1, "points", {
      label: "Sustainable dish bonus",
      help: "Points for a dish with enough sustainable ingredients.",
    }),
    ecoCount: num(2, 1, 12, 1, "count", {
      level: "expert",
      label: "Sustainable ingredients needed",
      help: "Sustainable ingredients a dish needs for its bonus.",
    }),
    personality: num(1, 0, 3, 0.1, "factor", {
      label: "Personality influence",
      help: "Multiplies how strict or forgiving each guest is.",
    }),
    loyaltyStep: num(2, 1, 20, 1, "count", {
      level: "expert",
      label: "Loyalty per bonus point",
      help: "Loyalty needed for each bonus point.",
    }),
    loyaltyCap: num(3, 0, 25, 1, "points", {
      level: "expert",
      label: "Loyalty bonus cap",
      help: "Most points loyalty can add.",
    }),
    perfectGuarantee: toggle(true, {
      level: "expert",
      label: "Flawless flavor is always perfect",
      help: "A dish that matches the target exactly is Perfect even for the strictest guest.",
    }),
  }),

  targets: group("customers", "How cravings are made", "Guest cravings", {
    maximum: num(4, 1, 5, 1, "points", {
      label: "Strongest craving",
      help: "Highest center a guest's target can have.",
    }),
    minimum: num(3, 0, 5, 1, "points", {
      label: "Weakest craving",
      help: "Lowest center for intermediate and advanced guests.",
    }),
    beginnerMinimum: num(2, 0, 5, 1, "points", {
      label: "Weakest beginner craving",
      help: "Lowest center for beginner guests.",
    }),
    spread: num(1, 0, 2, 1, "points", {
      label: "Craving tolerance",
      help: "Widest distance a guest accepts on each side of their craving.",
    }),
    pairChance: num(0.55, 0, 1, 0.05, "percent", {
      level: "expert",
      label: "Two-flavor chance",
      help: "Chance that an intermediate guest focuses on two flavors instead of three.",
    }),
    weightBeginner: num(1.3, 0.8, 3, 0.05, "count", {
      level: "expert",
      label: "Beginner flavor weight",
      help: "Importance of each flavor a beginner guest asks for.",
    }),
    weightIntermediate: num(1.5, 0.8, 3, 0.05, "count", {
      level: "expert",
      label: "Intermediate flavor weight",
      help: "Importance of each flavor an intermediate guest asks for.",
    }),
    weightAdvanced: num(1.65, 0.8, 3, 0.05, "count", {
      level: "expert",
      label: "Advanced flavor weight",
      help: "Importance of each flavor an advanced guest asks for.",
    }),
    lateLevel: num(5, 1, 9, 1, "count", {
      level: "expert",
      label: "Late game level",
      help: "Restaurant level from which guests become more particular.",
    }),
    lateWeight: num(0.05, 0, 1, 0.01, "count", {
      level: "expert",
      label: "Late game extra weight",
      help: "Importance added to every craving from that level on.",
    }),
    backgroundWeight: num(0.1, 0, 0.5, 0.01, "count", {
      level: "expert",
      label: "Background weight",
      help: "Importance of flavors the guest did not mention.",
    }),
    backgroundMaximum: num(1, 0, 5, 1, "points", {
      level: "expert",
      label: "Background allowance",
      help: "How strong an unmentioned flavor may be before it costs points.",
    }),
    avoidWeight: num(0.42, 0.3, 3, 0.02, "count", {
      level: "expert",
      label: "Avoided flavor weight",
      help: "Importance of keeping disliked flavors out.",
    }),
    echoWeight: num(0.18, 0, 0.5, 0.02, "count", {
      level: "expert",
      label: "Hidden note weight",
      help: "Importance of the extra balance note advanced guests have.",
    }),
    echoMaximum: num(2, 0, 5, 1, "points", {
      level: "expert",
      label: "Hidden note allowance",
      help: "How strong that extra note may be.",
    }),
  }),

  guests: group("customers", "Loyalty and requests", "Guest relationships", {
    maxLoyalty: num(5, 1, 20, 1, "count", {
      label: "Highest loyalty",
      help: "Loyalty a guest can build up.",
    }),
    loyaltyPerfect: num(2, 0, 10, 1, "count", {
      label: "Loyalty for a perfect dish",
      help: "Loyalty gained when a dish is Perfect.",
    }),
    loyaltyGreat: num(1, 0, 10, 1, "count", {
      label: "Loyalty for an excellent dish",
      help: "Loyalty gained when a dish is Excellent.",
    }),
    loyaltyBad: num(2, 0, 10, 1, "count", {
      label: "Loyalty lost on a bad dish",
      help: "Loyalty lost when a dish is worse than Acceptable.",
    }),
    loyaltyTip: num(0, 0, 0.5, 0.01, "percent", {
      label: "Extra tip per loyalty",
      help: "Tip increase for each point of loyalty.",
    }),
    requestChance: num(0, 0, 1, 0.05, "percent", {
      level: "basic",
      label: "Special requests",
      help: "Chance that a loyal guest asks for a specific ingredient.",
    }),
    requestLoyalty: num(2, 0, 20, 1, "count", {
      label: "Loyalty for requests",
      help: "Loyalty a guest needs before they make requests.",
    }),
    requestScore: num(4, 0, 25, 1, "points", {
      label: "Request score bonus",
      help: "Points for including the requested ingredient.",
    }),
    requestPay: num(0.15, 0, 2, 0.05, "percent", {
      label: "Request pay bonus",
      help: "Extra pay for including the requested ingredient.",
    }),
  }),

  economy: group("economy", "Income", "Order income", {
    startingCoins: num(GAME_CONFIG.startingCoins, 0, 1_000_000, 10, "coins", {
      level: "basic",
      label: "Starting coins",
      help: "Coins in the till on the first morning.",
    }),
    revenue: num(1, 0.1, 10, 0.05, "factor", {
      level: "basic",
      label: "Daily revenue",
      help: "Multiplies everything guests pay.",
    }),
    spending: num(1, 0.1, 10, 0.05, "factor", {
      level: "basic",
      label: "Guest spending",
      help: "Multiplies the price of a dish before bonuses.",
    }),
    tipRate: num(0.08, 0, 1, 0.01, "percent", {
      level: "basic",
      label: "Tips",
      help: "Tip as a share of the price for acceptable dishes.",
    }),
    tipsPaid: toggle(false, {
      label: "Tips are paid out",
      help: "Adds tips to your coins. The official game only reports them.",
    }),
    basePay: num(12, 0, 1000, 1, "coins", {
      label: "Base price",
      help: "Coins every dish is worth.",
    }),
    ingredientPay: num(0.75, 0, 10, 0.05, "factor", {
      label: "Ingredient markup",
      help: "Share of the ingredient cost added to the price.",
    }),
    payBeginner: num(4, 0, 1000, 1, "coins", {
      level: "expert",
      label: "Beginner guest pay",
      help: "Coins added when serving a beginner guest.",
    }),
    payIntermediate: num(9, 0, 1000, 1, "coins", {
      level: "expert",
      label: "Intermediate guest pay",
      help: "Coins added when serving an intermediate guest.",
    }),
    payAdvanced: num(15, 0, 1000, 1, "coins", {
      level: "expert",
      label: "Advanced guest pay",
      help: "Coins added when serving an advanced guest.",
    }),
    rarityPay: num(2, 0, 200, 1, "coins", {
      level: "expert",
      label: "Rarity pay",
      help: "Coins added per point of average ingredient rarity.",
    }),
    scoreFloor: num(0.5, 0, 2, 0.05, "factor", {
      level: "expert",
      label: "Pay at zero score",
      help: "Price factor at zero points. Each point adds one percent.",
    }),
    qualityBase: num(0.92, 0, 3, 0.01, "factor", {
      level: "expert",
      label: "Pay at neutral quality",
      help: "Price factor at 85% quality.",
    }),
    qualityRange: num(0.45, 0, 5, 0.05, "factor", {
      level: "expert",
      label: "Quality influence on pay",
      help: "How strongly quality moves the price.",
    }),
    qualityFloor: num(0.7, 0, 1, 0.05, "factor", {
      level: "expert",
      label: "Lowest quality factor",
      help: "Poor quality never lowers the price below this factor.",
    }),
    patienceFloor: num(0.7, 0, 2, 0.05, "factor", {
      level: "expert",
      label: "Pay without patience",
      help: "Price factor when the guest has no patience left.",
    }),
    patienceRange: num(0.45, 0, 3, 0.05, "factor", {
      level: "expert",
      label: "Patience influence on pay",
      help: "Price factor added at full patience.",
    }),
    seasonalPay: num(1.08, 0.5, 3, 0.01, "factor", {
      label: "Today's special bonus",
      help: "Price factor for dishes that use one of today's seasonal ingredients.",
    }),
    perfectShare: num(0.2, 0, 5, 0.05, "percent", {
      label: "Perfect dish bonus",
      help: "Share of the base price added for a perfect dish.",
    }),
    perfectFlat: num(6, 0, 1000, 1, "coins", {
      level: "expert",
      label: "Perfect dish flat bonus",
      help: "Coins added for a perfect dish.",
    }),
    poorShare: num(0.55, 0, 1, 0.05, "percent", {
      level: "expert",
      label: "Pay for a poor dish",
      help: "Share of the price guests pay when a dish is only Poor.",
    }),
    overdraft: num(0, 0, 100_000, 50, "coins", {
      label: "Overdraft",
      help: "How far below zero the till may go before the restaurant is bankrupt.",
    }),
  }),

  market: group("economy", "Market", "Market prices", {
    price: num(1, 0.05, 10, 0.05, "factor", {
      level: "basic",
      label: "Ingredient prices",
      help: "Multiplies every market price, on top of difficulty.",
    }),
    inflation: num(0, 0, 0.5, 0.01, "percent", {
      label: "Inflation",
      help: "Price increase each period.",
    }),
    inflationDays: num(7, 1, 60, 1, "days", {
      label: "Inflation period",
      help: "Days between price increases.",
    }),
    bulkSmallAt: num(5, 2, 200, 1, "count", {
      level: "expert",
      label: "Small bulk quantity",
      help: "Units needed for the first discount.",
    }),
    bulkSmallPrice: num(0.95, 0.1, 1, 0.01, "percent", {
      label: "Small bulk price",
      help: "Share of the normal price paid at that quantity.",
    }),
    bulkLargeAt: num(10, 2, 200, 1, "count", {
      level: "expert",
      label: "Large bulk quantity",
      help: "Units needed for the second discount.",
    }),
    bulkLargePrice: num(0.9, 0.1, 1, 0.01, "percent", {
      label: "Large bulk price",
      help: "Share of the normal price paid at that quantity.",
    }),
    specialsPrice: num(1, 0.1, 2, 0.05, "percent", {
      label: "Price of today's specials",
      help: "Share of the normal price for today's seasonal ingredients.",
    }),
    selling: toggle(false, {
      label: "Sell surplus stock",
      help: "Lets you sell ingredients back to the market.",
    }),
    sellRate: num(0.4, 0, 1, 0.05, "percent", {
      label: "Resale value",
      help: "Share of the purchase price you get back.",
    }),
  }),

  upkeep: group("economy", "Running costs", "Daily costs", {
    rent: num(0, 0, 10_000, 5, "coins", {
      level: "basic",
      label: "Rent",
      help: "Coins charged every evening.",
    }),
    rentPerLevel: num(0, 0, 1000, 5, "coins", {
      label: "Rent per level",
      help: "Rent added for each restaurant level above the first.",
    }),
    utilities: num(0, 0, 10_000, 5, "coins", {
      level: "basic",
      label: "Utilities",
      help: "Fixed daily cost of water, gas, and light.",
    }),
    utilitiesPerDish: num(0, 0, 100, 0.5, "coins", {
      label: "Utilities per dish",
      help: "Cost added for every dish cooked.",
    }),
    maintenance: num(0, 0, 500, 1, "coins", {
      label: "Maintenance",
      help: "Daily cost for each upgrade level you own.",
    }),
    operating: num(0, 0, 10_000, 5, "coins", {
      label: "Other operating costs",
      help: "Any other fixed daily cost.",
    }),
    tax: num(0, 0, 0.6, 0.01, "percent", {
      label: "Taxes",
      help: "Share of each day's profit paid as tax. 0 disables taxes.",
    }),
    salaries: num(1, 0, 10, 0.1, "factor", {
      label: "Salaries",
      help: "Multiplies every employee's salary.",
    }),
    hiring: num(1, 0, 10, 0.1, "factor", {
      label: "Hiring costs",
      help: "Multiplies the price of hiring.",
    }),
    training: num(1, 0, 10, 0.1, "factor", {
      label: "Training costs",
      help: "Multiplies the price of training.",
    }),
    upgrades: num(1, 0, 10, 0.1, "factor", {
      label: "Upgrade costs",
      help: "Multiplies the price of every upgrade.",
    }),
    finance: toggle(false, {
      level: "basic",
      label: "Finance reports",
      help: "Adds a ledger with profit and loss, margins, and trends.",
    }),
  }),

  progression: group("progression", "Levels and reputation", "Progression", {
    startingLevel: num(1, 1, 8, 1, "count", {
      level: "basic",
      label: "Starting level",
      help: "Restaurant level on the first morning.",
    }),
    startingReputation: num(GAME_CONFIG.startingReputation, 0, 20_000, 5, "points", {
      level: "basic",
      label: "Starting reputation",
      help: "Reputation on the first morning.",
    }),
    unlockEverything: toggle(false, {
      level: "basic",
      label: "Unlock everything",
      help: "Every ingredient, guest, upgrade, and employee is available from the start.",
    }),
    achievements: toggle(true, {
      label: "Achievements",
      help: "Track achievements in games with this configuration.",
    }),
    trees: toggle(false, {
      level: "basic",
      label: "Skill paths",
      help: "Earn skill points with each level and spend them on lasting bonuses.",
    }),
    pointsPerLevel: num(1, 0, 10, 1, "count", {
      label: "Skill points per level",
      help: "Points earned with each new restaurant level.",
    }),
    dailyCoins: num(0, 0, 10_000, 5, "coins", {
      label: "Daily coin reward",
      help: "Coins received every morning.",
    }),
    dailyReputation: num(0, 0, 500, 1, "points", {
      label: "Daily reputation reward",
      help: "Reputation received every morning.",
    }),
    unlockStock: num(4, 0, 100, 1, "count", {
      label: "Stock for new ingredients",
      help: "Units you receive when an ingredient unlocks.",
    }),
    level2: num(LEVELS[1].reputation, 1, 20_000, 5, "points", {
      label: "Level 2 at",
      help: "Reputation needed for level 2.",
    }),
    level3: num(LEVELS[2].reputation, 1, 20_000, 5, "points", {
      label: "Level 3 at",
      help: "Reputation needed for level 3.",
    }),
    level4: num(LEVELS[3].reputation, 1, 20_000, 5, "points", {
      label: "Level 4 at",
      help: "Reputation needed for level 4.",
    }),
    level5: num(LEVELS[4].reputation, 1, 20_000, 5, "points", {
      label: "Level 5 at",
      help: "Reputation needed for level 5.",
    }),
    level6: num(LEVELS[5].reputation, 1, 20_000, 5, "points", {
      label: "Level 6 at",
      help: "Reputation needed for level 6.",
    }),
    level7: num(LEVELS[6].reputation, 1, 20_000, 5, "points", {
      label: "Level 7 at",
      help: "Reputation needed for level 7.",
    }),
    level8: num(LEVELS[7].reputation, 1, 20_000, 5, "points", {
      label: "Level 8 at",
      help: "Reputation needed for level 8.",
    }),
    star2: num(STAR_THRESHOLDS[1], 1, 20_000, 5, "points", {
      label: "2 stars at",
      help: "Reputation needed for the second star.",
    }),
    star3: num(STAR_THRESHOLDS[2], 1, 20_000, 5, "points", {
      label: "3 stars at",
      help: "Reputation needed for the third star.",
    }),
    star4: num(STAR_THRESHOLDS[3], 1, 20_000, 5, "points", {
      label: "4 stars at",
      help: "Reputation needed for the fourth star.",
    }),
    star5: num(STAR_THRESHOLDS[4], 1, 20_000, 5, "points", {
      label: "5 stars at",
      help: "Reputation needed for the fifth star.",
    }),
  }),

  reputation: group("progression", "Reputation changes", "Reputation", {
    perfect: num(12, -100, 200, 1, "points", {
      label: "Perfect dish",
      help: "Reputation for a Perfect dish.",
    }),
    great: num(8, -100, 200, 1, "points", {
      label: "Excellent dish",
      help: "Reputation for an Excellent dish.",
    }),
    good: num(5, -100, 200, 1, "points", {
      label: "Good dish",
      help: "Reputation for a Good dish.",
    }),
    meh: num(1, -100, 200, 1, "points", {
      label: "Acceptable dish",
      help: "Reputation for an Acceptable dish.",
    }),
    poor: num(-2, -100, 200, 1, "points", {
      label: "Poor dish",
      help: "Reputation for a Poor dish.",
    }),
    terrible: num(-6, -100, 200, 1, "points", {
      label: "Terrible dish",
      help: "Reputation for a Terrible dish.",
    }),
    special: num(1, 0, 100, 1, "points", {
      label: "Special guest bonus",
      help: "Extra reputation when a special guest is pleased.",
    }),
    lostGuest: num(4, 0, 200, 1, "points", {
      label: "Lost guest",
      help: "Reputation lost when a guest leaves without being served.",
    }),
  }),

  upgradeEffects: group("restaurant", "Upgrade effects", "Upgrades", {
    seats: num(2, 0, 12, 1, "count", {
      level: "expert",
      label: "Extra Tables",
      help: "Seats added per level.",
    }),
    stove: num(0.12, 0, 2, 0.01, "percent", {
      level: "expert",
      label: "Better Stove",
      help: "Cooking speed added per level.",
    }),
    stations: num(1, 0, 4, 1, "count", {
      level: "expert",
      label: "Advanced Cooking Station",
      help: "Stations added per level.",
    }),
    shelf: num(GAME_CONFIG.pantryCapPerUpgrade, 0, 200, 1, "count", {
      level: "expert",
      label: "Larger Pantry",
      help: "Units of stock added per level.",
    }),
    fridge: num(0.3, 0, 1, 0.01, "percent", {
      level: "expert",
      label: "Premium Refrigerator",
      help: "Freshness loss prevented per level.",
    }),
    furniture: num(0.1, 0, 1, 0.01, "percent", {
      level: "expert",
      label: "Better Furniture",
      help: "Guest patience added per level.",
    }),
    decorReputation: num(0.1, 0, 1, 0.01, "percent", {
      level: "expert",
      label: "Restaurant Decoration: reputation",
      help: "Reputation gains added per level.",
    }),
    decorReward: num(0.02, 0, 1, 0.01, "percent", {
      level: "expert",
      label: "Restaurant Decoration: pay",
      help: "Pay added per level.",
    }),
    counter: num(0.08, 0, 0.5, 0.01, "percent", {
      level: "expert",
      label: "Faster Service Counter",
      help: "Patience loss prevented per level. This is the counter's efficiency.",
    }),
  }),

  sustainability: group("ingredients", "Sustainability", "Eco score", {
    base: num(92, 0, 100, 1, "points", {
      level: "expert",
      label: "Starting eco score",
      help: "Eco score of a day without waste.",
    }),
    waste: num(22, 0, 100, 1, "points", {
      label: "Waste penalty",
      help: "Eco points lost per wasted unit per guest served.",
    }),
    lost: num(4, 0, 50, 1, "points", {
      level: "expert",
      label: "Lost guest penalty",
      help: "Eco points lost for each guest who left unserved.",
    }),
    impact: num(2, 0, 20, 0.5, "points", {
      label: "Environmental impact penalty",
      help: "Eco points lost per point of average ingredient impact.",
    }),
    local: num(8, 0, 50, 1, "points", {
      label: "Local sourcing bonus",
      help: "Eco points for a day cooked entirely with local ingredients.",
    }),
  }),

  events: group("events", "Daily events", "Daily events", {
    enabled: toggle(true, {
      level: "basic",
      label: "Daily events",
      help: "Turn off for ordinary days only.",
    }),
    chance: num(0.52, 0, 1, 0.01, "percent", {
      level: "basic",
      label: "Event chance",
      help: "Chance that an unscheduled day has an event.",
    }),
    scheduled: toggle(true, {
      label: "Scheduled events",
      help: "Events with fixed days always happen on those days.",
    }),
    specials: num(3, 0, 12, 1, "count", {
      label: "Today's specials",
      help: "Seasonal ingredients picked each morning.",
    }),
  }),

  stories: group("events", "Star guests", "Star guests", {
    enabled: toggle(true, {
      level: "basic",
      label: "Star guests",
      help: "Famous cooks and celebrities drop in and ask for one very good dish.",
    }),
    perDay: num(3, 1, 8, 1, "count", {
      label: "Chances per day",
      help: "How many times a day a star guest may look in.",
    }),
    chance: num(0.8, 0, 1, 0.05, "percent", {
      level: "basic",
      label: "Chance of a visit",
      help: "Chance that a star guest comes at each of these times.",
    }),
    points: num(0, -30, 15, 1, "points", {
      label: "Points asked for",
      help: "Raises or lowers the points a star guest asks for. Never more than your kitchen can reach.",
    }),
    reward: num(1, 0, 5, 0.1, "factor", {
      label: "Rewards",
      help: "Multiplies the coins and the reputation a star guest promises.",
    }),
  }),

  weather: group("environment", "Weather", "Weather", {
    enabled: toggle(false, {
      level: "basic",
      label: "Weather",
      help: "Each day gets weather that affects guests, prices, and freshness.",
    }),
    visible: toggle(true, {
      label: "Show weather outside",
      help: "Draws the weather in the dining room window.",
    }),
  }),

  seasons: group("environment", "Seasons", "Seasons", {
    enabled: toggle(false, {
      level: "basic",
      label: "Seasons",
      help: "Follow the season calendar below, with its own ingredients and prices.",
    }),
    cravingChance: num(0.35, 0, 1, 0.05, "percent", {
      label: "Seasonal cravings",
      help: "Chance that a guest craves a flavor of the season.",
    }),
  }),

  visuals: group("visuals", "Restaurant look", "Visuals", {
    theme: choice<ThemeId>("cozy_cottage", THEME_OPTIONS, {
      level: "basic",
      label: "Theme",
      help: "Look of the whole dining room.",
    }),
    walls: decorPart("Walls", "Wallpaper and trim."),
    floors: decorPart("Floors", "Floor pattern and color."),
    tables: decorPart("Tables", "Table tops."),
    chairs: decorPart("Chairs", "Chairs at empty seats."),
    windows: decorPart("Windows", "Window frames and the view."),
    plants: decorPart("Plants", "Greenery in the corners."),
    lighting: decorPart("Lighting", "Lamps and their glow."),
    decorations: decorPart("Decorations", "Pictures and shelves."),
    kitchen: decorPart("Kitchen equipment", "The pass and the kitchen sign."),
    counter: decorPart("Counter", "The strip between wall and floor."),
  }),
};

export type ParamGroups = typeof PARAM_GROUPS;
export type ParamGroupId = keyof ParamGroups;

type ValueOf<D> = D extends NumberParam
  ? number
  : D extends ToggleParam
    ? boolean
    : D extends ChoiceParam<infer T>
      ? T
      : D extends TextParam
        ? string
        : never;

/** All parameter values, grouped exactly like the registry. */
export type RulesetParams = {
  [G in ParamGroupId]: {
    [K in keyof ParamGroups[G]["params"]]: ValueOf<ParamGroups[G]["params"][K]>;
  };
};
export type ParamValue = number | boolean | string;
export type ParamOverrides = { [G in ParamGroupId]?: Partial<RulesetParams[G]> };

export interface ParamEntry {
  /** "group.key", for example "time.openMinute". */
  path: string;
  group: ParamGroupId;
  key: string;
  section: SectionId;
  groupTitle: string;
  system: string;
  definition: ParamDefinition;
}

export const PARAM_ENTRIES: readonly ParamEntry[] = (
  Object.keys(PARAM_GROUPS) as ParamGroupId[]
).flatMap((groupId) => {
  const { section, title, system, params } = PARAM_GROUPS[groupId];
  return Object.entries(params as Record<string, ParamDefinition>).map(([key, definition]) => ({
    path: `${groupId}.${key}`,
    group: groupId,
    key,
    section,
    groupTitle: title,
    system,
    definition,
  }));
});

export const PARAM_BY_PATH: ReadonlyMap<string, ParamEntry> = new Map(
  PARAM_ENTRIES.map((entry) => [entry.path, entry]),
);

type LooseParams = Record<string, Record<string, ParamValue>>;

export function defaultParams(): RulesetParams {
  const params: LooseParams = {};
  for (const entry of PARAM_ENTRIES) {
    (params[entry.group] ??= {})[entry.key] = entry.definition.default;
  }
  return params as unknown as RulesetParams;
}

export function getParam(params: RulesetParams, entry: ParamEntry): ParamValue {
  return (params as unknown as LooseParams)[entry.group][entry.key];
}

/** Copy-on-write update; untouched groups keep their identity. */
export function withParam(
  params: RulesetParams,
  entry: ParamEntry,
  value: ParamValue,
): RulesetParams {
  return { ...params, [entry.group]: { ...params[entry.group], [entry.key]: value } };
}

export function withOverrides(params: RulesetParams, overrides: ParamOverrides): RulesetParams {
  const next = { ...params } as unknown as LooseParams;
  for (const [groupId, values] of Object.entries(overrides)) {
    next[groupId] = { ...next[groupId], ...(values as Record<string, ParamValue>) };
  }
  return next as unknown as RulesetParams;
}

export interface SectionInfo {
  id: SectionId;
  label: string;
  description: string;
}

export const SECTIONS: readonly SectionInfo[] = [
  { id: "presets", label: "Game Presets", description: "Choose, copy, and compare configuration profiles." },
  { id: "gameplay", label: "Gameplay", description: "Clock, arrivals, limits, and difficulty." },
  { id: "restaurant", label: "Restaurant", description: "Room, kitchen, operations, upgrades, and staff." },
  { id: "cooking", label: "Cooking Mechanics", description: "Cooking time, freshness, and dish quality." },
  { id: "flavor", label: "Flavor Engine", description: "Flavor math, pairings, conflicts, and scoring." },
  { id: "ingredients", label: "Ingredients", description: "Create and edit ingredients and categories." },
  { id: "customers", label: "Customers", description: "Create and edit guests, traits, and cravings." },
  { id: "economy", label: "Economy", description: "Income, market prices, running costs, and custom rules." },
  { id: "progression", label: "Progression", description: "Levels, reputation, achievements, and skill paths." },
  { id: "events", label: "Events", description: "Daily events and when they happen." },
  { id: "environment", label: "Environment", description: "Weather and the season calendar." },
  { id: "visuals", label: "Visuals", description: "Themes, furniture, and decorations." },
  { id: "audio", label: "Audio", description: "Music and sound on this device." },
  { id: "accessibility", label: "Accessibility", description: "Interface comfort on this device." },
  { id: "advanced", label: "Advanced", description: "Expert parameters, content packages, and raw data." },
];
