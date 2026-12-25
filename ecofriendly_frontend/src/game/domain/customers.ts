import type {
  CustomerArchetype,
  CustomerSpriteKey,
  CustomerSpawnContext,
  DialogueStyle,
  Grade,
  TraitDefinition,
} from "./types";
import { CUSTOMER_DATA } from "./content/customerData";
import { OFFICIAL_RULES, localizeCustomer } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { chance, pick, weightedPick, type Rng } from "./rng";
import { getLanguage, t } from "../i18n";

/** The official roster. Configured games read `rules.customers` instead. */
export const CUSTOMERS: CustomerArchetype[] = CUSTOMER_DATA.map((customer) =>
  localizeCustomer(customer),
);

export const CUSTOMER_BY_ID: Record<string, CustomerArchetype> = Object.fromEntries(
  CUSTOMERS.map((customer) => [customer.id, customer]),
);

export const CUSTOMER_SPRITE_KEYS: CustomerSpriteKey[] = [
  "grandma",
  "student",
  "critic",
  "traveler",
  "sweet",
  "spice",
  "mystery",
  "blogger",
  "collector",
  "chef",
  "fisher",
  "nurse",
  "postal",
  "kid",
  "farmer",
  "dancer",
  "professor",
  "surfer",
  "librarian",
  "courier",
  "auntie",
  "painter",
  "coach",
  "gamer",
  "monk",
  "astronomer",
  "rocker",
  "florist",
  "detective",
  "pilot",
  "banker",
  "diva",
  "witch",
  "sommelier",
  "robot",
  "royal",
];

export const CUSTOMER_REACTION_GRADE_MAP = {
  perfect: "perfect",
  great: "great",
  good: "good",
  meh: "meh",
  poor: "poor",
  terrible: "terrible",
} as const;

export type CombinedTraits = Required<Omit<TraitDefinition, "id" | "name" | "description" | "enabled">>;

const NO_TRAITS: CombinedTraits = {
  patience: 1,
  tip: 1,
  tolerance: 0,
  reputation: 1,
  spending: 1,
  loyalty: 1,
  returnRate: 1,
  varietyBonus: 0,
  ecoBonus: 0,
  ecoPenalty: 0,
  signatureBonus: 0,
  perfectPay: 1,
  hidesCraving: false,
};

/** Combine a guest's traits: factors multiply, points add up, flags accumulate. */
export function combinedTraits(archetype: CustomerArchetype, rules: Ruleset): CombinedTraits {
  rules ??= OFFICIAL_RULES;
  if (!archetype.traits || archetype.traits.length === 0) return NO_TRAITS;
  const total = { ...NO_TRAITS };
  for (const id of archetype.traits) {
    const trait = rules.traitById[id];
    if (!trait) continue;
    total.patience *= trait.patience ?? 1;
    total.tip *= trait.tip ?? 1;
    total.tolerance += trait.tolerance ?? 0;
    total.reputation *= trait.reputation ?? 1;
    total.spending *= trait.spending ?? 1;
    total.loyalty *= trait.loyalty ?? 1;
    total.returnRate *= trait.returnRate ?? 1;
    total.varietyBonus += trait.varietyBonus ?? 0;
    total.ecoBonus += trait.ecoBonus ?? 0;
    total.ecoPenalty += trait.ecoPenalty ?? 0;
    total.signatureBonus += trait.signatureBonus ?? 0;
    total.perfectPay *= trait.perfectPay ?? 1;
    total.hidesCraving ||= trait.hidesCraving ?? false;
  }
  return total;
}

export function dialogueStyle(archetype: CustomerArchetype): DialogueStyle {
  return archetype.dialogue ?? (archetype.id === "mystery_veil" ? "riddle" : "default");
}

export function isCritic(archetype: CustomerArchetype): boolean {
  return archetype.id === "critic_vivienne" || Boolean(archetype.traits?.includes("critic"));
}

export function isMystery(archetype: CustomerArchetype): boolean {
  return archetype.id === "mystery_veil" || Boolean(archetype.traits?.includes("mystery"));
}

const RARITY_WEIGHT = { common: 1, uncommon: 0.5, rare: 0.2 } as const;

