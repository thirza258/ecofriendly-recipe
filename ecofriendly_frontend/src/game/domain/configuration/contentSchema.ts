/**
 * Field definitions for everything a player can author.
 *
 * One table drives three things: the Studio forms, range checks, and the
 * whitelist used when reading imported JSON. A field that is not listed here
 * cannot enter a profile.
 */
import type {
  AchievementData,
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
  RuleTrigger,
  SeasonDefinition,
  SynergyRule,
  TraitDefinition,
  UpgradeDefinition,
  WeatherDefinition,
} from "../types";
import { UPGRADE_DATA } from "../content/upgradeData";
import { FLAVOR_ORDER } from "../flavors";
import type { IngredientCollection, RulesetContent } from "./configTypes";
import type { ConfigLevel, ParamUnit } from "./paramRegistry";
import type { RefKind } from "./ruleEngine";

interface FieldMeta {
  label: string;
  help?: string;
  group?: string;
  level?: ConfigLevel;
  /** Optional fields may be left out; the engine then uses the neutral value. */
  optional?: boolean;
  /** For optional fields that follow another setting while left out: which one. */
  inherited?: string;
}

export type FieldSpec =
  /** `only` lists the IDs the engine knows, for lists that cannot grow. */
  | { kind: "id"; only?: readonly string[] }
  | { kind: "number"; default: number; min: number; max: number; step: number; unit: ParamUnit }
  | { kind: "toggle"; default: boolean }
  | { kind: "choice"; default: string | number; options: Array<{ value: string | number; label: string }> }
  | { kind: "text"; default: string; max: number; multiline?: boolean; allowEmpty?: boolean }
  | { kind: "color"; default: string; allowEmpty?: boolean }
  | { kind: "palette" }
  /** Six flavor values; every key present. */
  | { kind: "flavors"; min: number; max: number }
  /** Any subset of the six flavors. */
  | { kind: "someFlavors"; min: number; max: number; step: number; neutral: number }
  | { kind: "flavorKey"; default: FlavorKey }
  | { kind: "flavorList"; max: number }
  | { kind: "ref"; ref: RefKind; allowEmpty: boolean }
  | { kind: "refs"; ref: RefKind | "ingredientOrCategory" | "node"; min: number; max: number }
  | { kind: "tags"; max: number }
  | { kind: "days"; max: number }
  | { kind: "sprite"; format: SpriteFormat }
  | { kind: "reactions" }
  | { kind: "ranges" }
  | { kind: "conditions"; trigger: RuleTrigger | "rule" }
  | { kind: "effects"; trigger: RuleTrigger | "rule" }
  | { kind: "skills" }
  | { kind: "weatherWeights" }
  | { kind: "outfit" }
  | { kind: "eventReward" }
  | { kind: "nodes" };

/** Size and palette letters of the two kinds of drawings. "." is transparent. */
export const SPRITE_FORMATS = {
  icon: { width: 16, height: 16, keys: "mldagwo" },
  person: { width: 16, height: 20, keys: "sShHcCagmkwdo" },
} as const;
export type SpriteFormat = keyof typeof SPRITE_FORMATS;

export type FieldDefinition = FieldMeta & FieldSpec;

export interface ContentTypeDefinition<T = Record<string, unknown>> {
  list: ContentListKey;
  /** Field that identifies an entry. Flavors and categories use "key". */
  idField: "id" | "key";
  singular: string;
  plural: string;
  idPrefix: string;
  /** Technical ceiling per profile. */
  max: number;
  /** Official entries that must stay present, because code refers to them. */
  fixed?: boolean;
  fields: { [K in keyof T]-?: FieldDefinition };
}

export type ContentListKey = Exclude<keyof RulesetContent, "start" | "locales">;

const number = (
  value: number,
  min: number,
  max: number,
  step: number,
  unit: ParamUnit,
  meta: FieldMeta,
): FieldDefinition => ({ kind: "number", default: value, min, max, step, unit, ...meta });
const factor = (min: number, max: number, meta: FieldMeta) => number(1, min, max, 0.05, "factor", meta);
const toggle = (value: boolean, meta: FieldMeta): FieldDefinition => ({ kind: "toggle", default: value, ...meta });
const text = (max: number, meta: FieldMeta, extra: { multiline?: boolean; allowEmpty?: boolean } = {}): FieldDefinition => ({
  kind: "text",
  default: "",
  max,
  ...extra,
  ...meta,
});
const color = (value: string, meta: FieldMeta): FieldDefinition => ({ kind: "color", default: value, ...meta });
function choice<T extends string | number>(value: T, options: ReadonlyArray<readonly [T, string]>, meta: FieldMeta): FieldDefinition {
  return { kind: "choice", default: value, options: options.map(([key, label]) => ({ value: key, label })), ...meta };
}

const ID = { kind: "id", label: "ID", help: "Permanent. Saves and packages use it.", group: "Identity" } as const satisfies FieldDefinition;
const ENABLED = toggle(true, { label: "Enabled", help: "Turn off to keep the entry without using it.", group: "Identity", optional: true });

export const EVENT_ICONS = [
  ["rain", "Rain"],
  ["sun", "Sun"],
  ["star", "Star"],
  ["leaf", "Leaf"],
  ["bell", "Bell"],
  ["fire", "Fire"],
  ["moon", "Moon"],
  ["heart", "Heart"],
  ["coin", "Coin"],
] as const;

