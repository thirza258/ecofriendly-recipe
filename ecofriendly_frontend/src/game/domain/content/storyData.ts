/**
 * Star guests and their scenes: who they are, what they want, and what they
 * promise. What they say is in storyTexts.ts, which only loads with the scenes.
 *
 * The stars are parodies with invented names. Keep them kind, and never use a
 * real name, a real catchphrase, or an accent as the joke.
 */
import type { CustomerArchetype, FlavorKey, StarKey } from "../types";

export interface StoryScene {
  id: string;
  /** Guest ID of the star who asks. */
  guest: string;
  /** A second star who came along to talk. */
  partner?: string;
  /** Restaurant level from which the kitchen can manage it. */
  level: number;
  /** Lowest and highest amount of each flavor that matters. */
  craving: Partial<Record<FlavorKey, readonly [min: number, max: number]>>;
  avoid?: readonly FlavorKey[];
  /** Ingredient that has to be in the dish. */
  ingredient?: string;
  /** Points the dish has to reach. */
  need: number;
  /** Coins at level 1. They grow with the level of the restaurant. */
  coins: number;
  reputation: number;
  gift?: readonly [ingredientId: string, quantity: number];
}

export const starId = (key: StarKey) => `star_${key}`;

/** What every star may say about a dish once back at the table. Their own verdict is in the scene. */
const REACTIONS: CustomerArchetype["reactions"] = {
  perfect: ["Nobody take this plate away from me."],
  great: ["I am telling everyone about this place."],
  good: ["Decent. I would come back."],
  meh: ["I expected a little more."],
  poor: ["We do not talk about this one."],
  terrible: ["I will pretend this never happened."],
};

function star(
  key: StarKey,
  name: string,
  title: string,
  accent: string,
  favorites: FlavorKey[],
  description: string,
  quote: string,
): CustomerArchetype {
  return {
    id: starId(key),
    name,
    title,
    description,
    sprite: key,
    patience: 165,
    difficulty: "intermediate",
    favorites,
    disliked: [],
    tolerance: 0,
    tipMultiplier: 1.3,
    unlockLevel: 1,
    special: true,
    accent,
    quote,
    reactions: REACTIONS,
  };
}

