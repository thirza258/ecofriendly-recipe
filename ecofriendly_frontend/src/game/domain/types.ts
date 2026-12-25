import type { Language } from "../i18n";
/**
 * Shared domain types for DinnerBits.
 *
 * This module is intentionally free of React/Zustand imports so the entire
 * game simulation can be unit-tested in isolation.
 */

export type FlavorKey =
  | "salty"
  | "sweet"
  | "sour"
  | "spicy"
  | "bitter"
  | "umami";

export type FlavorVector = Record<FlavorKey, number>;

/** A category key. Open-ended because configuration profiles can add their own. */
export type IngredientCategory = string;

export type StorageKind = "pantry" | "cold";

export interface CategoryDefinition {
  key: IngredientCategory;
  label: string;
  icon: IngredientShape;
  color: string;
  // Configuration fields. Official categories leave them out.
  description?: string;
  storage?: StorageKind;
  /** Freshness points lost per night. */
  decay?: number;
  /** False keeps the whole category off the market. */
  market?: boolean;
}

export type SpoilEffect = "none" | "sour" | "bitter" | "quality" | "discard";
export type CookingEffect = "none" | "mellow" | "brighten" | "deepen";
export type WasteClass = "standard" | "compost" | "landfill";

/**
 * A sprite described as text. See docs/SPRITE_SPECIFICATION.md.
 * Rows use palette keys, never markup, so imported art cannot carry code.
 */
export interface PixelSpriteData {
  rows: string[];
  palette: Record<string, string>;
}

export type IngredientShape =
  | "fish"
  | "shrimp"
  | "chili"
  | "crystal"
  | "citrus"
  | "tomato"
  | "mushroom"
  | "leaf"
  | "bottle"
  | "jar"
  | "cheese"
  | "grain"
  | "steak"
  | "fruit"
  | "root"
  | "truffle"
  | "flower"
  | "chocolate"
  | "drumstick"
  | "butter"
  | "egg"
  | "carrot"
  | "potato"
  | "corn"
  | "banana"
  | "apple"
  | "strawberry"
  | "noodles"
  | "bacon"
  | "avocado"
  | "eggplant"
  | "crab"
  | "squid"
  | "peanut"
  | "bean"
  | "star"
  | "roe"
  | "urchin"
  | "sheet"
  | "herb"
  | "stick"
  | "block"
  | "beans";

export interface Ingredient {
  id: string;
  name: string;
  category: IngredientCategory;
  shape: IngredientShape;
  /** [main, light, dark, accent] pixel-art palette. */
  colors: [string, string, string, string];
  flavors: FlavorVector;
  cost: number;
  rarity: 1 | 2 | 3;
  unlockLevel: number;
  description: string;
  note: string;
  sustainable: boolean;
  // Configuration fields. Official ingredients leave them out, and every
  // reader supplies the neutral value, so the starter catalog is unaffected.
  enabled?: boolean;
  sprite?: PixelSpriteData;
  tags?: string[];
  origin?: string;
  /** Season IDs in which the market sells this. Empty means all year. */
  seasons?: string[];
  /** Multiplies every flavor this ingredient contributes. */
  intensity?: number;
  sellPrice?: number;
  /** Coins added to the base price of any dish that uses it. */
  rewardBonus?: number;
  rarityMultiplier?: number;
  stockCap?: number;
  bulkDiscount?: boolean;
  initialFreshness?: number;
  maxFreshness?: number;
  decayRate?: number;
  spoilAt?: number;
  spoilEffect?: SpoilEffect;
  refrigerated?: boolean;
  storage?: StorageKind;
  local?: boolean;
  /** Environmental impact per unit, 0-10. */
  impact?: number;
  wasteClass?: WasteClass;
  cookTime?: number;
  quality?: number;
  texture?: string;
  /** Ingredient IDs or category keys that clash with this one. */
  avoidWith?: string[];
  cookingEffect?: CookingEffect;
}

