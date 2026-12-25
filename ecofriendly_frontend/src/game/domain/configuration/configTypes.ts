/**
 * Shapes shared by configuration profiles, saved runs, scenarios, and content
 * packages. A RulesetSnapshot is plain JSON; a Ruleset is the same data
 * compiled into the lookups the engine reads.
 */
import type {
  AchievementData,
  AchievementDefinition,
  CategoryDefinition,
  CustomerArchetype,
  DeclarativeRule,
  EmployeeDefinition,
  EventDefinition,
  FlavorKey,
  FlavorSettings,
  Ingredient,
  ProgressionNode,
  ProgressionTree,
  SeasonDefinition,
  SynergyRule,
  TraitDefinition,
  UpgradeDefinition,
  WeatherDefinition,
} from "../types";
import type { Language } from "../../i18n";
import type { RulesetParams, ThemeId } from "./paramRegistry";

export interface IngredientCollection {
  id: string;
  name: string;
  description: string;
  ingredients: string[];
}

export interface StartingState {
  stock: Array<{ ingredientId: string; quantity: number }>;
  upgrades: Record<string, number>;
  staff: Record<string, number>;
}

export type LocaleTable = Partial<Record<Language, Record<string, string>>>;

export interface RulesetContent {
  flavors: FlavorSettings[];
  categories: CategoryDefinition[];
  ingredients: Ingredient[];
  collections: IngredientCollection[];
  customers: CustomerArchetype[];
  traits: TraitDefinition[];
  synergies: SynergyRule[];
  conflicts: DeclarativeRule[];
  events: EventDefinition[];
  upgrades: UpgradeDefinition[];
  employees: EmployeeDefinition[];
  achievements: AchievementData[];
  weather: WeatherDefinition[];
  seasons: SeasonDefinition[];
  trees: ProgressionTree[];
  rules: DeclarativeRule[];
  start: StartingState;
  locales: LocaleTable;
}

export interface RulesetSnapshot {
  params: RulesetParams;
  content: RulesetContent;
}

/** One flavor dimension with its display text already resolved. */
export interface ResolvedFlavor extends FlavorSettings {
  /** True when the label differs from the official one. */
  renamed: boolean;
  short: string;
  dark: string;
  noun: string;
  tip: string;
}

export interface ResolvedAchievement extends AchievementDefinition {
  metric: AchievementData["metric"];
  target: number;
  /** True when the goal differs from what the official description says. */
  adjusted: boolean;
}

export interface LevelInfo {
  level: number;
  title: string;
  reputation: number;
}

/**
 * Compiled rules. Lists hold only enabled entries; the byId lookups also keep
 * disabled ones so a save that mentions retired content still resolves.
 */
export interface Ruleset {
  official: boolean;
  snapshot: RulesetSnapshot;
  /** Translate authored text: the content's own locale table first, then the game's. */
  text: (source: string) => string;
  params: RulesetParams;
  flavors: Record<FlavorKey, ResolvedFlavor>;
  /** Enabled flavors in canonical order. */
  flavorOrder: FlavorKey[];
  /** The enabled flavors that the interface shows. */
  visibleFlavors: FlavorKey[];
  categories: CategoryDefinition[];
  categoryByKey: Record<string, CategoryDefinition>;
  ingredients: Ingredient[];
  ingredientById: Record<string, Ingredient>;
  collections: IngredientCollection[];
  customers: CustomerArchetype[];
  customerById: Record<string, CustomerArchetype>;
  /** Guest categories as authored. Rules compare these, because `customerById` holds translations. */
  guestCategories: Record<string, string>;
  traitById: Record<string, TraitDefinition>;
  synergies: SynergyRule[];
  conflicts: DeclarativeRule[];
  events: EventDefinition[];
  eventById: Record<string, EventDefinition>;
  upgrades: UpgradeDefinition[];
  upgradeById: Record<string, UpgradeDefinition>;
  employees: EmployeeDefinition[];
  employeeById: Record<string, EmployeeDefinition>;
  achievements: ResolvedAchievement[];
  achievementById: Record<string, ResolvedAchievement>;
  weather: WeatherDefinition[];
  weatherById: Record<string, WeatherDefinition>;
  seasons: SeasonDefinition[];
  seasonById: Record<string, SeasonDefinition>;
  trees: ProgressionTree[];
  nodeById: Record<string, ProgressionNode & { treeId: string }>;
  rules: DeclarativeRule[];
  levels: LevelInfo[];
  starThresholds: number[];
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

export type ProfileKind = "official" | "custom" | "community";

/** Version of the profile format, not of the game. */
export const CONFIG_SCHEMA_VERSION = 1;
/** Must match package.json; a test keeps them in step. */
export const GAME_VERSION = "1.0.0";

export interface ProfileMeta {
  id: string;
  name: string;
  description: string;
  kind: ProfileKind;
  author: string;
  schemaVersion: number;
  gameVersion: string;
  createdAt: string;
  updatedAt: string;
  parentId: string | null;
  checksum: string;
}

export interface ConfigurationProfile extends ProfileMeta {
  ruleset: RulesetSnapshot;
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

export type ObjectiveType =
  | "earn"
  | "reputation"
  | "stars"
  | "serve"
  | "satisfaction"
  | "perfect"
  | "eco"
  | "survive"
  | "margin"
  | "guest"
  | "ingredient"
  | "noClosures";

export interface ScenarioObjective {
  id: string;
  type: ObjectiveType;
  target: number;
  /** Last day on which the goal still counts. 0 means no limit. */
  byDay: number;
  /** Guest or ingredient ID for the types that need one. */
  subject: string;
}

export type FailureType =
  | "bankruptcy"
  | "reputation"
  | "losses"
  | "lostGuests"
  | "waste"
  | "days";

export interface ScenarioFailure {
  id: string;
  type: FailureType;
  value: number;
}

export type SeedMode = "random" | "fixed" | "daily";

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  thumbnail: { theme: ThemeId; accent: string; icon: string };
  /** Template or preset the rules started from, which "reset" goes back to. */
  parentId: string | null;
  schemaVersion: number;
  gameVersion: string;
  createdAt: string;
  updatedAt: string;
  checksum: string;
  ruleset: RulesetSnapshot;
  objectives: ScenarioObjective[];
  /** "all" needs every objective, "any" needs one. */
  winMode: "all" | "any";
  failures: ScenarioFailure[];
  seedMode: SeedMode;
  seed: number;
  eventSeed: number;
}

// ---------------------------------------------------------------------------
// Runs: everything a configured save needs besides the progress itself.
// ---------------------------------------------------------------------------

export interface GameRun {
  slotId: string;
  name: string;
  kind: "profile" | "scenario";
  profileId: string;
  profileName: string;
  /** Rules frozen when the run started. Later profile edits do not touch it. */
  snapshot: RulesetSnapshot;
  checksum: string;
  seedMode: SeedMode;
  objectives: ScenarioObjective[];
  winMode: "all" | "any";
  failures: ScenarioFailure[];
  packages: Array<{ id: string; name: string; version: string }>;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------

export interface ConfigIssue {
  severity: "error" | "warning";
  /** Where to fix it: a parameter path, or "content/<list>/<id>/<field>". */
  path: string;
  message: string;
}