export const SCENE_EFFECTS = [
  ["none", "None"],
  ["rain", "Rain"],
  ["snow", "Snow"],
  ["glow", "Warm glow"],
  ["dim", "Dim light"],
] as const;

const RARITIES = [
  ["common", "Common"],
  ["uncommon", "Uncommon"],
  ["rare", "Rare"],
] as const;

const TIERS = [
  ["beginner", "Beginner"],
  ["intermediate", "Intermediate"],
  ["advanced", "Advanced"],
] as const;

export const INGREDIENT_SHAPES = [
  "fish", "shrimp", "chili", "crystal", "citrus", "tomato", "mushroom", "leaf", "bottle", "jar",
  "cheese", "grain", "steak", "fruit", "root", "truffle", "flower", "chocolate", "drumstick", "butter",
  "egg", "carrot", "potato", "corn", "banana", "apple", "strawberry", "noodles", "bacon", "avocado",
  "eggplant", "crab", "squid", "peanut", "bean", "star", "roe", "urchin", "sheet", "herb",
  "stick", "block", "beans",
] as const;

export const CUSTOMER_SPRITES = [
  ["grandma", "Grandma"],
  ["student", "Student"],
  ["critic", "Critic"],
  ["traveler", "Traveler"],
  ["sweet", "Sweet tooth"],
  ["spice", "Spice fan"],
  ["mystery", "Mystery guest"],
  ["blogger", "Blogger"],
  ["collector", "Collector"],
  ["chef", "Chef"],
  ["fisher", "Fisherman"],
  ["nurse", "Nurse"],
  ["postal", "Mail carrier"],
  ["kid", "Child"],
  ["farmer", "Farmer"],
  ["dancer", "Dancer"],
  ["professor", "Professor"],
  ["surfer", "Surfer"],
  ["librarian", "Librarian"],
  ["courier", "Bike courier"],
  ["auntie", "Auntie"],
  ["painter", "Painter"],
  ["coach", "Coach"],
  ["gamer", "Gamer"],
  ["monk", "Monk"],
  ["astronomer", "Stargazer"],
  ["rocker", "Rocker"],
  ["florist", "Florist"],
  ["detective", "Detective"],
  ["pilot", "Pilot"],
  ["banker", "Banker"],
  ["diva", "Diva"],
  ["witch", "Witch"],
  ["sommelier", "Sommelier"],
  ["robot", "Robot"],
  ["royal", "Prince"],
] as const;

const PERSON_DRAWING = {
  kind: "sprite",
  format: "person",
  label: "Pixel sprite",
  help: "Optional 16×20 drawing that replaces the character. The outfit still applies.",
  group: "Appearance",
  optional: true,
} as const satisfies FieldDefinition;

export const ACCESSORIES = [
  ["none", "None"],
  ["cap", "Cap"],
  ["glasses", "Glasses"],
  ["scarf", "Scarf"],
  ["flower", "Flower"],
  ["crown", "Crown"],
] as const;

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Skills shared by employees and skill paths. */
export const SKILL_FIELDS = {
  patienceDrain: number(0, 0, 0.5, 0.01, "percent", { label: "Slower patience loss", help: "Share by which guests lose patience more slowly, per level." }),
  reward: number(0, 0, 1, 0.01, "percent", { label: "Higher pay", help: "Extra pay per dish, per level." }),
  tips: number(0, 0, 1, 0.01, "percent", { label: "Better tips", help: "Extra tips, per level." }),
  reputation: number(0, 0, 1, 0.01, "percent", { label: "More reputation", help: "Extra reputation gains, per level." }),
  dishScore: number(0, 0, 15, 0.5, "points", { label: "Dish score", help: "Points added to every dish, per level." }),
  dishQuality: number(0, 0, 0.3, 0.01, "percent", { label: "Dish quality", help: "Quality added to every dish, per level." }),
  cookingSpeed: number(0, 0, 1, 0.01, "percent", { label: "Cooking speed", help: "Extra cooking speed, per level." }),
  waste: number(0, 0, 1, 0.01, "percent", { label: "Less waste", help: "Share of waste avoided, per level." }),
  freshnessDecay: number(0, 0, 0.5, 0.01, "percent", { label: "Slower spoilage", help: "Share of overnight freshness loss prevented, per level." }),
  purchaseDiscount: number(0, 0, 0.3, 0.01, "percent", { label: "Purchase discount", help: "Discount on market prices, per level." }),
  morningRestock: number(0, 0, 1, 1, "count", { label: "Morning restock", help: "Set to 1 to restock low shelves every morning." }),
  teamwork: number(0, 0, 1, 0.01, "percent", { label: "Staff efficiency", help: "Makes all other skills of your employees stronger, per level." }),
  seats: number(0, 0, 4, 1, "count", { label: "More seats", help: "Seats added on top of the seat ceiling, per level." }),
  stations: number(0, 0, 2, 1, "count", { label: "More stations", help: "Cooking stations added on top of the station ceiling, per level." }),
  greenDiscount: number(0, 0, 0.3, 0.01, "percent", { label: "Sustainable sourcing", help: "Discount on sustainable ingredients, per level." }),
  greenReputation: number(0, 0, 1, 0.01, "percent", { label: "Eco reputation", help: "Extra reputation for dishes with enough sustainable ingredients, per level." }),
  loyalty: number(0, 0, 1, 0.01, "percent", { label: "Loyalty growth", help: "Share by which loyalty grows faster, per level." }),
  returnRate: number(0, 0, 1, 0.01, "percent", { label: "Returning guests", help: "Share by which guests who know the restaurant arrive more often, per level." }),
  earlyUnlock: number(0, 0, 3, 1, "count", { label: "Earlier ingredients", help: "Ingredients unlock this many restaurant levels earlier, per level." }),
} as const;