export interface FlavorDimension {
  key: FlavorKey;
  label: string;
  short: string;
  color: string;
  dark: string;
  adjectives: string[];
  strongAdjectives: string[];
  lightAdjectives: string[];
  noun: string;
  description: string;
  tip: string;
}

export interface FlavorRange {
  min: number;
  max: number;
  weight: number;
}

export type FlavorTarget = Record<FlavorKey, FlavorRange>;

/** Per-profile settings for one of the six flavor dimensions. */
export interface FlavorSettings {
  key: FlavorKey;
  label: string;
  description: string;
  color: string;
  /** Which of the six flavor glyphs to draw. */
  icon: FlavorKey;
  category: string;
  min: number;
  max: number;
  /** Value every dish starts with before ingredients are added. */
  base: number;
  enabled: boolean;
  /** Multiplies how much this flavor counts toward the score. */
  importance: number;
  visible: boolean;
}

export interface RiddleHint {
  flavor: FlavorKey;
  /** "light" means 1-2, "medium" 2-3, "strong" 3-5. */
  strength: "light" | "medium" | "strong" | "avoid";
  text: string;
}

export interface Riddle {
  text: string;
  hints: RiddleHint[];
}

export type DifficultyTier = "beginner" | "intermediate" | "advanced";
export type GameDifficulty = "cozy" | "classic" | "chaotic";
/** 5x and 8x are only offered by configurations that raise the speed limit. */
export type GameSpeed = 1 | 1.5 | 2 | 3 | 5 | 8;
export type DialogueStyle = "default" | "riddle" | "blunt" | "poetic" | "formal";
export type RarityTier = "common" | "uncommon" | "rare";

/**
 * A composable personality trait. Every field is optional and neutral when
 * missing; a guest with several traits combines all of them.
 */
export interface TraitDefinition {
  id: string;
  name: string;
  description: string;
  enabled?: boolean;
  patience?: number;
  tip?: number;
  tolerance?: number;
  reputation?: number;
  spending?: number;
  loyalty?: number;
  returnRate?: number;
  /** Score added when a dish uses four or more ingredients. */
  varietyBonus?: number;
  ecoBonus?: number;
  ecoPenalty?: number;
  /** Score added when a dish contains one of the guest's signature ingredients. */
  signatureBonus?: number;
  /** Extra pay for a perfect dish. */
  perfectPay?: number;
  hidesCraving?: boolean;
}

export interface CustomerArchetype {
  id: string;
  name: string;
  title: string;
  description: string;
  sprite: CustomerSpriteKey;
  patience: number;
  difficulty: DifficultyTier;
  favorites: FlavorKey[];
  disliked: FlavorKey[];
  tolerance: number;
  tipMultiplier: number;
  unlockLevel: number;
  special: boolean;
  accent: string;
  quote: string;
  reactions: {
    perfect: string[];
    great: string[];
    good: string[];
    meh: string[];
    poor: string[];
    terrible: string[];
  };
  // Configuration fields. Official guests leave them out.
  enabled?: boolean;
  dialogue?: DialogueStyle;
  /** Show this guest's own lines even when the interface is not in English. */
  customDialogue?: boolean;
  category?: string;
  rarity?: RarityTier;
  arrivalWeight?: number;
  drain?: number;
  /** Most coins this guest will pay for one dish. 0 means no limit. */
  budget?: number;
  returnRate?: number;
  loyaltyGrowth?: number;
  loyaltyDecay?: number;
  focusCount?: number;
  targetDifficulty?: DifficultyTier;
  ranges?: Partial<Record<FlavorKey, { min: number; max: number }>>;
  weights?: Partial<Record<FlavorKey, number>>;
  strictAvoid?: boolean;
  signature?: string[];
  traits?: string[];
  outfit?: CharacterOutfit;
  /** Own art instead of the built-in character. */
  drawing?: PixelSpriteData;
}