export const STAR_GUESTS: readonly CustomerArchetype[] = [
  star("gordo", "Gordo Blaze", "Loudest Chef on Television", "#5f9fd0", ["umami", "salty"],
    "He shouts at lazy cooks, whispers to good stews, and has never met a pan he could not improve.",
    "Show me one honest plate of food."),
  star("rojak", "Uncle Rojak", "Judge of All Fried Rice", "#f08a2c", ["umami", "salty", "spicy"],
    "He reviews cooking videos from his sofa, one foot on the chair, and he has opinions about your rice.",
    "Auntie said this place is good. I will see about that."),
  star("jimmy", "Jimmy Olive", "Cook of Easy Dinners", "#7fbf62", ["bitter", "sour"],
    "He puts herbs on everything, uses his hands for all of it, and believes dinner takes fifteen minutes.",
    "Fresh, simple, a bit of green. Lovely."),
  star("nella", "Lady Nella Velvet", "Queen of the Midnight Fridge", "#e07a90", ["sweet", "bitter"],
    "She raids the fridge at midnight, licks the spoon without shame, and makes toast sound like poetry.",
    "Something soft and sweet, darling. Nobody is watching."),
  star("buddy", "Buddy Fierro", "Driver of the Diner Road Trip", "#f58a4a", ["spicy", "umami"],
    "He drives across the country in a very loud car and has hugged the cook of every diner on the way.",
    "Give me something that needs three napkins."),
  star("julienne", "Julienne Buttercup", "Grande Dame of Butter", "#8fb0e0", ["umami", "salty"],
    "She once dropped a whole roast on live television, laughed, and taught a country not to fear the kitchen.",
    "More butter, dear. Courage comes with it."),
  star("beau", "Salt Beau", "Sprinkler of Salt", "#e2dccb", ["salty", "umami"],
    "He sprinkles salt from his elbow, from his shoulder, and once from a balcony. Some of it lands on the food.",
    "First the pose. Then the salt."),
  star("noir", "Marcel Pierre Noir", "The First Angry Chef", "#c9b09c", ["umami", "bitter"],
    "He gave back every award he ever won, because the trophies were standing in the way of the good light.",
    "Cook it as if nobody will ever thank you."),
  star("wolfie", "Wolfie Puckett", "Caterer of the Red Carpet", "#f08c80", ["umami", "salty"],
    "He cooks for film stars after every award night and remembers who ate two desserts.",
    "Make it glamorous, but make it warm."),
  star("saul", "Saul Hollybread", "Baron of Bread", "#9fb4d8", ["sweet", "sour"],
    "One look from his blue eyes and a loaf stands up straight. His handshake is worth more than a trophy.",
    "I will know from the sound of the crust."),
  star("merry", "Dame Merry Bakewell", "First Lady of Cake", "#f4a8ba", ["sweet", "sour"],
    "She is gentle, she is precise, and she can hear an underbaked cake from the next room.",
    "A little treat would be lovely, dear."),
  star("maximo", "Maximo Bottarga", "Poet of Parmesan", "#f0c85a", ["umami", "salty", "sour"],
    "He turns broken tarts into art, old bread into memories, and every cheese into a love story.",
    "Tell me a story I can eat."),
  star("foama", "Professor Foama", "Inventor of Edible Air", "#7fd0e0", ["sour", "sweet"],
    "He can turn anything into foam, smoke, or a small trembling ball. His own breakfast is still just toast.",
    "Is it soup? Is it a cloud? Wonderful."),
  star("rune", "Rune Redberry", "Forager of the Far North", "#a9c878", ["bitter", "umami"],
    "He eats moss, pine needles, and things he found behind your restaurant, and he calls all of it lunch.",
    "What grows around here?"),
  star("nobi", "Nobi Matsutake", "Traveler Between Two Oceans", "#90b0e8", ["umami", "sour"],
    "He learned to cook on one side of the ocean and to improvise on the other.",
    "Two coasts on one plate, please."),
  star("jiroku", "Master Jiroku", "Keeper of the Ten Seats", "#bcd2a4", ["umami", "salty"],
    "He has made the same ten dishes for sixty years. He says the eleventh is nearly ready.",
    "Simple is the hardest order."),
  star("dash", "Dash Momo", "Noodle Rebel", "#f2a33a", ["umami", "spicy"],
    "He burns, ferments, and pickles whatever other kitchens throw away, and he hates being called a genius.",
    "Break a rule. Then make it delicious."),
  star("marta", "Marta Stewpot", "Ruler of the Tidy Table", "#94ccc0", ["sweet", "sour"],
    "Her napkins are ironed, her herbs stand in rows, and her bees are better organized than most offices.",
    "Lovely. And where is the second spoon?"),
  star("raya", "Raya Quick", "Thirty-Minute Hurricane", "#f59a64", ["sour", "umami"],
    "She cooks, talks, laughs, and sets the table at the same time, and the clock is always losing.",
    "Fast and tasty. I am parked outside!"),
  star("gardenia", "Countess Gardenia", "Hostess of the Endless Lunch", "#ecc87a", ["umami", "sour"],
    "Her garden is always in bloom, her friends are always coming for lunch, and nobody ever leaves hungry.",
    "Simple food, good friends, long lunch."),
  star("emerald", "Emerald LaGusto", "Captain of the Spice Cloud", "#6cc894", ["spicy", "salty"],
    "He throws spices from across the room, and so far nobody has been hit hard.",
    "A little more. No, a little more than that."),
  star("browning", "Professor Browning", "Doctor of Delicious Science", "#cba4dc", ["sweet", "umami", "bitter"],
    "He owns eleven thermometers and a model of a boiling egg, and he will explain all twelve to you.",
    "Do you know why it tastes good? I do!"),
  star("papa", "Papa Weissbrot", "Maker of Everything from Scratch", "#d2ac78", ["umami", "bitter"],
    "He bakes his own buns, churns his own butter, and once tried to grow his own salt.",
    "Homemade, or I can tell."),
  star("basil", "Basil Binge", "Cook of Movie Meals", "#8fb8e0", ["sweet", "umami", "spicy"],
    "He cooks the dishes from films and cartoons, including the ones that nobody was meant to eat.",
    "I saw this in a film once."),
  star("joselito", "Don Joselito Arroz", "Cook for a Thousand Guests", "#d0ba80", ["umami", "salty"],
    "Wherever there is trouble, he arrives with a giant pan and feeds everybody before he sits down himself.",
    "Good food is for everyone, my friend."),
  star("banchan", "Auntie Banchan", "Sunshine of the Kimchi Jar", "#ff9aba", ["spicy", "sour", "umami"],
    "She makes twenty small dishes for one guest, wears flowers in her hair, and laughs until the lids rattle.",
    "Eat, eat! There is more in the back."),
  star("sanjit", "Chef Sanjit Masala", "Teacher of a Thousand Curries", "#f2ac58", ["spicy", "sour", "umami"],
    "He has taught half a continent to cook from the television, always calm, always with one more spice.",
    "The spices will tell you when they are ready."),
  star("merlin", "Merlin Yam", "Fastest Cleaver on Air", "#f28a74", ["umami", "spicy"],
    "He cuts up a whole chicken while telling a joke, and both are finished at the same time.",
    "Quick hands, quick jokes, quick dinner!"),
  star("juno", "Chef Juno Rempah", "Judge with the Stone Face", "#ea806c", ["spicy", "umami"],
    "He tastes, he stares, and three seconds later a contestant forgets their own name.",
    "Do not talk. Let the plate talk."),
  star("renjana", "Chef Renjana Melati", "Judge of the Sweet Final", "#f2a6bc", ["sweet", "umami"],
    "She trained with the masters of pastry, and a crooked layer of cream cannot hide from her.",
    "Precision first. Then beauty."),
  star("sasti", "Bu Sasti Wajan", "First Lady of the Cooking Show", "#e8b85a", ["umami", "sweet", "spicy"],
    "She taught three generations to cook from the television, and she still writes every recipe by hand.",
    "Slowly, child. The coconut milk must not split."),
  star("elvin", "Elvin Parsley", "King of the Kitchen Stage", "#a0c0f4", ["sweet", "umami"],
    "He sings, he swings, and he travels with his own frying pan in a velvet case.",
    "Something sweet, darling. And maybe a second one."),
  star("tayla", "Tayla Sifter", "Songwriter of Sad Cookies", "#a8d6f2", ["sweet", "sour"],
    "Every meal becomes a song. If the food is bad, everybody with a radio will know about it.",
    "I might write a song about this table."),
  star("kiano", "Kiano Leaves", "Quiet Hero of Action Films", "#b8c4a4", ["bitter", "sour"],
    "He is very kind, speaks very little, and once gave his whole dessert to a stranger on a bench.",
    "Whatever you make is fine. Really."),
  star("gouda", "Lady Gouda", "Pop Star of a Hundred Costumes", "#f6cf5a", ["salty", "umami", "sweet"],
    "Last time she arrived in a coat made of bread. Nobody knows what the next costume will be.",
    "Dinner is a show, my sweets."),
  star("wok", "The Wok", "Strongest Appetite in Film", "#6cc4cc", ["umami", "salty"],
    "He lifts cast iron before breakfast, and his breakfast has four courses.",
    "Big day. Big pan. Big smile."),
];

