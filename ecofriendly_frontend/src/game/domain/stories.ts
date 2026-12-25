/**
 * Star guests: famous visitors who drop in at random and ask for one very good
 * dish.
 *
 * A story has three parts. The offer opens a scene and stops the clock until the
 * player answers. A star who stays takes a seat and is served like every other
 * guest. How the visit ended opens the last scene.
 *
 * The seed of the game decides who comes and when, so the same game always meets
 * the same stars.
 */
import type {
  CustomerVisit,
  EvaluationContext,
  FlavorKey,
  FlavorTarget,
  GameProgress,
  OpenStory,
  RecipeItemInput,
  StoryOutcome,
  StoryProgress,
  StoryReward,
  StoryVisit,
} from "./types";
import type { Ruleset } from "./configuration/configTypes";
import { indexBy, own } from "./configuration/safeData";
import { STORY_SCENES, type StoryScene } from "./content/storyData";
import { clamp } from "./flavors";
import { ingredientUnlocked } from "./ingredients";
import { marketStatus } from "./market";
import { generateRiddle, makeEmptyTarget } from "./orders";
import { suggestDish, type DishSuggestion, type SearchLimits } from "./recommend";
import { makeSeed, mulberry32, pick, weightedPick } from "./rng";
import { freeSeatIndices, issueId, patienceFor } from "./simulation";

/** The first star of all comes for sure, once this many guests of a day were served. */
const WELCOME_AFTER = 3;
/** Every game opens with one of the first scenes of the list. */
const OPENING_SCENES = STORY_SCENES.slice(0, 3);
/** Share of the opening hours before the first and after the last possible visit. */
const EARLY = 0.06;
const LATE = 0.8;
/** Points between what the kitchen could reach and what a star asks for. */
const MARGIN = 6;
/** Extra points for the raised stakes, which double everything a star promised. */
const RAISE = 8;
/** Once every scene was shown, one of this many old ones comes back. */
const REPEATS = 8;
/** A dish this many points short is a near miss. */
const NEAR = 12;
/** Coins grow by this share with each level of the restaurant. */
const COINS_PER_LEVEL = 0.35;

const SEARCH: SearchLimits = { shortlist: 14, beam: 3, depth: 4 };

const SCENES = indexBy(STORY_SCENES, (scene) => scene.id);

export const sceneById = (id: string): StoryScene | undefined => own(SCENES, id);

const NOBODY: StoryProgress = { seen: [], met: {}, day: 0, used: 0, open: null };

// ---------------------------------------------------------------------------
// Who comes, and when
// ---------------------------------------------------------------------------

/** Restaurant minutes at which a star looks in today. */
export function storyMoments(game: GameProgress, rules: Ruleset): number[] {
  const { stories, time } = rules.params;
  if (!stories.enabled) return [];
  const length = time.closeMinute - time.openMinute;
  const window = (length * (LATE - EARLY)) / stories.perDay;
  const rng = mulberry32(makeSeed(game.ext?.eventSeed ?? game.seed, game.day, "story"));
  const moments: number[] = [];
  for (let index = 0; index < stories.perDay; index++) {
    const comes = rng() < stories.chance;
    const minute = time.openMinute + length * EARLY + window * (index + rng());
    if (comes) moments.push(minute);
  }
  return moments;
}

const momentsPassed = (game: GameProgress, rules: Ruleset) =>
  storyMoments(game, rules).filter((minute) => minute <= game.timeMinute).length;

/** Whether this game has, or can buy, what the scene asks for, and knows both guests of a double act. */
function possible(scene: StoryScene, game: GameProgress, rules: Ruleset): boolean {
  if (scene.level > game.level || !rules.customerById[scene.guest]) return false;
  if (scene.partner && !(game.stories?.met[scene.guest] && game.stories.met[scene.partner])) return false;
  if (!Object.keys(scene.craving).some((flavor) => rules.flavors[flavor as FlavorKey].enabled)) return false;
  if (!scene.ingredient) return true;
  const ingredient = rules.ingredientById[scene.ingredient];
  if (!ingredient) return false;
  return (game.inventory[ingredient.id]?.quantity ?? 0) > 0 || marketStatus(game, ingredient, rules) === "available";
}