export type CharacterAccessory = "none" | "cap" | "glasses" | "scarf" | "flower" | "crown";

export interface CharacterOutfit {
  /** #rrggbb clothing color, or an empty string for the original palette. */
  color: string;
  accessory: CharacterAccessory;
}

export type CustomerSpriteKey =
  | "grandma"
  | "student"
  | "critic"
  | "traveler"
  | "sweet"
  | "spice"
  | "mystery"
  | "blogger"
  | "collector"
  | "chef"
  | "fisher"
  | "nurse"
  | "postal"
  | "kid"
  | "farmer"
  | "dancer"
  | "professor"
  | "surfer"
  | "librarian"
  | "courier"
  | "auntie"
  | "painter"
  | "coach"
  | "gamer"
  | "monk"
  | "astronomer"
  | "rocker"
  | "florist"
  | "detective"
  | "pilot"
  | "banker"
  | "diva"
  | "witch"
  | "sommelier"
  | "robot"
  | "royal"
  | StarKey;

/** Star guests of the story scenes. Each one has a small character and a large portrait. */
export type StarKey =
  | "gordo"
  | "rojak"
  | "jimmy"
  | "nella"
  | "buddy"
  | "julienne"
  | "beau"
  | "noir"
  | "wolfie"
  | "saul"
  | "merry"
  | "maximo"
  | "foama"
  | "rune"
  | "nobi"
  | "jiroku"
  | "dash"
  | "marta"
  | "raya"
  | "gardenia"
  | "emerald"
  | "browning"
  | "papa"
  | "basil"
  | "joselito"
  | "banchan"
  | "sanjit"
  | "merlin"
  | "juno"
  | "renjana"
  | "sasti"
  | "elvin"
  | "tayla"
  | "kiano"
  | "gouda"
  | "wok";

export type StoryMood = "calm" | "smile" | "happy" | "angry" | "sad" | "shock" | "smug" | "awe";

/** How the visit of a star guest ended. */
export type StoryOutcome = "won" | "close" | "lost" | "left";

export interface StoryReward {
  coins: number;
  /** Negative when the player raised the stakes and lost. */
  reputation: number;
  gift?: { ingredientId: string; quantity: number };
}

/** The part of a story scene that is on the screen. The clock waits until it is closed. */
export interface OpenStory {
  scene: string;
  stage: "offer" | StoryOutcome;
  /** Points the dish has to reach. */
  need: number;
  /** Points for the raised stakes. Missing when the kitchen could not reach them. */
  stake?: number;
  /** Ingredients the guest named after the player asked for a tip. */
  tip?: string[];
  raised?: boolean;
  score?: number;
  feedback?: string;
  reward?: StoryReward;
}

/** What a star guest at a table expects. The scene says the rest. */
export interface StoryVisit {
  scene: string;
  need: number;
  raised?: boolean;
}

export interface StoryProgress {
  /** Scenes that were shown, oldest first. They return only after every other scene. */
  seen: string[];
  /** Star guests who came by, by guest ID. */
  met: Record<string, { visits: number; won: number; best: number }>;
  /** The day that `used` counts for. */
  day: number;
  /** Moments of that day which are over. */
  used: number;
  open: OpenStory | null;
}

export type CustomerState = "arriving" | "waiting" | "eating" | "leaving";

export interface CustomerVisit {
  id: string;
  archetypeId: string;
  seatIndex: number;
  state: CustomerState;
  patience: number;
  maxPatience: number;
  seatedAtMinute: number;
  target: FlavorTarget;
  riddle: Riddle;
  returning: boolean;
  relationshipNote?: string;
  reaction?: string;
  reactionGrade?: Grade;
  mood: "neutral" | "happy" | "sad" | "angry";
  servedRecordId?: string;
  leavingAtMinute?: number;
  /** Ingredient a loyal guest asked for. Only used by configured games. */
  request?: string;
  /** Set for a star guest whose dish the player agreed to cook. */
  story?: StoryVisit;
}