/** The first three open the story. After them, chance decides who comes. */
export const STORY_SCENES: readonly StoryScene[] = [
  // Level 1
  { id: "gordo_eggs", guest: "star_gordo", level: 1, craving: { umami: [3, 4], salty: [1, 2] }, ingredient: "egg", need: 70, coins: 40, reputation: 8 },
  { id: "rojak_wok", guest: "star_rojak", level: 1, craving: { umami: [3, 5], salty: [2, 3], spicy: [1, 2] }, ingredient: "garlic", need: 70, coins: 40, reputation: 8, gift: ["soy_sauce", 3] },
  { id: "jimmy_greens", guest: "star_jimmy", level: 1, craving: { bitter: [2, 3], sour: [2, 3] }, ingredient: "spinach", need: 70, coins: 35, reputation: 8, gift: ["lemon", 3] },
  { id: "nella_honey", guest: "star_nella", level: 1, craving: { sweet: [3, 4], umami: [1, 2] }, ingredient: "honey", need: 72, coins: 40, reputation: 8, gift: ["honey", 2] },
  { id: "buddy_fire", guest: "star_buddy", level: 1, craving: { spicy: [3, 4], umami: [2, 3] }, need: 72, coins: 45, reputation: 8 },
  { id: "julienne_fish", guest: "star_julienne", level: 1, craving: { umami: [3, 4], sour: [2, 3] }, ingredient: "fish", need: 72, coins: 45, reputation: 9 },
  { id: "beau_salt", guest: "star_beau", level: 1, craving: { salty: [3, 4], umami: [3, 4] }, ingredient: "salt", need: 74, coins: 45, reputation: 8, gift: ["salt", 5] },
  { id: "noir_potato", guest: "star_noir", level: 1, craving: { umami: [3, 4], spicy: [1, 2] }, ingredient: "potato", need: 74, coins: 45, reputation: 9 },
  { id: "raya_tomato", guest: "star_raya", level: 1, craving: { sour: [2, 3], umami: [2, 3] }, ingredient: "tomato", need: 70, coins: 40, reputation: 7, gift: ["tomato", 3] },
  { id: "merry_lemon", guest: "star_merry", level: 1, craving: { sweet: [3, 4], sour: [2, 3] }, ingredient: "lemon", need: 74, coins: 40, reputation: 9 },
  { id: "basil_carrot", guest: "star_basil", level: 1, craving: { sweet: [2, 3], spicy: [2, 3], umami: [1, 2] }, ingredient: "carrot", need: 72, coins: 45, reputation: 8, gift: ["ginger", 2] },
  { id: "jiroku_drop", guest: "star_jiroku", level: 1, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "soy_sauce", need: 76, coins: 45, reputation: 10 },
  { id: "elvin_banana", guest: "star_elvin", level: 1, craving: { sweet: [4, 5], umami: [1, 2] }, ingredient: "banana", need: 72, coins: 45, reputation: 8 },
  { id: "emerald_pepper", guest: "star_emerald", level: 1, craving: { spicy: [3, 4], salty: [2, 3] }, ingredient: "black_pepper", need: 72, coins: 40, reputation: 8, gift: ["black_pepper", 3] },
  { id: "rune_mushroom", guest: "star_rune", level: 1, craving: { umami: [3, 4], bitter: [2, 3] }, ingredient: "mushroom", need: 74, coins: 40, reputation: 9, gift: ["mushroom", 3] },
  { id: "joselito_oil", guest: "star_joselito", level: 1, craving: { umami: [3, 4], bitter: [1, 2] }, ingredient: "olive_oil", need: 72, coins: 35, reputation: 11, gift: ["olive_oil", 3] },
  { id: "wok_breakfast", guest: "star_wok", level: 1, craving: { umami: [4, 5], salty: [2, 3] }, need: 74, coins: 50, reputation: 8 },
  { id: "juno_sambal", guest: "star_juno", level: 1, craving: { spicy: [4, 5], sour: [1, 2] }, ingredient: "chili", need: 74, coins: 45, reputation: 9, gift: ["chili", 4] },
  { id: "sasti_coconut", guest: "star_sasti", level: 1, craving: { umami: [2, 3], spicy: [2, 3], sweet: [1, 2] }, ingredient: "coconut_milk", need: 72, coins: 40, reputation: 9, gift: ["coconut_milk", 2] },
  { id: "gordo_rojak", guest: "star_gordo", partner: "star_rojak", level: 1, craving: { umami: [4, 5], spicy: [2, 3] }, need: 76, coins: 60, reputation: 12 },
  // Level 2
  { id: "saul_apple", guest: "star_saul", level: 2, craving: { sweet: [3, 4], sour: [1, 2] }, ingredient: "apple", need: 74, coins: 45, reputation: 9, gift: ["apple", 3] },
  { id: "wolfie_salmon", guest: "star_wolfie", level: 2, craving: { umami: [3, 4], salty: [2, 3], sour: [1, 2] }, ingredient: "salmon", need: 74, coins: 50, reputation: 9 },
  { id: "dash_noodles", guest: "star_dash", level: 2, craving: { umami: [4, 5], salty: [2, 3], spicy: [1, 2] }, ingredient: "noodles", need: 76, coins: 45, reputation: 9, gift: ["noodles", 3] },
  { id: "marta_berries", guest: "star_marta", level: 2, craving: { sweet: [3, 4], sour: [2, 3] }, ingredient: "strawberry", need: 78, coins: 45, reputation: 10, gift: ["strawberry", 3] },
  { id: "gardenia_chicken", guest: "star_gardenia", level: 2, craving: { umami: [3, 4], sour: [2, 3] }, ingredient: "chicken", need: 74, coins: 45, reputation: 9, gift: ["basil", 2] },
  { id: "browning_onion", guest: "star_browning", level: 2, craving: { sweet: [2, 3], umami: [3, 4] }, ingredient: "onion", need: 76, coins: 45, reputation: 9, gift: ["onion", 3] },
  { id: "papa_pasta", guest: "star_papa", level: 2, craving: { umami: [3, 4], bitter: [1, 2] }, ingredient: "pasta", need: 76, coins: 45, reputation: 9 },
  { id: "sanjit_chickpeas", guest: "star_sanjit", level: 2, craving: { spicy: [3, 4], umami: [3, 4] }, ingredient: "chickpeas", need: 76, coins: 40, reputation: 10, gift: ["ginger", 3] },
  { id: "merlin_tofu", guest: "star_merlin", level: 2, craving: { umami: [3, 4], spicy: [2, 3] }, ingredient: "tofu", need: 74, coins: 45, reputation: 8, gift: ["scallion", 2] },
  { id: "tayla_cinnamon", guest: "star_tayla", level: 2, craving: { sweet: [3, 4], bitter: [1, 2] }, ingredient: "cinnamon", need: 74, coins: 45, reputation: 9 },
  { id: "kiano_mint", guest: "star_kiano", level: 2, craving: { sour: [2, 3], bitter: [1, 2] }, ingredient: "mint", need: 72, coins: 40, reputation: 11 },
  { id: "wok_beef", guest: "star_wok", level: 2, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "beef", need: 78, coins: 55, reputation: 9 },
  { id: "renjana_corn", guest: "star_renjana", level: 2, craving: { sweet: [3, 4], umami: [2, 3] }, ingredient: "sweet_corn", need: 78, coins: 45, reputation: 9 },
  { id: "rojak_rice", guest: "star_rojak", level: 2, craving: { umami: [4, 5], salty: [2, 3], spicy: [1, 2] }, ingredient: "rice", need: 78, coins: 50, reputation: 10, gift: ["garlic", 4] },
  { id: "jimmy_basil", guest: "star_jimmy", level: 2, craving: { umami: [2, 3], sour: [2, 3], bitter: [1, 2] }, ingredient: "basil", need: 74, coins: 45, reputation: 9, gift: ["basil", 3] },
  { id: "nobi_lime", guest: "star_nobi", level: 2, craving: { sour: [3, 4], umami: [2, 3], spicy: [1, 2] }, ingredient: "lime", need: 76, coins: 50, reputation: 9, gift: ["lime", 3] },
  // Level 3
  { id: "julienne_butter", guest: "star_julienne", level: 3, craving: { umami: [3, 4], salty: [2, 3] }, ingredient: "butter", need: 78, coins: 45, reputation: 10, gift: ["butter", 3] },
  { id: "maximo_parmesan", guest: "star_maximo", level: 3, craving: { umami: [4, 5], salty: [3, 4] }, ingredient: "parmesan", need: 80, coins: 50, reputation: 11, gift: ["parmesan", 2] },
  { id: "gouda_cheese", guest: "star_gouda", level: 3, craving: { salty: [3, 4], umami: [3, 4] }, ingredient: "cheese", need: 78, coins: 50, reputation: 10, gift: ["cheese", 2] },
  { id: "buddy_bacon", guest: "star_buddy", level: 3, craving: { salty: [3, 4], umami: [4, 5], spicy: [1, 2] }, ingredient: "bacon", need: 78, coins: 55, reputation: 9 },
  { id: "sasti_tempeh", guest: "star_sasti", level: 3, craving: { sweet: [2, 3], umami: [3, 4], salty: [1, 2] }, ingredient: "tempeh", need: 78, coins: 45, reputation: 11, gift: ["tempeh", 3] },
  { id: "juno_kecap", guest: "star_juno", level: 3, craving: { sweet: [2, 3], spicy: [3, 4], umami: [2, 3] }, ingredient: "kecap_manis", need: 80, coins: 50, reputation: 11, gift: ["kecap_manis", 3] },
  { id: "banchan_sesame", guest: "star_banchan", level: 3, craving: { umami: [3, 4], bitter: [1, 2], spicy: [1, 2] }, ingredient: "sesame_oil", need: 76, coins: 45, reputation: 11, gift: ["sesame_oil", 2] },
  { id: "noir_eggplant", guest: "star_noir", level: 3, craving: { bitter: [2, 3], umami: [3, 4] }, ingredient: "eggplant", need: 80, coins: 50, reputation: 10 },
  { id: "foama_lemon", guest: "star_foama", level: 3, craving: { sour: [3, 4], sweet: [2, 3] }, ingredient: "lemon", need: 78, coins: 50, reputation: 10 },
  { id: "merry_saul", guest: "star_merry", partner: "star_saul", level: 3, craving: { sweet: [3, 4], umami: [1, 2] }, ingredient: "cream", need: 80, coins: 65, reputation: 14, gift: ["cream", 2] },
  { id: "elvin_tayla", guest: "star_elvin", partner: "star_tayla", level: 3, craving: { sweet: [3, 4], sour: [2, 3] }, ingredient: "pineapple", need: 78, coins: 65, reputation: 13, gift: ["pineapple", 2] },
  { id: "buddy_emerald", guest: "star_buddy", partner: "star_emerald", level: 3, craving: { spicy: [4, 5], salty: [2, 3] }, need: 78, coins: 60, reputation: 12, gift: ["chili", 5] },
  { id: "papa_basil", guest: "star_papa", partner: "star_basil", level: 3, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "beef", need: 80, coins: 65, reputation: 12 },
  // Level 4
  { id: "banchan_kimchi", guest: "star_banchan", level: 4, craving: { spicy: [3, 4], sour: [2, 3], umami: [2, 3] }, ingredient: "kimchi", need: 80, coins: 50, reputation: 11, gift: ["kimchi", 2] },
  { id: "renjana_vanilla", guest: "star_renjana", level: 4, craving: { sweet: [4, 5], umami: [1, 2] }, ingredient: "vanilla", need: 82, coins: 55, reputation: 11, gift: ["vanilla", 1] },
  { id: "kiano_matcha", guest: "star_kiano", level: 4, craving: { bitter: [3, 4], sweet: [1, 2] }, ingredient: "matcha", need: 78, coins: 50, reputation: 13, gift: ["matcha", 1] },
  { id: "nobi_crab", guest: "star_nobi", level: 4, craving: { umami: [4, 5], sweet: [2, 3] }, ingredient: "crab", need: 82, coins: 60, reputation: 11, gift: ["nori", 2] },
  { id: "jimmy_olives", guest: "star_jimmy", level: 4, craving: { salty: [2, 3], bitter: [2, 3] }, ingredient: "olives", need: 80, coins: 50, reputation: 11, gift: ["olives", 3] },
  { id: "sanjit_tamarind", guest: "star_sanjit", level: 4, craving: { sour: [3, 4], spicy: [2, 3], sweet: [1, 2] }, ingredient: "tamarind", need: 80, coins: 50, reputation: 11, gift: ["tamarind", 3] },
  { id: "gordo_noir", guest: "star_gordo", partner: "star_noir", level: 4, craving: { umami: [4, 5], salty: [2, 3], bitter: [1, 2] }, need: 84, coins: 75, reputation: 15 },
  { id: "wok_kiano", guest: "star_wok", partner: "star_kiano", level: 4, craving: { umami: [4, 5], spicy: [2, 3] }, need: 82, coins: 75, reputation: 13 },
  // Level 5
  { id: "nella_chocolate", guest: "star_nella", level: 5, craving: { sweet: [3, 4], bitter: [3, 4] }, ingredient: "dark_chocolate", need: 82, coins: 60, reputation: 12, gift: ["dark_chocolate", 1] },
  { id: "dash_gochujang", guest: "star_dash", level: 5, craving: { spicy: [3, 4], umami: [3, 4], sweet: [1, 2] }, ingredient: "gochujang", need: 82, coins: 55, reputation: 11, gift: ["gochujang", 2] },
  { id: "jiroku_kombu", guest: "star_jiroku", level: 5, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "kombu", need: 86, coins: 60, reputation: 14, gift: ["kombu", 2] },
  { id: "joselito_squid", guest: "star_joselito", level: 5, craving: { umami: [3, 4], salty: [2, 3] }, ingredient: "squid", need: 82, coins: 50, reputation: 15 },
  { id: "foama_passion", guest: "star_foama", level: 5, craving: { sour: [3, 4], sweet: [3, 4] }, ingredient: "passionfruit", need: 82, coins: 55, reputation: 12, gift: ["passionfruit", 2] },
  { id: "browning_coffee", guest: "star_browning", level: 5, craving: { bitter: [3, 4], sweet: [2, 3] }, ingredient: "coffee", need: 80, coins: 55, reputation: 12, gift: ["coffee", 2] },
  { id: "elvin_peanut", guest: "star_elvin", level: 5, craving: { sweet: [3, 4], umami: [2, 3] }, ingredient: "peanut", need: 82, coins: 55, reputation: 12, gift: ["peanut", 3] },
  { id: "marta_mango", guest: "star_marta", level: 5, craving: { sweet: [4, 5], sour: [1, 2] }, ingredient: "mango", need: 82, coins: 55, reputation: 12, gift: ["mango", 2] },
  { id: "juno_renjana", guest: "star_juno", partner: "star_renjana", level: 5, craving: { umami: [4, 5], spicy: [2, 3] }, ingredient: "duck", need: 84, coins: 75, reputation: 15 },
  // Level 6
  { id: "wolfie_lobster", guest: "star_wolfie", level: 6, craving: { umami: [4, 5], sweet: [2, 3] }, ingredient: "lobster", need: 84, coins: 65, reputation: 13 },
  { id: "maximo_vinegar", guest: "star_maximo", level: 6, craving: { sour: [3, 4], umami: [3, 4] }, ingredient: "aged_vinegar", need: 84, coins: 60, reputation: 13, gift: ["aged_vinegar", 2] },
  { id: "gouda_brie", guest: "star_gouda", level: 6, craving: { umami: [3, 4], salty: [2, 3], sweet: [1, 2] }, ingredient: "brie", need: 84, coins: 60, reputation: 13, gift: ["brie", 2] },
  { id: "saul_maple", guest: "star_saul", level: 6, craving: { sweet: [4, 5], bitter: [1, 2] }, ingredient: "maple_syrup", need: 84, coins: 60, reputation: 13, gift: ["maple_syrup", 1] },
  { id: "rojak_merlin", guest: "star_rojak", partner: "star_merlin", level: 6, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "msg", need: 86, coins: 75, reputation: 15, gift: ["msg", 3] },
  { id: "nobi_jiroku", guest: "star_nobi", partner: "star_jiroku", level: 6, craving: { umami: [4, 5], spicy: [1, 2] }, ingredient: "tuna", need: 86, coins: 80, reputation: 16, gift: ["wasabi", 1] },
  { id: "rune_foama", guest: "star_rune", partner: "star_foama", level: 6, craving: { bitter: [3, 4], sour: [3, 4] }, ingredient: "grapefruit", need: 84, coins: 75, reputation: 15, gift: ["grapefruit", 2] },
  // Level 7
  { id: "beau_caviar", guest: "star_beau", level: 7, craving: { salty: [4, 5], umami: [4, 5] }, ingredient: "caviar", need: 86, coins: 75, reputation: 14 },
  { id: "joselito_saffron", guest: "star_joselito", level: 7, craving: { umami: [3, 4], bitter: [1, 2] }, ingredient: "saffron", need: 86, coins: 65, reputation: 18, gift: ["saffron", 1] },
  { id: "noir_truffle", guest: "star_noir", level: 7, craving: { umami: [4, 5], bitter: [2, 3] }, ingredient: "truffle", need: 88, coins: 75, reputation: 15, gift: ["truffle", 1] },
  // Level 8
  { id: "gordo_wagyu", guest: "star_gordo", level: 8, craving: { umami: [4, 5], salty: [2, 3] }, ingredient: "wagyu", need: 88, coins: 80, reputation: 18 },
  { id: "nobi_urchin", guest: "star_nobi", level: 8, craving: { umami: [4, 5], sweet: [2, 3] }, ingredient: "sea_urchin", need: 88, coins: 80, reputation: 16 },
  { id: "tayla_yuzu", guest: "star_tayla", level: 8, craving: { sour: [3, 4], sweet: [3, 4] }, ingredient: "yuzu", need: 88, coins: 75, reputation: 16, gift: ["yuzu", 1] },
];