/** The scene that should open now, if any. */
export function dueScene(game: GameProgress, rules: Ruleset): StoryScene | null {
  const { stories, time } = rules.params;
  if (!stories.enabled || game.stories?.open || game.customers.some((customer) => customer.story)) return null;
  if (game.timeMinute > time.openMinute + (time.closeMinute - time.openMinute) * LATE) return null;
  const welcome = !game.stories && game.daily.served >= WELCOME_AFTER;
  const used = game.stories?.day === game.day ? game.stories.used : 0;
  if (!welcome && momentsPassed(game, rules) <= used) return null;
  if (freeSeatIndices(game, rules).length === 0) return null;

  const choices = STORY_SCENES.filter((scene) => possible(scene, game, rules));
  if (choices.length === 0) return null;
  const rng = mulberry32(makeSeed(game.ext?.eventSeed ?? game.seed, game.day, used, "scene"));
  if (!game.stories) {
    const opening = choices.filter((scene) => OPENING_SCENES.includes(scene));
    if (opening.length > 0) return pick(rng, opening);
  }
  const seen = game.stories?.seen ?? [];
  const unseen = choices.filter((scene) => !seen.includes(scene.id));
  // Everything was shown: start over with the scenes that were shown longest ago.
  const pool =
    unseen.length > 0
      ? unseen
      : [...choices].sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id)).slice(0, REPEATS);
  // New faces come first. A double act is worth as much as a new face.
  return weightedPick(
    rng,
    pool.map((scene) => ({
      item: scene,
      weight: scene.partner ? 1 : 1 / (1 + (game.stories?.met[scene.guest]?.visits ?? 0)) ** 2,
    })),
  );
}

// ---------------------------------------------------------------------------
// The offer
// ---------------------------------------------------------------------------

export function sceneTarget(scene: StoryScene, rules: Ruleset): FlavorTarget {
  const target = makeEmptyTarget(rules);
  const { weightIntermediate, avoidWeight } = rules.params.targets;
  for (const [flavor, [min, max]] of Object.entries(scene.craving) as Array<[FlavorKey, readonly [number, number]]>) {
    const limits = rules.flavors[flavor];
    if (!limits.enabled) continue;
    target[flavor] = {
      min: clamp(min, limits.min, limits.max),
      max: clamp(max, limits.min, limits.max),
      weight: weightIntermediate,
    };
  }
  for (const flavor of scene.avoid ?? []) {
    if (rules.flavors[flavor].enabled) target[flavor] = { min: 0, max: 0, weight: avoidWeight };
  }
  return target;
}

/** The best dish for a scene from everything this kitchen may use, with nothing to help it. */
export function bestDishFor(scene: StoryScene, game: GameProgress, rules: Ruleset): DishSuggestion | null {
  const archetype = rules.customerById[scene.guest];
  const context: EvaluationContext = {
    archetype,
    target: sceneTarget(scene, rules),
    patienceRemaining: 1,
    patienceMax: 2,
    loyalty: 0,
    event: null,
    notebookLevel: 0,
    difficultyTolerance: 0,
    staffBonus: 0,
  };
  const pantry = rules.ingredients
    .filter((entry) => ingredientUnlocked(entry, game, rules))
    .map((entry) => ({ ingredientId: entry.id, available: Infinity, freshness: 85 }));
  return suggestDish(context, pantry, rules, SEARCH, scene.ingredient);
}

/** A star stands at the door. */
export function openOffer(game: GameProgress, scene: StoryScene, rules: Ruleset): GameProgress {
  const known = game.stories ?? NOBODY;
  const best = bestDishFor(scene, game, rules)?.score ?? 0;
  const need = Math.max(1, Math.min(scene.need + rules.params.stories.points, best - MARGIN));
  const stake = need + RAISE;
  const before = known.met[scene.guest];
  return {
    ...game,
    stories: {
      seen: [...known.seen.filter((id) => id !== scene.id), scene.id],
      met: {
        ...known.met,
        [scene.guest]: { visits: (before?.visits ?? 0) + 1, won: before?.won ?? 0, best: before?.best ?? 0 },
      },
      day: game.day,
      used: Math.max(1, momentsPassed(game, rules)),
      open: { scene: scene.id, stage: "offer", need, ...(stake <= best ? { stake } : {}) },
    },
  };
}

/** Name the two ingredients that do most of the work in the best dish. */
export function withTip(game: GameProgress, rules: Ruleset): GameProgress {
  const open = game.stories?.open;
  const scene = open && sceneById(open.scene);
  if (!game.stories || !open || !scene || open.tip) return game;
  const recipe = bestDishFor(scene, game, rules)?.recipe ?? [];
  const advised: OpenStory = { ...open, tip: recipe.slice(0, 2).map((item) => item.ingredientId) };
  // Nobody gets both a tip and the double reward.
  delete advised.stake;
  return { ...game, stories: { ...game.stories, open: advised } };
}