export interface SlotIngredient {
  ingredientId: string;
  quantity: number;
  /** Freshness captured when the ingredient was added to the station. */
  freshness: number;
}

export type CookingPhase = "assembling" | "cooking" | "ready";

export interface CookingSlot {
  id: string;
  index: number;
  visitId: string | null;
  ingredients: SlotIngredient[];
  phase: CookingPhase;
  cookElapsed: number;
  cookDuration: number;
  readyAtMinute: number | null;
  quality: number | null;
  lastAction?: "started" | "ready" | null;
}

export interface IngredientStock {
  quantity: number;
  /** 0-100. Higher is fresher. */
  freshness: number;
  /** Average price paid per unit, in configured games. Left out for stock that was free. */
  paid?: number;
}

export interface SynergyRule {
  id: string;
  ingredients: string[];
  bonus: Partial<FlavorVector>;
  label: string;
  description: string;
  // Configuration fields. Official synergies leave them out.
  enabled?: boolean;
  rarity?: RarityTier;
  /** Hidden pairings stay secret in the guide until a dish triggers them. */
  hidden?: boolean;
  minLevel?: number;
  /** Higher values are applied first and survive the stacking limit. */
  priority?: number;
  /** How many times larger quantities may repeat the bonus. 1 = once per dish. */
  stacks?: number;
  conditions?: RuleCondition[];
}

// ---------------------------------------------------------------------------
// Declarative rules: plain data, evaluated by domain/configuration/ruleEngine.
// ---------------------------------------------------------------------------

export type RuleTrigger = "dish" | "order" | "market" | "guest" | "dayStart" | "dayEnd";
export type RuleOperator = ">=" | "<=" | ">" | "<" | "==" | "!=" | "every";
export type RuleScale = "once" | "day" | "week" | "level" | "loyalty";

export interface RuleCondition {
  subject: string;
  op: RuleOperator;
  value: number | string;
}

export interface RuleEffect {
  target: string;
  op: "add" | "multiply" | "unlock" | "notify";
  value: number | string;
  /** Repeat the effect once per completed day, week, level, or loyalty point. */
  per?: RuleScale;
}

export interface DeclarativeRule {
  id: string;
  name: string;
  description: string;
  enabled?: boolean;
  trigger: RuleTrigger;
  match: "all" | "any";
  conditions: RuleCondition[];
  effects: RuleEffect[];
}

export interface SynergyHit {
  id: string;
  label: string;
  description: string;
  bonus: Partial<FlavorVector>;
}

export interface ConflictHit {
  id: string;
  label: string;
  description: string;
}

export interface FlavorCalculation {
  flavors: FlavorVector;
  synergies: SynergyHit[];
  conflicts: ConflictHit[];
  quality: number;
  avgFreshness: number;
  ingredientCount: number;
  totalQuantity: number;
  totalCost: number;
  sustainableCount: number;
  dominantFlavor: FlavorKey;
  isValid: boolean;
}

export type Grade = "perfect" | "great" | "good" | "meh" | "poor" | "terrible";

export interface ScoreBreakdown {
  baseScore: number;
  qualityBonus: number;
  favoriteBonus: number;
  dislikedPenalty: number;
  toleranceBonus: number;
  ecoBonus: number;
  loyaltyBonus: number;
  staffBonus: number;
  finalScore: number;
  deviations: Record<FlavorKey, number>;
  /** Trait, request, and rule adjustments. Absent in the official game. */
  extras?: Array<{ label: string; value: number }>;
}

export interface DishEvaluation {
  calculation: FlavorCalculation;
  score: number;
  grade: Grade;
  breakdown: ScoreBreakdown;
  feedback: string;
  customerReaction: string;
}

