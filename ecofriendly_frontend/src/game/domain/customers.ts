import type {
  CustomerArchetype,
  CustomerSpriteKey,
  CustomerSpawnContext,
} from "./types";
import { chance, pick, weightedPick, type Rng } from "./rng";
import { getLanguage, localizeReactionPool, t } from "../i18n";

const CUSTOMER_DATA: CustomerArchetype[] = [
  {
    id: "grandma_mabel",
    name: "Mabel",
    title: "Patient Grandma",
    description:
      "A retired baker who has been coming here since opening day. She tips in knitted compliments and takes her time.",
    sprite: "grandma",
    patience: 120,
    difficulty: "beginner",
    favorites: ["sweet", "umami"],
    disliked: ["spicy"],
    tolerance: 4,
    tipMultiplier: 1.0,
    unlockLevel: 1,
    special: false,
    accent: "#f0c3a2",
    quote: "Take your time, dearie. Good food cannot be rushed.",
    reactions: {
      perfect: [
        "Oh, my stars! That is exactly the taste I was dreaming of, dearie.",
        "Perfect. Absolutely perfect. My late husband would have asked for seconds.",
        "That belongs in my recipe box. And I do not say that lightly.",
      ],
      great: [
        "Wonderful, dear. A touch more balance and it would be perfect.",
        "Delicious. You have a gentle hand with flavors.",
        "Mm. That warms an old heart.",
      ],
      good: [
        "Very nice, dear. I would happily eat this again.",
        "A good, honest dish. It just needs a little fine-tuning.",
        "Lovely. Though I might have used a lighter touch.",
      ],
      meh: [
        "Hmm. It is not bad, dear, but it is not quite what I craved.",
        "A little heavy-handed for my taste, but bless you for trying.",
        "I will finish it. I have had worse at family reunions.",
      ],
      poor: [
        "Oh, dear. That is not what I asked for at all.",
        "This is a bit much for me, I am afraid.",
        "I think the flavors got a little carried away, dear.",
      ],
      terrible: [
        "I am sorry, dear. I simply cannot eat this.",
        "Oh my. Let us pretend this one never happened.",
        "That is... a very bold interpretation. Too bold for me.",
      ],
    },
  },
  {
    id: "student_theo",
    name: "Theo",
    title: "Hungry Student",
    description:
      "A design student with a bottomless stomach and a deadline. He orders whatever is fastest and still tips with his last coins.",
    sprite: "student",
    patience: 65,
    difficulty: "beginner",
    favorites: ["salty", "sweet"],
    disliked: ["bitter"],
    tolerance: 2,
    tipMultiplier: 0.75,
    unlockLevel: 1,
    special: false,
    accent: "#8fbf7f",
    quote: "Hey, chef. Whatever you make, please make it fast.",
    reactions: {
      perfect: [
        "Okay this is incredible, I am telling everyone in my group chat.",
        "Exactly what I needed! Can I live here?",
        "This is the best thing that has happened to me all semester.",
      ],
      great: [
        "So good. I would come back tomorrow if I had the money.",
        "That hits the spot. Maybe a little more punch next time?",
        "Excellent. My deadline just got easier.",
      ],
      good: [
        "Solid! I would order this again after payday.",
        "Okay, not bad at all. I am satisfied.",
        "Good food, fast service. Respect.",
      ],
      meh: [
        "It is fine. I have eaten worse in the dining hall.",
        "Hmm, not exactly what I pictured, but it is food.",
        "I would maybe tweak that a little if I were you.",
      ],
      poor: [
        "Yikes. This is not really my thing.",
        "I paid for this? Well, my fault for ordering fast.",
        "Not great, chef. Not great.",
      ],
      terrible: [
        "I am sorry, I cannot eat this. I have a deadline AND limits.",
        "Nope. I would rather survive on coffee.",
        "That was a mistake. We can all learn from this.",
      ],
    },
  },
  {
    id: "sweet_poppy",
    name: "Poppy",
    title: "Sweet Tooth",
    description:
      "A pastry chef who tastes rainbows. She believes any dish can be improved with a little sweetness, and she is usually right.",
    sprite: "sweet",
    patience: 95,
    difficulty: "intermediate",
    favorites: ["sweet", "sour"],
    disliked: ["bitter"],
    tolerance: 3,
    tipMultiplier: 1.0,
    unlockLevel: 1,
    special: false,
    accent: "#ffb3cf",
    quote: "I want something that tastes like a good day.",
    reactions: {
      perfect: [
        "This is a tiny edible vacation. I am in love.",
        "Exactly the balance I wanted! Sweet, bright, and lovely.",
        "I am having a moment. Do not interrupt.",
      ],
      great: [
        "So lovely! Just a hair more brightness and it is perfect.",
        "Sweet and balanced. My heart is full.",
        "This made my whole afternoon better.",
      ],
      good: [
        "Yum! I would order this again.",
        "Pleasant and comforting. It just needs a little more sparkle.",
        "Nice! A solid little pleasure.",
      ],
      meh: [
        "Hmm. It is pretty, but it does not quite sing.",
        "I was hoping for something sweeter, I think.",
        "Not quite my dream dish, but I appreciate the effort.",
      ],
      poor: [
        "That is a bit too sharp and bitter for me.",
        "My sweetness craving is still very much unsatisfied.",
        "It tastes like a rainy Monday. Not the good kind.",
      ],
      terrible: [
        "Oh no. That is not a dessert mood at all.",
        "I will be honest, this made my face do a thing.",
        "I think we have very different definitions of sweet.",
      ],
    },
  },
  {
    id: "spice_enzo",
    name: "Enzo",
    title: "Spice Lover",
    description:
      "A cheerful firefighter who considers mild salsa a personal insult. He keeps a bottle of hot sauce in his jacket.",
    sprite: "spice",
    patience: 85,
    difficulty: "intermediate",
    favorites: ["spicy", "umami"],
    disliked: ["sweet"],
    tolerance: 0,
    tipMultiplier: 1.1,
    unlockLevel: 1,
    special: false,
    accent: "#ff7a59",
    quote: "Make it warm. Then make it warmer.",
    reactions: {
      perfect: [
        "Now THAT is a kick! My eyebrows are singed and I am delighted.",
        "Perfect heat, perfect depth. I am telling my whole crew.",
        "Yes! Finally, someone who understands.",
      ],
      great: [
        "Ooh, that is a lovely burn. A little more next time?",
        "Great heat. My palate is awake.",
        "Spicy enough to make me smile. Well done.",
      ],
      good: [
        "Nice. I would add a little more fire, but I am happy.",
        "That is tasty. My hot sauce stays in my pocket this time.",
        "Good balance. Respectable heat.",
      ],
      meh: [
        "Hmm. I expected more of a punch.",
        "The flavor is fine, but my taste buds are bored.",
        "Where is the fire, chef? I see smoke, no flame.",
      ],
      poor: [
        "This is too sweet and too mild for me.",
        "I have had spicy gum with more kick.",
        "Not my kind of heat. Not really any heat at all.",
      ],
      terrible: [
        "No, no, no. This is dessert in disguise.",
        "I am not angry, I am just disappointed. And mild.",
        "That was a ghost pepper with the pepper removed.",
      ],
    },
  },
  {
    id: "traveler_ravi",
    name: "Ravi",
    title: "Gourmet Traveler",
    description:
      "A travel writer chasing the next unforgettable bite. He describes flavors like he is writing a postcard.",
    sprite: "traveler",
    patience: 100,
    difficulty: "advanced",
    favorites: ["spicy", "sour", "umami"],
    disliked: ["sweet"],
    tolerance: -2,
    tipMultiplier: 1.35,
    unlockLevel: 2,
    special: false,
    accent: "#6cc7c3",
    quote: "Surprise me. I have eaten my way across three continents this year.",
    reactions: {
      perfect: [
        "Spectacular. This is the bite I will be writing about for months.",
        "There it is — complexity, balance, and a story on the plate.",
        "I came for a meal and found a memory. Perfect.",
      ],
      great: [
        "Excellent. Layers of flavor, beautifully handled.",
        "This is very nearly the dish I imagined. Impressive.",
        "A confident, artful plate. I would come back.",
      ],
      good: [
        "A fine meal with real character. The details could be sharper.",
        "Enjoyable. It has an identity, even if it is still finding its voice.",
        "Good cooking. I have notes, but they are affectionate ones.",
      ],
      meh: [
        "It is pleasant, but the story is not quite there.",
        "I wanted more from the finish. It fades too soon.",
        "Decent, though it feels like a rough draft of the dish.",
      ],
      poor: [
        "The flavors are fighting each other on my plate.",
        "This lacks the balance I was craving. A shame.",
        "Not the journey I had in mind, I am afraid.",
      ],
      terrible: [
        "I cannot finish this. It is an overload, not a symphony.",
        "This is the kind of dish that ends a travelogue abruptly.",
        "No. Let us not put this on the map.",
      ],
    },
  },
  {
    id: "critic_vivienne",
    name: "Vivienne",
    title: "Food Critic",
    description:
      "The city's most feared fork. Her reviews are read by everyone, including the chefs who pretend not to read them.",
    sprite: "critic",
    patience: 90,
    difficulty: "advanced",
    favorites: ["sour", "bitter", "umami"],
    disliked: ["salty"],
    tolerance: -6,
    tipMultiplier: 1.5,
    unlockLevel: 2,
    special: true,
    accent: "#b07acc",
    quote: "Presentation matters, but flavor is the only review that counts.",
    reactions: {
      perfect: [
        "Exceptional. Technically precise, emotionally satisfying. I will remember this.",
        "Flawless execution. It is rare that I have nothing to add.",
        "A masterclass in restraint and balance. I am genuinely impressed.",
      ],
      great: [
        "Very strong. A few degrees from perfect, and I notice degrees.",
        "This is the work of someone who respects ingredients. Nearly there.",
        "Excellent. I would publish a positive review of this dish.",
      ],
      good: [
        "Competent and enjoyable. It will not change my life, but it earns its place.",
        "A respectable plate. The balance is close, but not exact.",
        "Good. I have notes, but they are not harsh ones.",
      ],
      meh: [
        "Adequate. The flavors are present but not in conversation.",
        "This dish has good instincts and clumsy execution.",
        "I have had this before, done with more confidence.",
      ],
      poor: [
        "The errors are obvious. A critic should not have to search for the intended flavor.",
        "This misses the brief in several directions at once.",
        "I cannot recommend this in its current state.",
      ],
      terrible: [
        "This is not a dish; it is a lesson in what not to do.",
        "I will be kind and say only that it is inedible.",
        "No. Absolutely not. This review writes itself.",
      ],
    },
  },
  {
    id: "mystery_veil",
    name: "The Veiled Guest",
    title: "Mystery Customer",
    description:
      "No one knows their face or where they come from. Their orders sound like riddles, and they always pay in exact change.",
    sprite: "mystery",
    patience: 80,
    difficulty: "intermediate",
    favorites: ["umami", "bitter", "spicy"],
    disliked: ["salty"],
    tolerance: 0,
    tipMultiplier: 1.3,
    unlockLevel: 3,
    special: true,
    accent: "#8a7aa8",
    quote: "Some cravings arrive wearing a mask. Mine prefer riddles.",
    reactions: {
      perfect: [
        "The veil lifts. You understood. Exactly this.",
        "The shadows were hungry, and now they are content.",
        "You read between the flavors. I am impressed.",
      ],
      great: [
        "Nearly the shape of my craving. A beautiful attempt.",
        "The riddle almost closes. One more note would do it.",
        "You hear the melody. The harmony is almost complete.",
      ],
      good: [
        "A satisfying answer to an unfinished question.",
        "The meaning was close enough to keep me coming back.",
        "I taste intention. That is rare.",
      ],
      meh: [
        "The answer is not wrong, but it is not the one I asked for.",
        "The riddle remains half-open.",
        "I have eaten worse mysteries. Still, I wonder.",
      ],
      poor: [
        "The dish misunderstands the question entirely.",
        "Some doors should remain closed. This was one.",
        "The veil thickens.",
      ],
      terrible: [
        "The shadows reject this offering.",
        "Even a riddle has boundaries. This crossed them.",
        "No. Forget what you saw. I will try again another day.",
      ],
    },
  },
  {
    id: "blogger_jules",
    name: "Jules",
    title: "Food Blogger",
    description:
      "A photographer with 200k followers and an obsessive relationship with plating. Every dish is content, and content must be beautiful.",
    sprite: "blogger",
    patience: 100,
    difficulty: "intermediate",
    favorites: ["sweet", "sour"],
    disliked: ["bitter"],
    tolerance: 1,
    tipMultiplier: 1.2,
    unlockLevel: 4,
    special: true,
    accent: "#ffcf6e",
    quote: "Make it taste amazing, but also make it camera-ready.",
    reactions: {
      perfect: [
        "This is going straight to my feed. The flavor matches the beauty. Iconic.",
        "Perfect balance and perfect light. I am obsessed.",
        "Ten out of ten. The comment section is going to lose it.",
      ],
      great: [
        "Gorgeous and delicious. One tiny note away from viral.",
        "I got the shot and the bite. Very happy.",
        "Beautiful work. My followers will eat this up, literally.",
      ],
      good: [
        "Solid content and a good meal. I will tag you.",
        "Tasty! The photo is doing a lot of heavy lifting though.",
        "Good, not quite stop-scrolling perfect.",
      ],
      meh: [
        "It photographs well, but the flavor does not match the caption.",
        "I might use a filter for this one.",
        "Not the story I was hoping to tell.",
      ],
      poor: [
        "I cannot post this. The flavors clash in the frame.",
        "The lighting is great. The dish is not.",
        "This is getting archived, not posted.",
      ],
      terrible: [
        "I am deleting the draft.",
        "This is a 'do not post' situation.",
        "The camera could not save this. Nothing could.",
      ],
    },
  },
  {
    id: "collector_orla",
    name: "Orla",
    title: "Ingredient Collector",
    description:
      "A botanist who travels for rare mushrooms and stranger herbs. She orders combinations that sound impossible until they work.",
    sprite: "collector",
    patience: 110,
    difficulty: "advanced",
    favorites: ["bitter", "umami", "spicy"],
    disliked: ["sweet"],
    tolerance: -2,
    tipMultiplier: 1.4,
    unlockLevel: 4,
    special: true,
    accent: "#9ccc80",
    quote: "I brought something strange from the forest. Now impress me with what is in your pantry.",
    reactions: {
      perfect: [
        "Extraordinary. You understood the strange little flavor I was chasing.",
        "This is why I collect ingredients. To find a dish like this.",
        "A perfect specimen. I am taking notes.",
      ],
      great: [
        "Beautifully unusual. You have a curious palate.",
        "This tastes like a discovery. Almost perfect.",
        "Excellent. The unusual notes sing together.",
      ],
      good: [
        "Interesting. The flavors are speaking, though not yet in chorus.",
        "A worthy experiment. I would order it again.",
        "Good work with a difficult brief.",
      ],
      meh: [
        "The experiment did not quite yield a result.",
        "Curious, but not delicious. A shame.",
        "I wanted the strange to feel intentional.",
      ],
      poor: [
        "This is just confusing, not adventurous.",
        "The ingredients are fighting. Let them meet properly.",
        "A failed experiment. I have had a few myself.",
      ],
      terrible: [
        "This belongs in a specimen jar, not on a plate.",
        "I cannot taste the idea at all. Only noise.",
        "No. Some experiments should stay in the lab.",
      ],
    },
  },
  {
    id: "chef_auguste",
    name: "Auguste",
    title: "The Chef",
    description:
      "A legendary chef who retired to your neighborhood. He orders as a challenge, not a meal, and tips generously when impressed.",
    sprite: "chef",
    patience: 105,
    difficulty: "advanced",
    favorites: ["umami", "salty", "spicy"],
    disliked: [],
    tolerance: -4,
    tipMultiplier: 1.5,
    unlockLevel: 5,
    special: true,
    accent: "#f8edcf",
    quote: "Show me what you can do with flavors. I am not here for a recipe.",
    reactions: {
      perfect: [
        "Magnificent. Your palate is honest. That is the rarest ingredient.",
        "Yes. This is cooking. I am proud to eat at your counter.",
        "Technically gifted, emotionally generous. Perfect.",
      ],
      great: [
        "Very close. You understand balance. Do not lose that instinct.",
        "A confident dish. One adjustment and it would be extraordinary.",
        "Excellent work. You have real talent.",
      ],
      good: [
        "Good bones. The execution needs refinement.",
        "You are thinking. That is more than most cooks do.",
        "Respectable. Keep tasting, keep adjusting.",
      ],
      meh: [
        "The idea is there. The discipline is not yet.",
        "You are cooking with your head, not your tongue.",
        "A missed opportunity, but not a disaster.",
      ],
      poor: [
        "This dish lacks focus. Decide what it is trying to say.",
        "The flavors are afraid of each other.",
        "A disappointing plate from a promising kitchen.",
      ],
      terrible: [
        "We do not serve this. We learn from it, and we move on.",
        "That was not cooking. That was an accident.",
        "I have seen worse. Rarely.",
      ],
    },
  },
];