const define = <T>(definition: ContentTypeDefinition<T>) => definition;

const flavorFields = define<FlavorSettings>({
  list: "flavors",
  idField: "key",
  singular: "Flavor",
  plural: "Flavor dimensions",
  idPrefix: "flavor",
  max: 6,
  fixed: true,
  fields: {
    key: { ...ID, only: FLAVOR_ORDER },
    label: text(24, { label: "Display name", group: "Display" }),
    description: text(240, { label: "Description", group: "Display" }, { multiline: true }),
    color: color("#a5d8ef", { label: "Color", group: "Display" }),
    icon: choice("salty", (["salty", "sweet", "sour", "spicy", "bitter", "umami"] as const).map((key) => [key, capitalize(key)] as const), {
      label: "Icon",
      group: "Display",
    }),
    category: text(24, { label: "Category", help: "Groups flavors in the guide.", group: "Display" }, { allowEmpty: true }),
    visible: toggle(true, { label: "Shown in the interface", help: "Hidden flavors still count toward the score.", group: "Display" }),
    enabled: toggle(true, { label: "Enabled", help: "A disabled flavor is ignored in dishes, cravings, and scores.", group: "Behavior" }),
    importance: factor(0, 5, { label: "Scoring importance", help: "Multiplies this flavor's weight in every score.", group: "Behavior" }),
    min: number(0, 0, 4, 1, "points", { label: "Minimum value", group: "Behavior", level: "expert" }),
    max: number(5, 1, 5, 1, "points", { label: "Maximum value", group: "Behavior", level: "expert" }),
    base: number(0, 0, 4, 0.5, "points", { label: "Default value", help: "Every dish starts with this much of the flavor.", group: "Behavior", level: "expert" }),
  },
});

const categoryFields = define<CategoryDefinition>({
  list: "categories",
  idField: "key",
  singular: "Category",
  plural: "Categories",
  idPrefix: "category",
  max: 60,
  fields: {
    key: ID,
    label: text(24, { label: "Name", group: "Identity" }),
    description: text(240, { label: "Description", group: "Identity", optional: true }, { multiline: true, allowEmpty: true }),
    icon: choice("leaf", INGREDIENT_SHAPES.map((shape) => [shape, capitalize(shape)] as const), { label: "Icon", group: "Identity" }),
    color: color("#8fbf7f", { label: "Color", group: "Identity" }),
    storage: choice("pantry", [["pantry", "Dry pantry"], ["cold", "Cold storage"]], { label: "Storage", help: "Which capacity these ingredients use.", group: "Storage", optional: true }),
    decay: number(3, 0, 50, 0.5, "points", { label: "Nightly freshness loss", group: "Storage", optional: true }),
    market: toggle(true, { label: "Sold at the market", group: "Storage", optional: true }),
  },
});