export interface ServedRecord {
  id: string;
  day: number;
  customerId: string;
  customerName: string;
  archetypeId: string;
  riddle: string;
  target: FlavorTarget;
  ingredients: Array<{
    ingredientId: string;
    name: string;
    quantity: number;
    freshness: number;
  }>;
  flavors: FlavorVector;
  score: number;
  grade: Grade;
  coins: number;
  feedback: string;
  timeTakenMinutes: number;
  patienceRemaining: number;
  patienceMax: number;
  perfect: boolean;
  quality: number;
  synergies: string[];
  conflicts: string[];
  sustainable: boolean;
  servedAtMinute: number;
}

export interface Relationship {
  visits: number;
  totalScore: number;
  lastScore: number;
  lastFeedback: string;
  lastDish: string;
  lastDay: number;
  loyalty: number;
}

export interface DailyStats {
  revenue: number;
  expenses: number;
  ingredientExpenses: number;
  salaries: number;
  tips: number;
  served: number;
  failed: number;
  perfect: number;
  satisfactionSum: number;
  satisfactionCount: number;
  waste: number;
  dishesCooked: number;
  returningServed: number;
  criticsServed: number;
  fastServes: number;
  maxSynergies: number;
  cleanDays: number;
  totalCoinsEarned: number;
  maxSeated: number;
  reputationChange: number;
}

export interface LifetimeStats {
  served: number;
  failed: number;
  perfect: number;
  totalCoinsEarned: number;
  satisfactionSum: number;
  satisfactionCount: number;
  waste: number;
  dishesCooked: number;
  returningServed: number;
  criticsServed: number;
  fastServes: number;
  maxSynergies: number;
  cleanDays: number;
  maxSeated: number;
  mysteryGreat: number;
  challengesCompleted: number;
}

export interface DailyReport {
  id: string;
  day: number;
  revenue: number;
  expenses: number;
  ingredientExpenses: number;
  salaries: number;
  tips: number;
  profit: number;
  served: number;
  failed: number;
  perfect: number;
  avgSatisfaction: number;
  reputationBefore: number;
  reputationAfter: number;
  reputationChange: number;
  waste: number;
  ecoScore: number;
  eventTitle: string;
  notes: string[];
  star: number;
  completedAt: string;
  /** Full profit and loss. Only configured games record it. */
  finance?: LedgerDay;
}

export interface UpgradeDefinition {
  id: string;
  name: string;
  description: string;
  effectText: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  prerequisiteLevel: number;
  icon: "seat" | "stove" | "station" | "pantry" | "fridge" | "furniture" | "decor" | "counter" | "notebook";
  enabled?: boolean;
}

/**
 * Composable staff and progression skills. Values are per level, so a level 2
 * waiter with `patienceDrain: 0.06` slows patience loss by 12%.
 */
export interface SkillModifiers {
  patienceDrain?: number;
  reward?: number;
  tips?: number;
  reputation?: number;
  dishScore?: number;
  dishQuality?: number;
  cookingSpeed?: number;
  waste?: number;
  freshnessDecay?: number;
  purchaseDiscount?: number;
  /** 1 restocks low shelves each morning. */
  morningRestock?: number;
  /** Makes the skills of every employee stronger. */
  teamwork?: number;
  /** Room on top of what tables and upgrades allow. */
  seats?: number;
  stations?: number;
  /** Discount on sustainable ingredients. */
  greenDiscount?: number;
  /** Extra reputation for sustainable dishes. */
  greenReputation?: number;
  loyalty?: number;
  /** Guests who have been here before arrive more often. */
  returnRate?: number;
  /** Ingredients unlock this many levels earlier. */
  earlyUnlock?: number;
}