/** Configured arrival weight. Exactly 1 for every official guest. */
function arrivalFactor(
  customer: CustomerArchetype,
  context: CustomerSpawnContext,
  rules: Ruleset,
): number {
  let factor = (customer.arrivalWeight ?? 1) * RARITY_WEIGHT[customer.rarity ?? "common"];
  if ((context.relationships?.[customer.id]?.visits ?? 0) > 0) {
    factor *=
      (customer.returnRate ?? 1) * combinedTraits(customer, rules).returnRate * (context.returnRate ?? 1);
  }
  return factor;
}

/**
 * Choose which customer archetype is next to walk through the door.
 */
export function chooseCustomerArchetype(
  rng: Rng,
  context: CustomerSpawnContext,
  rules: Ruleset,
): CustomerArchetype | null {
  rules ??= OFFICIAL_RULES;
  const active = new Set(context.activeArchetypes);
  const servedSpecials = new Set(context.servedSpecialsToday);
  const unlocked = (customer: CustomerArchetype) =>
    customer.unlockLevel <= context.level ||
    rules.params.progression.unlockEverything ||
    Boolean(context.unlockedByRule?.includes(customer.id));

  for (const id of context.forcedArchetypes ?? []) {
    const forced = rules.customerById[id];
    if (
      forced &&
      forced.enabled !== false &&
      unlocked(forced) &&
      !active.has(forced.id) &&
      !(forced.special && servedSpecials.has(forced.id))
    ) {
      return forced;
    }
  }

  const available = rules.customers.filter((customer) => {
    if (!unlocked(customer)) return false;
    if (active.has(customer.id)) return false;
    if (customer.special && servedSpecials.has(customer.id)) return false;
    return true;
  });

  if (available.length === 0) return null;

  const entries = available.map((customer) => {
    let weight = 10;
    if (customer.special) weight = 1.1 + context.level * 0.12;
    if (customer.difficulty === "advanced") weight += context.level * 0.4;
    if (customer.difficulty === "beginner") weight += 2;
    if (context.returning) {
      weight += customer.special ? 0.4 : 1.2;
    }
    // A gentle nudge toward specials after a few ordinary guests.
    if (customer.special && chance(rng, 0.02 + context.level * 0.004)) {
      weight += 4;
    }
    return { item: customer, weight: weight * arrivalFactor(customer, context, rules) };
  });

  if (!entries.some((entry) => entry.weight > 0)) return null;

  return weightedPick(rng, entries);
}

const GENERIC_REACTIONS: Record<Grade, string[]> = {
  perfect: [
    "This is exactly what I was craving. Beautiful work.",
    "Perfect. I would come back for this dish alone.",
    "That is the plate I was dreaming about!",
  ],
  great: [
    "Wonderful. The flavors are almost exactly right.",
    "A very good dish. I am impressed.",
    "Lovely balance. Just a little more and it would be perfect.",
  ],
  good: [
    "A good, honest plate. I would happily order it again.",
    "Nice work. The idea comes through clearly.",
    "I enjoyed this. It just needs a little fine-tuning.",
  ],
  meh: [
    "It is fine, but it does not quite hit the craving.",
    "Not bad, though I was hoping for something a little more balanced.",
    "I can eat this, but it is not quite what I asked for.",
  ],
  poor: [
    "This is not really what I was craving, I am afraid.",
    "The flavors are off for me.",
    "I wanted to like it, but the balance is not there.",
  ],
  terrible: [
    "I am sorry, I cannot eat this.",
    "This one went very wrong for me.",
    "That was not the dish I was hoping for at all.",
  ],
};

export function pickReaction(archetype: CustomerArchetype, grade: Grade, rng: Rng): string {
  const pool = archetype.reactions[grade];
  if ((getLanguage() !== "en" && !archetype.customDialogue) || pool.length === 0) {
    return t(pick(rng, GENERIC_REACTIONS[grade]));
  }
  return pick(rng, pool);
}

export function pickCustomerQuote(
  archetype: CustomerArchetype,
  returning: boolean,
  rng: Rng,
): string {
  if (returning) {
    return t(pick(rng, [
      "Back again! I could not stay away.",
      "Your kitchen has been on my mind all week.",
      "I saved room for something special today.",
      "Same table, new craving. Surprise me.",
    ]));
  }
  return archetype.quote;
}