/** The star takes a seat. Null when there is none, which cannot happen while the clock stands still. */
export function seatStar(game: GameProgress, rules: Ruleset, raised: boolean): GameProgress | null {
  const open = game.stories?.open;
  const scene = open && sceneById(open.scene);
  const archetype = scene && rules.customerById[scene.guest];
  const [seatIndex] = freeSeatIndices(game, rules);
  if (!game.stories || !open || !scene || !archetype || seatIndex === undefined) return null;
  const target = sceneTarget(scene, rules);
  const patience = patienceFor(game, archetype, rules);
  const { id, ext } = issueId(game, "guest");
  const visit: CustomerVisit = {
    id,
    archetypeId: archetype.id,
    seatIndex,
    state: "waiting",
    patience,
    maxPatience: patience,
    seatedAtMinute: game.timeMinute,
    target,
    riddle: generateRiddle(target, archetype, mulberry32(makeSeed(game.seed, game.day, scene.id)), rules),
    returning: (game.relationships[archetype.id]?.visits ?? 0) > 0,
    mood: "neutral",
    story: raised && open.stake
      ? { scene: scene.id, need: open.stake, raised: true }
      : { scene: scene.id, need: open.need },
  };
  const seated = game.customers.length + 1;
  return {
    ...game,
    customers: [...game.customers, visit],
    selectedCustomerId: visit.id,
    daily: { ...game.daily, maxSeated: Math.max(game.daily.maxSeated, seated) },
    stats: { ...game.stats, maxSeated: Math.max(game.stats.maxSeated, seated) },
    stories: { ...game.stories, open: null },
    ...(ext ? { ext } : {}),
  };
}

export function closeScene(game: GameProgress): GameProgress {
  return game.stories?.open ? { ...game, stories: { ...game.stories, open: null } } : game;
}

// ---------------------------------------------------------------------------
// The verdict
// ---------------------------------------------------------------------------

export function judgeDish(
  story: StoryVisit,
  score: number,
  recipe: readonly RecipeItemInput[],
): Exclude<StoryOutcome, "left"> {
  const wanted = sceneById(story.scene)?.ingredient;
  const complete = !wanted || recipe.some((item) => item.ingredientId === wanted);
  if (score >= story.need && complete) return "won";
  return score >= story.need - NEAR ? "close" : "lost";
}

/** What an outcome brings. Raised stakes double the promise and put the reputation at risk. */
export function storyReward(
  scene: StoryScene,
  outcome: StoryOutcome,
  raised: boolean,
  level: number,
  rules: Ruleset,
): StoryReward {
  const factor = rules.params.stories.reward * (raised ? 2 : 1);
  const coins = Math.round((scene.coins * (1 + COINS_PER_LEVEL * (level - 1)) * factor) / 5) * 5;
  const reputation = Math.round(scene.reputation * factor);
  if (outcome === "won") {
    const gift = scene.gift && rules.ingredientById[scene.gift[0]] ? { ingredientId: scene.gift[0], quantity: scene.gift[1] } : undefined;
    return { coins, reputation, ...(gift ? { gift } : {}) };
  }
  if (raised) return { coins: 0, reputation: outcome === "close" ? 0 : -scene.reputation };
  return { coins: outcome === "close" ? Math.round(coins / 3) : 0, reputation: 0 };
}

/** Note the result and open the last scene. The reward itself is paid by the caller. */
export function concludeStory(
  game: GameProgress,
  { scene: id, need, raised }: StoryVisit,
  ending: Pick<OpenStory, "score" | "feedback"> & { stage: StoryOutcome; reward: StoryReward },
  rules: Ruleset,
): GameProgress {
  const scene = sceneById(id);
  if (!scene) return game;
  const known = game.stories ?? NOBODY;
  const before = known.met[scene.guest] ?? { visits: 1, won: 0, best: 0 };
  return {
    ...game,
    stories: {
      ...known,
      met: {
        ...known.met,
        [scene.guest]: {
          ...before,
          won: before.won + (ending.stage === "won" ? 1 : 0),
          best: Math.max(before.best, ending.score ?? 0),
        },
      },
      day: game.day,
      // Moments that passed while the star was here do not bring the next one right away.
      used: Math.max(known.day === game.day ? known.used : 0, momentsPassed(game, rules)),
      open: { scene: id, need, ...(raised ? { raised } : {}), ...ending },
    },
  };
}