function localizeCustomer(customer: CustomerArchetype): CustomerArchetype {
  const fields = new Set(["name", "title", "description", "quote"]);
  return new Proxy(customer, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (property === "reactions") return localizeReactionPool(target.reactions);
      if (typeof value === "string" && typeof property === "string" && fields.has(property)) {
        return t(value);
      }
      return value;
    },
  });
}

export const CUSTOMERS: CustomerArchetype[] = CUSTOMER_DATA.map(localizeCustomer);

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
];

export const CUSTOMER_REACTION_GRADE_MAP = {
  perfect: "perfect",
  great: "great",
  good: "good",
  meh: "meh",
  poor: "poor",
  terrible: "terrible",
} as const;

/**
 * Choose which customer archetype is next to walk through the door.
 */
export function chooseCustomerArchetype(
  rng: Rng,
  context: CustomerSpawnContext,
): CustomerArchetype | null {
  const active = new Set(context.activeArchetypes);
  const servedSpecials = new Set(context.servedSpecialsToday);

  if (context.forcedArchetype) {
    const forced = CUSTOMER_BY_ID[context.forcedArchetype];
    if (
      forced &&
      forced.unlockLevel <= context.level &&
      !active.has(forced.id) &&
      !(forced.special && servedSpecials.has(forced.id))
    ) {
      return forced;
    }
  }

  const available = CUSTOMERS.filter((customer) => {
    if (customer.unlockLevel > context.level) return false;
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
    return { item: customer, weight };
  });

  return weightedPick(rng, entries);
}

const GENERIC_REACTIONS: Record<
  "perfect" | "great" | "good" | "meh" | "poor" | "terrible",
  string[]
> = {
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

export function pickReaction(
  archetype: CustomerArchetype,
  grade: "perfect" | "great" | "good" | "meh" | "poor" | "terrible",
  rng: Rng,
): string {
  if (getLanguage() !== "en") return t(pick(rng, GENERIC_REACTIONS[grade]));
  const pool = archetype.reactions[grade];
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