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

export type IngredientCategory =
  | "seafood"
  | "meat"
  | "vegetables"
  | "fruits"
  | "herbs"
  | "spices"
  | "sauces"
  | "dairy"
  | "sweeteners"
  | "grains";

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
  | "butter";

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
export type GameSpeed = 1 | 1.5 | 2 | 3;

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
  | "chef";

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
}

export interface SynergyRule {
  id: string;
  ingredients: [string, string];
  bonus: Partial<FlavorVector>;
  label: string;
  description: string;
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
}

export interface EmployeeState {
  level: number;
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
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: "star" | "coin" | "heart" | "flame" | "leaf" | "book" | "trophy" | "pot" | "clock" | "people" | "moon";
  check: (game: GameProgress) => boolean;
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
  dailySpecialsServed: string[];
  lastSavedAt?: string;
  version: number;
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
  language: Language;
}

export interface CustomerSpawnContext {
  level: number;
  day: number;
  activeArchetypes: string[];
  servedSpecialsToday: string[];
  forcedArchetype?: string;
  returning: boolean;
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
}

export interface RewardContext {
  archetype: CustomerArchetype;
  event: DailyEventDefinition | null;
  rewardMultiplier: number;
  difficultyReward: number;
  patienceRemaining: number;
  patienceMax: number;
  seasonalIngredientIds?: string[];
}