export interface EmployeeDefinition {
  id: string;
  name: string;
  role: string;
  description: string;
  ability: string;
  hireCost: number;
  baseSalary: number;
  maxLevel: number;
  prerequisiteLevel: number;
  accent: string;
  // Configuration fields.
  enabled?: boolean;
  skills?: SkillModifiers;
  /** Share of the hire cost charged per level of training. */
  trainingRate?: number;
  /** Days of work required per level before the next training. */
  experienceDays?: number;
  productivity?: number;
  /** Category whose dishes earn a double score bonus from this employee. */
  specialty?: string;
  shiftStart?: number;
  shiftEnd?: number;
  /** Left out, the first letter of the name stands for the employee. */
  sprite?: CustomerSpriteKey | "";
  outfit?: CharacterOutfit;
  drawing?: PixelSpriteData;
}

export interface EmployeeState {
  level: number;
  /** Days worked since the last training. Only configured games track it. */
  days?: number;
}

export interface DailyEventDefinition {
  id: string;
  title: string;
  description: string;
  hint: string;
  icon: "rain" | "sun" | "star" | "leaf" | "bell" | "fire" | "moon" | "heart" | "coin";
  accent: string;
  spawnMultiplier: number;
  patienceMultiplier: number;
  rewardMultiplier: number;
  freshnessBonus: number;
  forceArchetype?: string;
  // Configuration modifiers. Neutral when missing.
  priceMultiplier?: number;
  decayMultiplier?: number;
  tipMultiplier?: number;
  drainMultiplier?: number;
  /** Multiplies the flavors a dish picks up while the event runs. */
  flavorScale?: Partial<FlavorVector>;
  /** Ingredients and categories the market cannot sell while the event runs. */
  unavailable?: string[];
  startMinute?: number;
  endMinute?: number;
  effect?: "none" | "rain" | "snow" | "glow" | "dim";
  reward?: EventReward;
}

export interface EventReward {
  coins: number;
  reputation: number;
  ingredientId: string;
  quantity: number;
  /** Guests that must be served that day to claim the reward. */
  minServed: number;
}

/** An event as authored in a profile: the event itself plus how it is rolled. */
export interface EventDefinition extends DailyEventDefinition {
  enabled?: boolean;
  /** Relative chance inside the random pool. 0 keeps it out of the pool. */
  weight?: number;
  minLevel?: number;
  /** Days on which this event always happens. */
  days?: number[];
  durationDays?: number;
  conditions?: RuleCondition[];
}

export interface WeatherDefinition {
  id: string;
  name: string;
  description: string;
  icon: DailyEventDefinition["icon"];
  accent: string;
  enabled?: boolean;
  weight: number;
  arrivals: number;
  patience: number;
  rewards: number;
  prices: number;
  decay: number;
  eventChance: number;
  /** Ingredients and categories that are not delivered in this weather. */
  unavailable?: string[];
  effect: "none" | "rain" | "snow" | "glow" | "dim";
}

export interface SeasonDefinition {
  id: string;
  name: string;
  description: string;
  icon: DailyEventDefinition["icon"];
  accent: string;
  enabled?: boolean;
  days: number;
  /** Place in the calendar. Seasons with the same number keep their order in the list. */
  order?: number;
  /** Ingredients that are in season and discounted. */
  ingredients: string[];
  /** Price factor for in-season ingredients. */
  discount: number;
  cravings: FlavorKey[];
  arrivals: number;
  patience: number;
  decay: number;
  eventChance: number;
  /** Overrides weather weights by weather ID. */
  weather: Record<string, number>;
}

export interface ProgressionNode {
  id: string;
  name: string;
  description: string;
  cost: number;
  requires: string[];
  skills: SkillModifiers;
}

export interface ProgressionTree {
  id: string;
  name: string;
  description: string;
  icon: "star" | "people" | "leaf" | "heart";
  accent: string;
  enabled?: boolean;
  nodes: ProgressionNode[];
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: "star" | "coin" | "heart" | "flame" | "leaf" | "book" | "trophy" | "pot" | "clock" | "people" | "moon";
  check: (game: GameProgress) => boolean;
}