const ingredientFields = define<Ingredient>({
  list: "ingredients",
  idField: "id",
  singular: "Ingredient",
  plural: "Ingredients",
  idPrefix: "ingredient",
  max: 400,
  fields: {
    id: ID,
    name: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(280, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    note: text(200, { label: "Cooking note", group: "Identity" }, { allowEmpty: true }),
    category: { kind: "ref", ref: "category", allowEmpty: false, label: "Category", group: "Identity" },
    rarity: choice<number>(1, [[1, "Common"], [2, "Uncommon"], [3, "Rare"]], { label: "Rarity", group: "Identity" }),
    unlockLevel: number(1, 1, 8, 1, "count", { label: "Unlock level", group: "Identity" }),
    tags: { kind: "tags", max: 10, label: "Tags", help: "Searchable words that rules can also check.", group: "Identity", optional: true },
    origin: text(40, { label: "Origin", group: "Identity", optional: true }, { allowEmpty: true }),
    seasons: { kind: "refs", ref: "season", min: 0, max: 24, label: "Available in seasons", help: "Leave empty for all year. Only matters when seasons are on.", group: "Identity", optional: true },
    shape: choice("leaf", INGREDIENT_SHAPES.map((shape) => [shape, capitalize(shape)] as const), { label: "Icon shape", group: "Appearance" }),
    colors: { kind: "palette", label: "Colors", help: "Main, light, dark, and accent.", group: "Appearance" },
    sprite: { kind: "sprite", format: "icon", label: "Pixel sprite", help: "Optional 16×16 drawing that replaces the icon shape.", group: "Appearance", optional: true },
    flavors: { kind: "flavors", min: 0, max: 5, label: "Flavors", group: "Flavor" },
    intensity: factor(0.1, 3, { label: "Intensity", help: "Multiplies everything this ingredient contributes.", group: "Flavor", optional: true }),
    cost: number(5, 1, 1000, 1, "coins", { label: "Purchase price", group: "Economy" }),
    sellPrice: number(0, 0, 1000, 1, "coins", { label: "Resale price", help: "0 uses the market resale rate. You never get back more than you paid.", group: "Economy", optional: true }),
    rewardBonus: number(0, 0, 500, 1, "coins", { label: "Reward bonus", help: "Coins added to the price of any dish that uses it.", group: "Economy", optional: true }),
    rarityMultiplier: factor(0, 10, { label: "Rarity pay", help: "Multiplies the pay this ingredient's rarity adds.", group: "Economy", optional: true }),
    stockCap: number(0, 0, 500, 1, "count", { label: "Stock limit", help: "0 uses the pantry limit.", group: "Economy", optional: true }),
    bulkDiscount: toggle(true, { label: "Bulk discounts", group: "Economy", optional: true }),
    initialFreshness: number(100, 1, 100, 1, "points", { label: "Freshness when bought", group: "Freshness", optional: true }),
    maxFreshness: number(100, 1, 100, 1, "points", { label: "Highest freshness", group: "Freshness", optional: true }),
    decayRate: number(3, 0, 100, 0.5, "points", { label: "Nightly freshness loss", group: "Freshness", optional: true, inherited: "Same as the category" }),
    spoilAt: number(0, 0, 100, 1, "points", { label: "Spoils at", help: "At or below this freshness the spoilage effect applies.", group: "Freshness", optional: true }),
    spoilEffect: choice("none", [["none", "Nothing"], ["sour", "Turns the dish sour"], ["bitter", "Turns the dish bitter"], ["quality", "Lowers dish quality"], ["discard", "Thrown away overnight"]], { label: "Spoilage effect", group: "Freshness", optional: true }),
    refrigerated: toggle(true, { label: "Benefits from refrigeration", help: "The refrigerator upgrade slows its decay.", group: "Freshness", optional: true }),
    storage: choice("pantry", [["pantry", "Dry pantry"], ["cold", "Cold storage"]], { label: "Storage", group: "Freshness", optional: true, inherited: "Same as the category" }),
    sustainable: toggle(false, { label: "Sustainable", group: "Sustainability" }),
    local: toggle(false, { label: "Locally sourced", group: "Sustainability", optional: true }),
    impact: number(0, 0, 10, 0.5, "points", { label: "Environmental impact", help: "0 is best. Lowers the daily eco score.", group: "Sustainability", optional: true }),
    wasteClass: choice("standard", [["standard", "Standard"], ["compost", "Compostable (counts half)"], ["landfill", "Landfill (counts one and a half)"]], { label: "Food waste class", group: "Sustainability", optional: true }),
    cookTime: factor(0.1, 5, { label: "Cooking time", help: "Averaged over the ingredients in a dish.", group: "Cooking properties", optional: true }),
    quality: number(0, -0.3, 0.3, 0.01, "percent", { label: "Quality modifier", group: "Cooking properties", optional: true }),
    texture: text(20, { label: "Texture", help: "For example crisp, creamy, or chewy.", group: "Cooking properties", optional: true }, { allowEmpty: true }),
    avoidWith: { kind: "refs", ref: "ingredientOrCategory", min: 0, max: 20, label: "Clashes with", help: "Ingredients or categories that lower quality in the same dish.", group: "Cooking properties", optional: true },
    cookingEffect: choice("none", [["none", "None"], ["mellow", "Mellow: softens the strongest flavor"], ["brighten", "Brighten: lifts the weakest flavor present"], ["deepen", "Deepen: adds umami"]], { label: "Special effect", group: "Cooking properties", optional: true }),
  },
});

const collectionFields = define<IngredientCollection>({
  list: "collections",
  idField: "id",
  singular: "Collection",
  plural: "Collections",
  idPrefix: "collection",
  max: 40,
  fields: {
    id: ID,
    name: text(40, { label: "Name", group: "Identity" }),
    description: text(240, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    ingredients: { kind: "refs", ref: "ingredient", min: 0, max: 200, label: "Ingredients", group: "Identity" },
  },
});

const customerFields = define<CustomerArchetype>({
  list: "customers",
  idField: "id",
  singular: "Guest",
  plural: "Guests",
  idPrefix: "guest",
  max: 120,
  fields: {
    id: ID,
    name: text(30, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    title: text(40, { label: "Title", group: "Identity" }),
    description: text(280, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    category: text(24, { label: "Category", help: "Shown in the guest list and usable in rules, for example Regulars.", group: "Identity", optional: true }, { allowEmpty: true }),
    unlockLevel: number(1, 1, 8, 1, "count", { label: "Unlock level", group: "Identity" }),
    rarity: choice("common", RARITIES, { label: "Rarity", help: "Uncommon guests arrive half as often, rare ones a fifth.", group: "Identity", optional: true }),
    special: toggle(false, { label: "Special guest", help: "Visits at most once a day and gives extra reputation.", group: "Identity" }),
    sprite: choice("student", CUSTOMER_SPRITES, { label: "Character", group: "Appearance" }),
    accent: color("#8fbf7f", { label: "Accent color", group: "Appearance" }),
    outfit: { kind: "outfit", label: "Outfit", help: "Clothing color and accessory.", group: "Appearance", optional: true },
    drawing: PERSON_DRAWING,
    patience: number(90, 10, 600, 5, "seconds", { label: "Patience", group: "Behavior" }),
    drain: factor(0, 5, { label: "Patience loss", help: "Higher loses patience faster.", group: "Behavior", optional: true }),
    arrivalWeight: factor(0, 10, { label: "Arrival chance", help: "Relative to other guests.", group: "Behavior", optional: true }),
    budget: number(0, 0, 10_000, 5, "coins", { label: "Spending limit", help: "Most coins they pay for one dish. 0 means no limit.", group: "Behavior", optional: true }),
    tipMultiplier: number(1, 0, 5, 0.05, "factor", { label: "Generosity", help: "Multiplies what they pay.", group: "Behavior" }),
    difficulty: choice("beginner", TIERS, { label: "Difficulty", group: "Behavior" }),
    returnRate: factor(0, 10, { label: "Return chance", help: "Multiplies their arrival chance after a first visit.", group: "Behavior", optional: true }),
    loyaltyGrowth: factor(0, 5, { label: "Loyalty growth", group: "Behavior", optional: true }),
    loyaltyDecay: number(0, 0, 5, 0.1, "count", { label: "Loyalty lost per day", group: "Behavior", optional: true }),
    traits: { kind: "refs", ref: "trait", min: 0, max: 5, label: "Traits", help: "Traits combine.", group: "Traits", optional: true },
    signature: { kind: "refs", ref: "ingredient", min: 0, max: 8, label: "Signature ingredients", help: "Used by the Ingredient specialist trait.", group: "Traits", optional: true },
    favorites: { kind: "flavorList", max: 6, label: "Favorite flavors", group: "Taste" },
    disliked: { kind: "flavorList", max: 5, label: "Disliked flavors", group: "Taste" },
    strictAvoid: toggle(false, { label: "Strict about dislikes", help: "Doubles the importance of avoiding disliked flavors.", group: "Taste", optional: true }),
    tolerance: number(0, -25, 25, 1, "points", { label: "Tolerance", help: "Points added to every score from this guest.", group: "Taste" }),
    focusCount: number(0, 0, 5, 1, "count", { label: "Focus flavors", help: "0 follows their difficulty.", group: "Taste", optional: true }),
    targetDifficulty: choice("beginner", TIERS, { label: "Craving difficulty", help: "How complex their cravings are.", group: "Taste", optional: true, inherited: "Same as their difficulty" }),
    ranges: { kind: "ranges", label: "Fixed flavor ranges", help: "Always ask for these amounts when they focus on the flavor.", group: "Taste", level: "expert", optional: true },
    weights: { kind: "someFlavors", min: 0, max: 5, step: 0.1, neutral: 1, label: "Flavor weights", help: "Multiplies how much each flavor matters to them.", group: "Taste", level: "expert", optional: true },
    dialogue: choice("default", [["default", "Natural"], ["riddle", "Riddles"], ["blunt", "Blunt"], ["poetic", "Poetic"], ["formal", "Formal"]], { label: "Dialogue style", group: "Dialogue", optional: true }),
    quote: text(160, { label: "Quote", group: "Dialogue" }, { allowEmpty: true }),
    reactions: { kind: "reactions", label: "Reactions", help: "Up to five lines for each grade.", group: "Dialogue" },
    customDialogue: toggle(false, { label: "Use these lines in every language", help: "Otherwise other languages use the built-in translated reactions.", group: "Dialogue", optional: true }),
  },
});

const traitFields = define<TraitDefinition>({
  list: "traits",
  idField: "id",
  singular: "Trait",
  plural: "Traits",
  idPrefix: "trait",
  max: 60,
  fields: {
    id: ID,
    name: text(30, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    patience: factor(0.1, 5, { label: "Patience", group: "Effects", optional: true }),
    tip: factor(0, 5, { label: "Tips", group: "Effects", optional: true }),
    spending: factor(0.1, 5, { label: "Spending", group: "Effects", optional: true }),
    tolerance: number(0, -25, 25, 1, "points", { label: "Tolerance", group: "Effects", optional: true }),
    reputation: factor(0, 5, { label: "Reputation impact", help: "Multiplies gains and losses.", group: "Effects", optional: true }),
    loyalty: factor(0, 5, { label: "Loyalty growth", group: "Effects", optional: true }),
    returnRate: factor(0, 10, { label: "Return chance", group: "Effects", optional: true }),
    varietyBonus: number(0, 0, 25, 1, "points", { label: "Variety bonus", help: "Score for dishes with four or more ingredients.", group: "Effects", optional: true }),
    ecoBonus: number(0, 0, 25, 1, "points", { label: "Sustainable dish bonus", group: "Effects", optional: true }),
    ecoPenalty: number(0, 0, 25, 1, "points", { label: "Unsustainable dish penalty", help: "Points lost when nothing in the dish is sustainable.", group: "Effects", optional: true }),
    signatureBonus: number(0, 0, 25, 1, "points", { label: "Signature ingredient bonus", group: "Effects", optional: true }),
    perfectPay: factor(1, 5, { label: "Pay for perfection", help: "Multiplies pay for a perfect dish.", group: "Effects", optional: true }),
    hidesCraving: toggle(false, { label: "Hides the craving", help: "The flavor chips stay hidden, so only the riddle helps.", group: "Effects", optional: true }),
  },
});

const synergyFields = define<SynergyRule>({
  list: "synergies",
  idField: "id",
  singular: "Synergy",
  plural: "Synergies",
  idPrefix: "synergy",
  max: 400,
  fields: {
    id: ID,
    label: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    rarity: choice("common", RARITIES, { label: "Rarity", group: "Identity", optional: true }),
    ingredients: { kind: "refs", ref: "ingredient", min: 2, max: 6, label: "Ingredients", help: "All of them must be in the dish.", group: "Pairing" },
    bonus: { kind: "someFlavors", min: -5, max: 5, step: 1, neutral: 0, label: "Flavor changes", help: "Negative values are penalties.", group: "Pairing" },
    stacks: number(1, 1, 6, 1, "count", { label: "Repeats", help: "1 fires once per dish. Higher values repeat with larger quantities.", group: "Rules", optional: true }),
    priority: number(0, -100, 100, 1, "count", { label: "Priority", help: "Higher fires first and survives the pairing limit.", group: "Rules", optional: true }),
    hidden: toggle(false, { label: "Secret until discovered", help: "The guide hides it until a dish triggers it.", group: "Rules", optional: true }),
    minLevel: number(1, 1, 8, 1, "count", { label: "Works from level", group: "Rules", optional: true }),
    conditions: { kind: "conditions", trigger: "dish", label: "Extra conditions", group: "Rules", optional: true },
  },
});

/** What the market cannot sell for a while. */
const shortage = (group: string): FieldDefinition => ({
  kind: "refs",
  ref: "ingredientOrCategory",
  min: 0,
  max: 40,
  label: "Not delivered",
  help: "The market does not sell these ingredients and categories as long as this lasts. Stock on the shelves stays.",
  group,
  optional: true,
});

const ruleShape = (list: "conflicts" | "rules", singular: string, plural: string, prefix: string) =>
  define<DeclarativeRule>({
    list,
    idField: "id",
    singular,
    plural,
    idPrefix: prefix,
    max: 100,
    fields: {
      id: ID,
      name: text(40, { label: "Name", group: "Identity" }),
      enabled: ENABLED,
      description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
      trigger:
        list === "conflicts"
          ? choice("dish", [["dish", "When a dish is mixed"]], { label: "Checked", group: "Rule" })
          : choice("dayEnd", [
              ["order", "When a dish is served"],
              ["market", "When a price is quoted"],
              ["guest", "When a guest arrives"],
              ["dayStart", "Every morning"],
              ["dayEnd", "Every evening"],
            ], { label: "Checked", group: "Rule" }),
      match: choice("all", [["all", "All conditions"], ["any", "Any condition"]], { label: "Needs", group: "Rule" }),
      conditions: { kind: "conditions", trigger: list === "conflicts" ? "dish" : "rule", label: "Conditions", group: "Rule" },
      effects: { kind: "effects", trigger: list === "conflicts" ? "dish" : "rule", label: "Effects", group: "Rule" },
    },
  });

const eventFields = define<EventDefinition>({
  list: "events",
  idField: "id",
  singular: "Event",
  plural: "Events",
  idPrefix: "event",
  max: 120,
  fields: {
    id: ID,
    title: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(320, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    hint: text(200, { label: "Hint", group: "Identity" }, { allowEmpty: true }),
    icon: choice("star", EVENT_ICONS, { label: "Icon", group: "Identity" }),
    accent: color("#ffc857", { label: "Color", group: "Identity" }),
    weight: factor(0, 20, { label: "Relative chance", help: "0 keeps it out of the random pool.", group: "Schedule", optional: true }),
    days: { kind: "days", max: 60, label: "Fixed days", help: "Always happens on these days.", group: "Schedule", optional: true },
    minLevel: number(1, 1, 8, 1, "count", { label: "From level", group: "Schedule", optional: true }),
    durationDays: number(1, 1, 30, 1, "days", { label: "Duration", group: "Schedule", optional: true }),
    startMinute: number(0, 0, 1440, 15, "clock", { label: "Starts at", help: "Modifiers apply from this time.", group: "Schedule", optional: true }),
    endMinute: number(1440, 0, 1440, 15, "clock", { label: "Ends at", group: "Schedule", optional: true }),
    conditions: { kind: "conditions", trigger: "dayStart", label: "Required conditions", group: "Schedule", optional: true },
    spawnMultiplier: factor(0.1, 5, { label: "Guest arrivals", group: "Guests" }),
    patienceMultiplier: factor(0.1, 5, { label: "Guest patience", group: "Guests" }),
    drainMultiplier: factor(0, 5, { label: "Patience loss", group: "Guests", optional: true }),
    forceArchetype: { kind: "ref", ref: "customer", allowEmpty: true, label: "Guaranteed guest", group: "Guests", optional: true },
    rewardMultiplier: factor(0, 5, { label: "Pay", group: "Economy" }),
    tipMultiplier: factor(0, 5, { label: "Tips", group: "Economy", optional: true }),
    priceMultiplier: factor(0.05, 10, { label: "Market prices", group: "Economy", optional: true }),
    freshnessBonus: number(0, -100, 100, 1, "points", { label: "Morning freshness", help: "Added to every ingredient on the first morning of the event.", group: "Ingredients" }),
    decayMultiplier: factor(0, 5, { label: "Freshness loss", help: "Applies to the night before each day of the event.", group: "Ingredients", optional: true }),
    flavorScale: { kind: "someFlavors", min: 0, max: 3, step: 0.05, neutral: 1, label: "Flavor strength", help: "Multiplies these flavors in every dish.", group: "Ingredients", optional: true },
    unavailable: shortage("Ingredients"),
    effect: choice("none", SCENE_EFFECTS, { label: "Atmosphere", group: "Identity", optional: true }),
    reward: { kind: "eventReward", label: "Reward", help: "Given at closing if enough guests were served.", group: "Economy", optional: true },
  },
});

const upgradeFields = define<UpgradeDefinition>({
  list: "upgrades",
  idField: "id",
  singular: "Upgrade",
  plural: "Upgrades",
  idPrefix: "upgrade",
  max: 9,
  fixed: true,
  fields: {
    id: { ...ID, only: UPGRADE_DATA.map(({ id }) => id) },
    name: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(240, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    effectText: text(120, { label: "Effect text", group: "Identity" }, { allowEmpty: true }),
    icon: choice("decor", [["seat", "Seat"], ["stove", "Stove"], ["station", "Station"], ["pantry", "Pantry"], ["fridge", "Fridge"], ["furniture", "Furniture"], ["decor", "Decor"], ["counter", "Counter"], ["notebook", "Notebook"]], { label: "Icon", group: "Identity" }),
    baseCost: number(300, 0, 100_000, 10, "coins", { label: "Cost", group: "Cost" }),
    costGrowth: number(1.6, 1, 10, 0.1, "factor", { label: "Cost growth per level", group: "Cost" }),
    maxLevel: number(1, 0, 10, 1, "count", { label: "Highest level", group: "Cost" }),
    prerequisiteLevel: number(1, 1, 8, 1, "count", { label: "Restaurant level needed", group: "Cost" }),
  },
});

const employeeFields = define<EmployeeDefinition>({
  list: "employees",
  idField: "id",
  singular: "Employee",
  plural: "Employees",
  idPrefix: "employee",
  max: 40,
  fields: {
    id: ID,
    name: text(30, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    role: text(40, { label: "Role", group: "Identity" }),
    description: text(240, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    ability: text(140, { label: "Ability text", group: "Identity" }, { allowEmpty: true }),
    accent: color("#6cc7c3", { label: "Accent color", group: "Appearance" }),
    sprite: choice("", [["", "First letter of the name"], ...CUSTOMER_SPRITES], { label: "Character", group: "Appearance", optional: true }),
    outfit: { kind: "outfit", label: "Outfit", help: "Clothing color and accessory.", group: "Appearance", optional: true },
    drawing: PERSON_DRAWING,
    skills: { kind: "skills", label: "Skills per level", help: "Combine any skills to invent a role.", group: "Skills", optional: true },
    productivity: factor(0, 5, { label: "Productivity", help: "Multiplies every skill.", group: "Skills", optional: true }),
    specialty: { kind: "ref", ref: "category", allowEmpty: true, label: "Specialty", help: "Doubles their dish score bonus for this category.", group: "Skills", optional: true },
    hireCost: number(300, 0, 100_000, 10, "coins", { label: "Hiring cost", group: "Contract" }),
    baseSalary: number(12, 0, 10_000, 1, "coins", { label: "Salary per level", group: "Contract" }),
    trainingRate: number(0.55, 0, 10, 0.05, "percent", { label: "Training cost", help: "Share of the hiring cost, per current level.", group: "Contract", optional: true }),
    experienceDays: number(0, 0, 60, 1, "days", { label: "Experience needed", help: "Days worked per level before the next training.", group: "Contract", optional: true }),
    maxLevel: number(3, 1, 10, 1, "count", { label: "Highest level", group: "Contract" }),
    prerequisiteLevel: number(1, 1, 8, 1, "count", { label: "Restaurant level needed", group: "Contract" }),
    shiftStart: number(0, 0, 1440, 15, "clock", { label: "Shift starts", group: "Contract", optional: true }),
    shiftEnd: number(1440, 0, 1440, 15, "clock", { label: "Shift ends", group: "Contract", optional: true }),
  },
});

export const ACHIEVEMENT_METRICS = [
  ["served", "Dishes served"],
  ["perfect", "Perfect dishes"],
  ["maxSeated", "Guests seated at once"],
  ["stars", "Stars"],
  ["level", "Restaurant level"],
  ["coins", "Coins held"],
  ["returningServed", "Returning guests served"],
  ["bestCriticScore", "Best score from the Food Critic"],
  ["bestSynergyCount", "Pairings in one dish"],
  ["cleanDays", "Days without waste"],
  ["day", "Day reached"],
  ["fastServes", "Fast dishes"],
  ["mysteryGreat", "Mystery Customer satisfied"],
  ["discovered", "Ingredients discovered"],
  ["greenDays", "Days with an eco score of 90"],
] as const;

const achievementFields = define<AchievementData>({
  list: "achievements",
  idField: "id",
  singular: "Achievement",
  plural: "Achievements",
  idPrefix: "achievement",
  max: 80,
  fields: {
    id: ID,
    name: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(160, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    icon: choice("star", [["star", "Star"], ["coin", "Coin"], ["heart", "Heart"], ["flame", "Flame"], ["leaf", "Leaf"], ["book", "Book"], ["trophy", "Trophy"], ["pot", "Pot"], ["clock", "Clock"], ["people", "People"], ["moon", "Moon"]], { label: "Icon", group: "Identity" }),
    metric: choice("served", ACHIEVEMENT_METRICS, { label: "Measures", group: "Goal" }),
    target: number(1, 1, 1_000_000, 1, "count", { label: "Goal", group: "Goal" }),
  },
});

const weatherFields = define<WeatherDefinition>({
  list: "weather",
  idField: "id",
  singular: "Weather",
  plural: "Weather",
  idPrefix: "weather",
  max: 20,
  fields: {
    id: ID,
    name: text(24, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    icon: choice("sun", EVENT_ICONS, { label: "Icon", group: "Identity" }),
    accent: color("#ffc857", { label: "Color", group: "Identity" }),
    effect: choice("none", SCENE_EFFECTS, { label: "Atmosphere", group: "Identity" }),
    weight: number(1, 0, 100, 1, "count", { label: "Relative chance", group: "Effects" }),
    arrivals: factor(0.1, 5, { label: "Guest arrivals", group: "Effects" }),
    patience: factor(0.1, 5, { label: "Guest patience", group: "Effects" }),
    rewards: factor(0, 5, { label: "Pay", group: "Effects" }),
    prices: factor(0.05, 10, { label: "Market prices", group: "Effects" }),
    decay: factor(0, 5, { label: "Freshness loss", group: "Effects" }),
    eventChance: factor(0, 5, { label: "Event chance", group: "Effects" }),
    unavailable: shortage("Effects"),
  },
});

const seasonFields = define<SeasonDefinition>({
  list: "seasons",
  idField: "id",
  singular: "Season",
  plural: "Seasons",
  idPrefix: "season",
  max: 24,
  fields: {
    id: ID,
    name: text(24, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    icon: choice("leaf", EVENT_ICONS, { label: "Icon", group: "Identity" }),
    accent: color("#8fbf7f", { label: "Color", group: "Identity" }),
    days: number(14, 1, 365, 1, "days", { label: "Length", group: "Calendar" }),
    order: number(0, -50, 50, 1, "count", { label: "Place in the calendar", help: "The season with the lowest number starts the year.", group: "Calendar", optional: true }),
    ingredients: { kind: "refs", ref: "ingredient", min: 0, max: 200, label: "In season", help: "Sold at the seasonal price.", group: "Ingredients" },
    discount: number(0.85, 0.1, 2, 0.05, "percent", { label: "Seasonal price", help: "Share of the normal price.", group: "Ingredients" }),
    decay: factor(0, 5, { label: "Freshness loss", group: "Ingredients" }),
    cravings: { kind: "flavorList", max: 6, label: "Cravings", help: "Flavors guests ask for more often.", group: "Guests" },
    arrivals: factor(0.1, 5, { label: "Guest arrivals", group: "Guests" }),
    patience: factor(0.1, 5, { label: "Guest patience", group: "Guests" }),
    eventChance: factor(0, 5, { label: "Event chance", group: "Calendar" }),
    weather: { kind: "weatherWeights", label: "Weather chances", help: "Overrides the relative chance of each weather.", group: "Calendar" },
  },
});

const treeFields = define<ProgressionTree>({
  list: "trees",
  idField: "id",
  singular: "Skill path",
  plural: "Skill paths",
  idPrefix: "path",
  max: 12,
  fields: {
    id: ID,
    name: text(40, { label: "Name", group: "Identity" }),
    enabled: ENABLED,
    description: text(200, { label: "Description", group: "Identity" }, { multiline: true, allowEmpty: true }),
    icon: choice("star", [["star", "Star"], ["people", "People"], ["leaf", "Leaf"], ["heart", "Heart"]], { label: "Icon", group: "Identity" }),
    accent: color("#ffc857", { label: "Color", group: "Identity" }),
    nodes: { kind: "nodes", label: "Skills", group: "Skills" },
  },
});

export const NODE_FIELDS: { [K in keyof ProgressionNode]-?: FieldDefinition } = {
  id: ID,
  name: text(40, { label: "Name" }),
  description: text(160, { label: "Description" }, { allowEmpty: true }),
  cost: number(1, 1, 20, 1, "points", { label: "Skill points" }),
  requires: { kind: "refs", ref: "node", min: 0, max: 4, label: "Requires" },
  skills: { kind: "skills", label: "Effects" },
};

export const CONTENT_LIMITS = {
  /** Entries per list that a saved game may keep, switched off, from rules it followed before. */
  retiredEntries: 500,
  nodesPerTree: 16,
  linesPerReaction: 5,
  lineLength: 240,
  localeEntries: 2000,
  localeText: 600,
} as const;

/** Every authored list, keyed by its place in the ruleset. */
export const CONTENT_TYPES = {
  flavors: flavorFields,
  categories: categoryFields,
  ingredients: ingredientFields,
  collections: collectionFields,
  customers: customerFields,
  traits: traitFields,
  synergies: synergyFields,
  conflicts: ruleShape("conflicts", "Conflict", "Custom conflicts", "conflict"),
  events: eventFields,
  upgrades: upgradeFields,
  employees: employeeFields,
  achievements: achievementFields,
  weather: weatherFields,
  seasons: seasonFields,
  trees: treeFields,
  rules: ruleShape("rules", "Rule", "Custom rules", "rule"),
} as const satisfies Record<ContentListKey, { list: ContentListKey }>;

export const CONTENT_LISTS = Object.keys(CONTENT_TYPES) as ContentListKey[];

/** Where the entries of each kind of reference live. */
export const REF_LISTS = {
  ingredient: "ingredients",
  category: "categories",
  customer: "customers",
  trait: "traits",
  event: "events",
  weather: "weather",
  season: "seasons",
  upgrade: "upgrades",
  employee: "employees",
  synergy: "synergies",
} as const satisfies Record<RefKind, ContentListKey>;

/** Untyped view of a content type, for generic editors and readers. */
export function contentType(list: ContentListKey): ContentTypeDefinition {
  return CONTENT_TYPES[list] as unknown as ContentTypeDefinition;
}

export function idFieldOf(list: ContentListKey): "id" | "key" {
  return CONTENT_TYPES[list].idField;
}