export type AchievementMetric =
  | "served"
  | "perfect"
  | "maxSeated"
  | "stars"
  | "level"
  | "coins"
  | "returningServed"
  | "bestCriticScore"
  | "bestSynergyCount"
  | "cleanDays"
  | "day"
  | "fastServes"
  | "mysteryGreat"
  | "discovered"
  | "greenDays";

/** Serializable form of an achievement: a measured value and a goal. */
export interface AchievementData {
  id: string;
  name: string;
  description: string;
  icon: AchievementDefinition["icon"];
  metric: AchievementMetric;
  target: number;
  enabled?: boolean;
}

// ---------------------------------------------------------------------------
// State that only exists in configured games. Story Mode saves never carry it,
// and the Story save path refuses any progress that does.
// ---------------------------------------------------------------------------

/** One day of bookkeeping. Every amount is a positive number of coins. */
export interface LedgerDay {
  day: number;
  sales: number;
  tips: number;
  otherIncome: number;
  ingredients: number;
  salaries: number;
  rent: number;
  utilities: number;
  maintenance: number;
  operating: number;
  taxes: number;
  investments: number;
  wasteCost: number;
  inventoryValue: number;
  byGuest: Record<string, number>;
  byDish: Record<string, number>;
}

export interface GuestHistory {
  spending: number;
  dishes: Record<string, number>;
  bestDish: string;
  bestScore: number;
  worstDish: string;
  worstScore: number;
  requestsMet: number;
  history: Array<{ day: number; dish: string; score: number }>;
}

export interface GoalState {
  id: string;
  done: boolean;
  failed: boolean;
  day: number | null;
}

export type RunOutcome = "playing" | "won" | "lost" | "endless";

export interface CustomProgress {
  /** Service seconds not yet consumed by a fixed simulation step. */
  carry: number;
  /** Counter behind every generated ID, so replays match exactly. */
  issued: number;
  guestsToday: number;
  /** Arrival minutes of guests waiting outside. */
  queue: number[];
  /** Guests who found no seat today. */
  turnedAway: number;
  weatherId: string | null;
  seasonId: string | null;
  seasonDay: number;
  /** Seed for events, weather, and seasons. Defaults to the game seed. */
  eventSeed: number;
  /** Events beyond the headline event, and days left for running ones. */
  extraEvents: DailyEventDefinition[];
  eventDays: Record<string, number>;
  /** Visible dynamic-difficulty adjustment, -3 (gentler) to 3 (busier). */
  pace: number;
  /** Sourcing of the ingredients cooked today. */
  impactToday: number;
  localToday: number;
  itemsToday: number;
  today: LedgerDay;
  ledger: LedgerDay[];
  totals: RunTotals;
  /** Share of its price that stored stock is still worth. */
  inventoryFactor: number;
  guests: Record<string, GuestHistory>;
  synergiesFound: string[];
  unlockedByRule: string[];
  skillPoints: number;
  skills: string[];
  lossStreak: number;
  insolvent: boolean;
  /** Highest reputation so far, so reaching zero only counts after a fall. */
  peakReputation: number;
  daysClosedEarly: number;
  ingredientsUsed: Record<string, number>;
  goals: GoalState[];
  outcome: RunOutcome;
  outcomeReason: string;
}

/** Sums over every closed day. Reports and ledger only keep the latest ones. */
export interface RunTotals {
  days: number;
  /** Sum of the daily eco scores. */
  eco: number;
  /** Days that count for the green achievements. */
  green: number;
  income: number;
  profit: number;
}

/** The serializable portion of a running game. */
export interface GameProgress {
  id: string;
  createdAt: string;
  updatedAt: string;
  chefName: string;
  restaurantName: string;
  difficulty: GameDifficulty;
  seed: number;
  day: number;
  timeMinute: number;
  coins: number;
  reputation: number;
  level: number;
  stars: number;
  inventory: Record<string, IngredientStock>;
  discovered: string[];
  customers: CustomerVisit[];
  slots: CookingSlot[];
  servedLog: ServedRecord[];
  relationships: Record<string, Relationship>;
  upgrades: Record<string, number>;
  employees: Record<string, EmployeeState>;
  achievements: string[];
  stats: LifetimeStats;
  daily: DailyStats;
  reports: DailyReport[];
  nextArrivalMinute: number;
  visitCounter: number;
  selectedCustomerId: string | null;
  selectedSlotId: string | null;
  event: DailyEventDefinition | null;
  seasonal: string[];
  pendingReport: DailyReport | null;
  /**
   * Special guests who had their visit today. Configured games list them on
   * arrival, together with every guest an event guaranteed.
   */
  dailySpecialsServed: string[];
  lastSavedAt?: string;
  version: number;
  /** Missing until the first star guest looks in. */
  stories?: StoryProgress;
  /** Present only in configured games. */
  ext?: CustomProgress;
}

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  game: GameProgress;
}

export interface MetaSummary {
  id: string;
  chefName: string;
  restaurantName: string;
  day: number;
  coins: number;
  level: number;
  stars: number;
  savedAt: string;
}

export interface NewGameOptions {
  chefName: string;
  restaurantName: string;
  difficulty: GameDifficulty;
  seed?: number;
}

export interface CustomGameOptions {
  chefName: string;
  restaurantName: string;
  seed: number;
  /** Separate seed for events, weather, and requests. Defaults to `seed`. */
  eventSeed?: number;
}

export interface SettingsState {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  gameSpeed: GameSpeed;
  reducedMotion: boolean;
  colorBlindLabels: boolean;
  uiScale: number;
  fullscreen: boolean;
  autoSave: boolean;
  cloudSync: boolean;
  gameplayDifficulty: GameDifficulty;
  showFlavorNumbers: boolean;
  /** Star guests in Story Mode. Configured games decide by their own rules. */
  storyScenes: boolean;
  language: Language;
}

export interface CustomerSpawnContext {
  level: number;
  day: number;
  activeArchetypes: string[];
  servedSpecialsToday: string[];
  /** Guests an event insists on. The first one who can come does. */
  forcedArchetypes?: string[];
  returning: boolean;
  /** Visits per archetype, for return-rate settings. */
  relationships?: Record<string, Relationship>;
  /** Guests unlocked early by a configured rule. */
  unlockedByRule?: string[];
  /** How much more often guests who have been here before arrive, thanks to skills. */
  returnRate?: number;
}

export interface RecipeItemInput {
  ingredientId: string;
  quantity: number;
  freshness: number;
}

export interface EvaluationContext {
  archetype: CustomerArchetype;
  target: FlavorTarget;
  patienceRemaining: number;
  patienceMax: number;
  loyalty: number;
  event: DailyEventDefinition | null;
  notebookLevel: number;
  difficultyTolerance: number;
  staffBonus: number;
  /** World state for configured rules. Absent in the official game. */
  world?: DishWorld;
  request?: string;
}

/**
 * Everything outside the pot that can influence a dish in a configured game.
 * Plain values only, so the flavor engine stays a pure function of its inputs.
 */
export interface DishWorld {
  day: number;
  minute: number;
  level: number;
  reputation: number;
  stars: number;
  coins: number;
  served: number;
  waste: number;
  eventIds: string[];
  weatherId: string;
  seasonId: string;
  flavorScale?: Partial<FlavorVector>;
  /** Quality added by staff and skills. */
  quality?: number;
}

export interface RewardContext {
  archetype: CustomerArchetype;
  event: DailyEventDefinition | null;
  rewardMultiplier: number;
  difficultyReward: number;
  patienceRemaining: number;
  patienceMax: number;
  seasonalIngredientIds?: string[];
  /** Combined event, weather, season, and staff modifiers for configured games. */
  modifiers?: { rewards: number; tips: number };
  loyalty?: number;
  /** Ingredient the guest asked for. */
  request?: string;
}
