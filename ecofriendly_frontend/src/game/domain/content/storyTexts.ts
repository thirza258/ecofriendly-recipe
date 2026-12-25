/**
 * What the star guests say. Loaded together with the story scenes.
 *
 * A line is a mood and a text of at most 150 characters, which fits the dialog
 * box of a small phone. A third entry marks a line of the second guest.
 */
import type { StarKey, StoryMood } from "../types";

export type StoryLine = readonly [mood: StoryMood, text: string, second?: true];

export interface SceneTexts {
  title: string;
  lines: readonly StoryLine[];
}

export interface StarTexts {
  /** Answers to the player's choice. */
  yes: StoryLine;
  no: StoryLine;
  /** Two verdicts, so that a second visit does not sound like the first. */
  won: readonly [StoryLine, StoryLine];
  close: StoryLine;
  lost: StoryLine;
  /** After waiting too long. */
  left: StoryLine;
}

export const SCENE_TEXTS: Readonly<Record<string, SceneTexts>> = {
  gordo_eggs: {
    title: "The Egg Test",
    lines: [
      ["angry", "Right! Everybody stay calm. I have eaten in eleven kitchens today, and ten of them made me sit down in the freezer."],
      ["smug", "You see this egg? This is not an ingredient. This is an exam."],
      ["calm", "Anybody can hide behind lobster. An egg tells me who you are."],
      ["smile", "Make it savory, make it deep, and season it like you mean it. Go on. Surprise me."],
    ],
  },
  rojak_wok: {
    title: "Respect the Wok",
    lines: [
      ["shock", "Wah, so quiet in here! Where is the sizzle? A kitchen without sizzle is just a waiting room."],
      ["smug", "I watch cooking videos all day. People put jam in fried rice. Jam! I had to lie down."],
      ["calm", "So today I test you. Plenty of garlic, a big savory taste, and a small kick at the back."],
      ["smile", "Do it right and I will tell all my nephews. I have a lot of nephews."],
    ],
  },
  jimmy_greens: {
    title: "Fifteen-Minute Greens",
    lines: [
      ["happy", "Hello, hello! Do not mind me, I let myself in through the herb garden. Gorgeous parsley, by the way."],
      ["calm", "Here is the thing. Kids at home will not touch anything green. Not one leaf."],
      ["smile", "So show me spinach with a bit of a bite and a good squeeze of something sharp. No fuss, no fancy foam."],
      ["awe", "If it is good, it goes straight into my next book. With your name in it!"],
    ],
  },
  nella_honey: {
    title: "Midnight Honey",
    lines: [
      ["smile", "Do not look at the clock, darling. It is always midnight somewhere, and at midnight I get hungry."],
      ["calm", "There is an hour, just before sleep, when only honey will do. A spoonful. Then another."],
      ["happy", "Make me something golden and properly sweet, with just enough richness to call it a meal."],
    ],
  },
  buddy_fire: {
    title: "Three-Napkin Heat",
    lines: [
      ["happy", "Hey hey! Smell that? That is the smell of a place that cooks with its sleeves rolled up."],
      ["smug", "I drove six hundred miles with the windows down. My hair did not move. My stomach did."],
      ["happy", "Hit me with fire and plenty of savory. If I do not need three napkins, we start over."],
    ],
  },
  julienne_fish: {
    title: "Courage and a Fish",
    lines: [
      ["happy", "Good day, everyone! I have flour in my hair and no idea how it got there. What a splendid start."],
      ["calm", "When I was young I was afraid of fish. One ruined pan later, I was only afraid of small portions."],
      ["smile", "So be brave, dear. A piece of fish, tasty and deep, with a good bright squeeze of something sour."],
    ],
  },
  beau_salt: {
    title: "The Elbow",
    lines: [
      ["smug", "Music, please. No music? Then listen to the salt."],
      ["calm", "It leaves the fingers. It rolls along the arm. It jumps from the elbow. Some of it even reaches the plate."],
      ["smug", "Give me a dish that can take it. Very salty, very savory. I brought sunglasses, so do not hold back."],
    ],
  },
  noir_potato: {
    title: "One Potato",
    lines: [
      ["calm", "I do not shout anymore. I look at the potato, and the potato understands."],
      ["angry", "They gave me medals. I gave them back. You cannot fry a medal."],
      ["smile", "One potato, savory and honest, with some heat behind it. If you can do that, you can do anything."],
    ],
  },
  raya_tomato: {
    title: "The Clock Is Running",
    lines: [
      ["shock", "Hi! Sorry! I have a car full of groceries and a crew of six, and they all eat like teenagers!"],
      ["happy", "Tomatoes are my best friends. They are ready when you are, and they never complain."],
      ["smile", "Do something bright and sour with them, savory underneath. You can do this. Go, go, go!"],
    ],
  },
  merry_lemon: {
    title: "A Slice of Sunshine",
    lines: [
      ["smile", "What a charming little room. And such clean aprons. I do notice aprons, dear."],
      ["calm", "I was promised a lemon cake today, but the oven was on strike, and so was the baker."],
      ["happy", "Might you manage something sweet with a nice sharp lemon edge? Tidy corners, if you please."],
    ],
  },
  basil_carrot: {
    title: "Scene One, Take One",
    lines: [
      ["calm", "Hello. I am cooking every meal from every film ever made. I am on number nine."],
      ["sad", "This one is from a cartoon. A rabbit says one sentence about soup, and I cried for an hour."],
      ["smile", "We only know three things. There was carrot. It was a little sweet. And the spice kept him warm all winter."],
    ],
  },
  jiroku_drop: {
    title: "One Drop",
    lines: [
      ["calm", "I have poured soy sauce for sixty years. On some days, one drop was right."],
      ["calm", "Young cooks add things. Old cooks take things away. I am very old."],
      ["smile", "Show me depth. Show me salt. Show me that you know when to stop."],
    ],
  },
  elvin_banana: {
    title: "Yellow Banana Blues",
    lines: [
      ["happy", "Well, hello, ladies and gentlemen and pots and pans. Is this stage taken?"],
      ["sad", "I have been on tour for so long that my shoes are homesick."],
      ["smile", "Back home they made me something with banana. Sweet, rich, warm. Play me that song, would you?"],
    ],
  },
  emerald_pepper: {
    title: "The Pepper Cloud",
    lines: [
      ["happy", "Step back, folks! I am about to season, and I season from over here."],
      ["shock", "Did that land in the soup? It did! Did it land on the lady at table two? It did. My apologies, madam."],
      ["smug", "Your turn. Black pepper, proper heat, and enough salt to make it sing. Do not be shy with your wrist."],
    ],
  },
  rune_mushroom: {
    title: "What Grows Behind the Shed",
    lines: [
      ["calm", "I walked around your building. You have excellent moss."],
      ["smile", "I also found three mushrooms, a feather, and your delivery driver. He was lost. He is fine now."],
      ["awe", "Cook me the forest. Mushroom, dark and savory, with a bitter edge, like bark after the rain."],
    ],
  },
  joselito_oil: {
    title: "Lunch for a Thousand",
    lines: [
      ["happy", "My friend! How many chairs do you have? Eight? Good. We only need nine hundred and ninety-two more."],
      ["calm", "A hungry town does not need a speech. It needs a very big pan and somebody to stir."],
      ["smile", "Start small, with me. Good olive oil, something savory, a gentle bitter note. Then we feed the street."],
    ],
  },
  wok_breakfast: {
    title: "Breakfast Number Three",
    lines: [
      ["smile", "Do not worry about the chair. I brought my own. It is made of steel."],
      ["smug", "I eat seven times a day. This is number three. Numbers one and two were mostly eggs."],
      ["happy", "So bring me big flavor. Savory all the way up, salty enough for a hard day, and a smile on the side."],
    ],
  },
  juno_sambal: {
    title: "Three Seconds of Silence",
    lines: [
      ["calm", "I will taste one dish. Then I will say nothing for three seconds."],
      ["smug", "People tell me that those three seconds feel like a whole season."],
      ["angry", "Chili. Real heat, and something sour to wake it up. If it is only hot, I will know. If it is not hot, I will also know."],
    ],
  },
  sasti_coconut: {
    title: "Slowly, Child",
    lines: [
      ["smile", "Do not stand there so stiffly, child. The spoon is not a microphone."],
      ["calm", "I have written down four thousand recipes by hand. In every one of them, coconut milk gets angry when you hurry."],
      ["happy", "Make me something with coconut milk, savory and warm with spice, and stir it until it forgives you."],
    ],
  },
  gordo_rojak: {
    title: "The Great Rice Argument",
    lines: [
      ["angry", "He says my rice is wet. MY rice. I have won medals for rice drier than his jokes."],
      ["smug", "Wet like a swimming pool. I saw a fish in it.", true],
      ["shock", "That was the salmon!"],
      ["happy", "So we settle it here. You cook, and we both keep quiet. One plate, big flavor, a proper kick.", true],
    ],
  },
  saul_apple: {
    title: "The Handshake",
    lines: [
      ["calm", "I do not give compliments. I give handshakes. In thirty years I have given eleven."],
      ["smug", "People bring me apple things and call them rustic. Rustic means they dropped it."],
      ["smile", "Apple, nicely sweet, with just enough sharpness to keep me awake. Then we will talk about my right hand."],
    ],
  },
  wolfie_salmon: {
    title: "After the Red Carpet",
    lines: [
      ["happy", "My dears! The award show is over, nobody has eaten for nine hours, and everybody is wearing something very tight."],
      ["calm", "Last year a very famous actor cried into my little pizzas. Happy tears. Mostly."],
      ["smile", "I need salmon. Elegant, savory, nicely salted, with one small bright note. Glamour you can eat with two fingers."],
    ],
  },
  dash_noodles: {
    title: "Noodles Against the World",
    lines: [
      ["angry", "Everybody wants the pretty food. Tweezers. Flowers. Tiny plates. Who is full after that? Nobody."],
      ["calm", "I opened my first place with six stools and a broken fan. The noodles did not mind."],
      ["smile", "So give me noodles. Deep, salty, a bit of heat. Ugly is fine. Boring is not."],
    ],
  },
  marta_berries: {
    title: "Place Cards for Everyone",
    lines: [
      ["calm", "I took the liberty of straightening your menus. And your curtains. And the gentleman at table four."],
      ["smug", "Strawberries should be the same size, the same color, and all facing the same way."],
      ["smile", "Bring me strawberries, sweet with a clean, tart finish. One leaf is allowed as decoration. One."],
    ],
  },
  gardenia_chicken: {
    title: "The Endless Lunch",
    lines: [
      ["happy", "Hello, sweetheart! I brought flowers. I always bring flowers. The whole trunk is full of them."],
      ["smile", "Twelve friends are coming to my garden, and the only rule is that nobody leaves before sunset."],
      ["calm", "Could you do chicken? Savory, with lots of lemony brightness. Nothing complicated. Complicated is for Mondays."],
    ],
  },
  browning_onion: {
    title: "The Science of Onions",
    lines: [
      ["happy", "Question! What happens to an onion at one hundred and fifty degrees? Answer: happiness!"],
      ["calm", "Sugars brown. Proteins dance. I built a model of it out of wool. I was asked to keep it in the car."],
      ["smug", "Your assignment: onion, sweet and savory at the same time. Show your work. There will be a small test."],
    ],
  },
  papa_pasta: {
    title: "Everything from Scratch",
    lines: [
      ["smug", "I could have bought lunch. Instead I planted wheat. Lunch will be ready in about nine months."],
      ["happy", "So I am asking you. Pasta, silky and savory, with something green and a little bitter on top."],
      ["calm", "And please tell me that you made the pasta yourself. No? Then please do not tell me."],
    ],
  },
  sanjit_chickpeas: {
    title: "One More Spice",
    lines: [
      ["calm", "Let us speak softly, please. I do not want to frighten the spices."],
      ["smile", "My first pan was smaller than my hand. My first mistake was much bigger. Both taught me well."],
      ["happy", "Chickpeas, my friend. Rich, savory, and confident with heat. And when you think it is done, add one more spice."],
    ],
  },
  merlin_tofu: {
    title: "Watch My Hands",
    lines: [
      ["happy", "Watch my hands! No, the other hands! Too late, the tofu is already cut!"],
      ["smug", "A cabbage takes me twelve seconds. For a good joke, I take my time."],
      ["smile", "You cook the tofu, I tell the jokes. Savory, with a lively kick. Let us see who finishes first!"],
    ],
  },
  tayla_cinnamon: {
    title: "Track Number Five",
    lines: [
      ["sad", "Hi. I just wrote fourteen songs about one sandwich. It was a very bad sandwich."],
      ["calm", "When I am sad, I bake. When I am happy, I bake. My oven has its own fan club."],
      ["smile", "I need something with cinnamon. Sweet, but a little bitter at the end. Like the last page of a diary."],
    ],
  },
  kiano_mint: {
    title: "A Quiet Table",
    lines: [
      ["calm", "Hi. Sorry to bother you. Is this seat free? I can also stand."],
      ["smile", "I did my own stunts today. I fell off a horse, then off a train. The horse is fine. The train says hello."],
      ["calm", "Something with mint would be nice. Fresh, a little sour, a little bitter. No hurry. You are doing great."],
    ],
  },
  wok_beef: {
    title: "Leg Day",
    lines: [
      ["happy", "Do you feel that? The floor is shaking. That is not an earthquake. That is my appetite."],
      ["smug", "Today I lifted a car. It was in the way. The owner said thank you."],
      ["smile", "Beef. As savory as it gets, and salty like honest work. I would like to not see the bottom of the plate too soon."],
    ],
  },
  renjana_corn: {
    title: "The Ruler",
    lines: [
      ["calm", "Please ignore the ruler. I only use it when a slice looks suspicious."],
      ["smug", "People think that sweet is easy. Sweet is mathematics that smells nice."],
      ["smile", "Sweet corn, soft and creamy, with a savory heart. And level, please. I will check."],
    ],
  },
  rojak_rice: {
    title: "The Rice Exam",
    lines: [
      ["calm", "Sit down. No, I sit down. You stand. This is an exam."],
      ["angry", "Yesterday I saw somebody rinse cooked rice under the tap. On television. With music!"],
      ["happy", "Fried rice, please. Deep, salty, a little heat. If every grain stands alone, I will take my foot off the chair."],
    ],
  },
  jimmy_basil: {
    title: "A Handful of Basil",
    lines: [
      ["happy", "Me again! I was just passing with a wheelbarrow full of basil. As you do."],
      ["smile", "No measuring today. A handful of this, a hug of that. Cooking is only gardening with fire."],
      ["calm", "Make me something with basil. Savory, tangy, a little bitter round the edges. Rough and lovely."],
    ],
  },
  nobi_lime: {
    title: "Between Two Oceans",
    lines: [
      ["smile", "I had a restaurant at the end of the world once. The fish was wonderful. The roof was not."],
      ["calm", "There I learned that a lime can cook a fish without any fire. I bowed to the lime."],
      ["happy", "So please: lime, sharp and clear, with a savory depth and one small spark of heat. East and west, holding hands."],
    ],
  },
  julienne_butter: {
    title: "In Praise of Butter",
    lines: [
      ["awe", "Butter! There it is! I could hear it melting from the street."],
      ["happy", "Somebody once told me to eat less of it. I sent him a croissant. He sent me his mother's recipes."],
      ["smile", "Give it a stage, dear. Savory, nicely salted, and rich enough to make a grown cook blush."],
    ],
  },
  maximo_parmesan: {
    title: "The Cheese That Fell",
    lines: [
      ["awe", "Last night a wheel of cheese fell from my shelf. It broke into five pieces. It was perfect!"],
      ["calm", "Nobody cleaned it up. We stood around it like in a museum. My uncle took off his hat."],
      ["happy", "Cook me that moment. Parmesan, all the depth in the world, and salt like the sea in August."],
    ],
  },
  gouda_cheese: {
    title: "Dress Rehearsal",
    lines: [
      ["smug", "Do you like the dress? It is made of two hundred cheese labels. The buttons are real."],
      ["calm", "Every song needs one loud note and one soft one. So does every dinner."],
      ["happy", "So: cheese! Salty and loud, savory and long. I want the kind of dish that gets its own applause."],
    ],
  },
  buddy_bacon: {
    title: "The Sandwich with a Hard Hat",
    lines: [
      ["shock", "Hold the phone. Is that bacon? Is that bacon, or am I dreaming with my nose?"],
      ["happy", "I know a place that stacks it up to here. They give you a hard hat and a signed letter."],
      ["smug", "Beat them. Bacon, salty, monster savory, a spark of heat. Then your picture goes on my car."],
    ],
  },
  sasti_tempeh: {
    title: "The Handwritten Page",
    lines: [
      ["calm", "Page three thousand and six. The ink is smudged there. That is soy sauce, and a little pride."],
      ["smile", "It is a small dish for big families. Tempeh, sweet and savory, and the pan is always scraped clean."],
      ["happy", "Cook it from memory, child. And if you have no memory of it, then start making one."],
    ],
  },
  juno_kecap: {
    title: "The Stone Face",
    lines: [
      ["calm", "You have cooked for others. They smiled. I am not others."],
      ["smug", "Sweet soy sauce is easy to love and easy to ruin. Like my patience."],
      ["calm", "Balance it. Sweet, hot, savory. At the end, all three must still be standing."],
    ],
  },
  banchan_sesame: {
    title: "Twenty Little Bowls",
    lines: [
      ["happy", "Hello, hello! I only came to say hi, and I brought nineteen side dishes. Where may I put them?"],
      ["smile", "The twentieth bowl is empty! I left it for you. That is how you make friends."],
      ["awe", "Sesame oil, so nutty! Savory, a little bitter, a little spicy. My mouth is already dancing."],
    ],
  },
  noir_eggplant: {
    title: "Burnt on Purpose",
    lines: [
      ["calm", "The young ones are afraid of the dark side of the pan. That is where the flavor lives."],
      ["smug", "I was afraid of nothing at your age. It was very expensive."],
      ["smile", "Eggplant. Bitter at the edge, savory to the bone. Take it further than you dare. Then stop."],
    ],
  },
  foama_lemon: {
    title: "A Lemon That Is Not There",
    lines: [
      ["awe", "Imagine a lemon. Now imagine that the lemon is gone, but it is still thinking of you."],
      ["calm", "My colleagues and I worked on this for two years. The result was one very small bubble."],
      ["happy", "You may use a normal pan, I am not a monster. Lemon, very sour, then gently sweet. Like a surprise party."],
    ],
  },
  merry_saul: {
    title: "Tea in the Tent",
    lines: [
      ["smile", "We have two spoons, one tent, and a difference of opinion."],
      ["calm", "She says it needs more cream. I say it needs less talking.", true],
      ["smug", "I have been right about cream since before you could reach the oven, dear."],
      ["smile", "Something sweet and creamy, then. If we both go quiet at the same time, you have won.", true],
    ],
  },
  elvin_tayla: {
    title: "The Pineapple Duet",
    lines: [
      ["happy", "This young lady writes a song faster than I can comb my hair."],
      ["smile", "His hair takes four hours. I finished an album.", true],
      ["calm", "We are stuck on the last verse. It needs something sunny, sweet, and a little sharp."],
      ["awe", "Pineapple! It rhymes with absolutely nothing. It is perfect.", true],
    ],
  },
  buddy_emerald: {
    title: "The Hot Sauce Summit",
    lines: [
      ["happy", "My friend here says that his spice mix is hotter than mine."],
      ["smug", "I did not say it. I threw it. It is in your hair.", true],
      ["shock", "That explains the tingling!"],
      ["happy", "One dish, real fire, good and salty. The first one to reach for the milk pays the bill.", true],
    ],
  },
  papa_basil: {
    title: "Episode One Hundred",
    lines: [
      ["happy", "It is our one hundredth episode, and we promised everybody a burger the size of a hat."],
      ["calm", "I measured the hat. It is a very large hat.", true],
      ["smug", "The beef has to be perfect. Savory to the moon, nicely salted, zero excuses."],
      ["smile", "And please do it in one take. I am out of clean shirts.", true],
    ],
  },
  banchan_kimchi: {
    title: "The Jar with a Name",
    lines: [
      ["awe", "This is Princess. She is a jar of kimchi, and she is four months old. Listen, she is bubbling!"],
      ["happy", "Good kimchi is alive. It has moods. On Mondays it is very sour, and I understand it completely."],
      ["smile", "Cook with it as you would with a friend. Hot, sour, savory. And leave me the last spoonful of juice."],
    ],
  },
  renjana_vanilla: {
    title: "The Sweet Final",
    lines: [
      ["calm", "Three hundred people wanted to stand where you are standing. Half of them forgot to heat the oven."],
      ["smug", "The final is always sweet, because sweet hides nothing."],
      ["smile", "Vanilla. Truly sweet, with something rich to hold it up. Breathe out. Then begin."],
    ],
  },
  kiano_matcha: {
    title: "The Long Way Home",
    lines: [
      ["calm", "I walked here. It took eleven hours. There was a nice dog."],
      ["smile", "People ask what I think about when I am quiet. Mostly tea."],
      ["calm", "Matcha, if you have it. Quite bitter, just a little sweet. I will hold the door for whoever comes next."],
    ],
  },
  nobi_crab: {
    title: "The Crab and the Moon",
    lines: [
      ["calm", "A crab once told me: do not cover me with sauce. I was very tired. But the crab was right."],
      ["smile", "My old teacher hid the best crab behind the rice. I found it after nine years."],
      ["happy", "Let it be sweet. Let it be deep. And let everything else keep its voice down."],
    ],
  },
  jimmy_olives: {
    title: "The Family Business",
    lines: [
      ["awe", "Olives! My whole family is named after these. Well, nearly. It is a long story with a donkey in it."],
      ["smile", "Good olives need no help, only company. Something salty, something bitter, and a bit of sunshine."],
      ["happy", "Toss it all together with your hands. Wash them first. Then toss it like you mean it."],
    ],
  },
  sanjit_tamarind: {
    title: "The Teacher's Lunchbox",
    lines: [
      ["smile", "In my bag there is a lunchbox. In the lunchbox there is always a surprise. Today it is empty. Surprise!"],
      ["calm", "Tamarind is a strict teacher. Too little, and it sulks. Too much, and you sulk."],
      ["happy", "Sour first, then heat, then a quiet sweetness at the end. You have all my trust. And my spoon."],
    ],
  },
  gordo_noir: {
    title: "Teacher and Pupil",
    lines: [
      ["calm", "He taught me everything. How to cook. How to shout. How to whisper to a sauce."],
      ["smug", "You shouted before you came to me. I taught you the pauses.", true],
      ["angry", "There are no pauses in my kitchen!"],
      ["smile", "You see? One dish, please. Deep, well salted, with a bitter thread. And after the first bite, a pause.", true],
    ],
  },
  wok_kiano: {
    title: "Lunch on the Film Set",
    lines: [
      ["happy", "We are making a film! I jump off a building, and he catches me."],
      ["calm", "I do not think I can catch him.", true],
      ["smug", "He is very modest. We need real food for the whole crew. Savory, big, with a kick like a stunt car."],
      ["smile", "And thank you for cooking. It is a kind thing to do.", true],
    ],
  },
  nella_chocolate: {
    title: "The Darkest Square",
    lines: [
      ["calm", "I have a confession. There is a bar of chocolate in my handbag. And in my coat. And in my hat."],
      ["smile", "The dark kind, darling. The kind you eat on the stairs, with the lights off and the door closed."],
      ["awe", "Make it sweet, and make it bitter, and do not let either of them win."],
    ],
  },
  dash_gochujang: {
    title: "The Red Spoon",
    lines: [
      ["smug", "I put this paste on pizza. On apples. On a birthday cake. One of those was a mistake. Not the apples."],
      ["calm", "People wait for permission to mix things. Nobody is going to send you a letter."],
      ["happy", "Gochujang. Hot, savory, a touch sweet. Surprise me, and I will do the dishes. Maybe."],
    ],
  },
  jiroku_kombu: {
    title: "Water, Kelp, Patience",
    lines: [
      ["calm", "My best pupil cooked this stock for eleven years. Then I said: yes. We were both very moved."],
      ["calm", "It is only water and kelp. So there is nowhere to hide."],
      ["smile", "All the depth you have, and salt like a calm sea. I will wait. I am good at waiting."],
    ],
  },
  joselito_squid: {
    title: "The Pan as Wide as a Door",
    lines: [
      ["happy", "Look outside! That is my pan. We needed six people and a very brave truck."],
      ["smile", "A dish without friends around it is only warm food. With friends, it is a party."],
      ["calm", "Squid for the pan. Savory, and salty like the harbor. You cook it, and I carry it to the neighbors."],
    ],
  },
  foama_passion: {
    title: "Thunder in a Spoon",
    lines: [
      ["happy", "Listen to this fruit. It crackles! I recorded it and played it at my birthday."],
      ["calm", "In my laboratory we turned it into thunder. The neighbors moved away."],
      ["awe", "Very sour and very sweet, both at full volume. I want my eyebrows to meet each other."],
    ],
  },
  browning_coffee: {
    title: "An Alarm Bell with Milk",
    lines: [
      ["shock", "Did you know that coffee is the seed of a fruit? I have not slept since I found out!"],
      ["calm", "Bitterness is an alarm bell. The art is to ring it so nicely that people ask for more."],
      ["smug", "Coffee, properly bitter, with some sweetness to hold its hand. For science, of course."],
    ],
  },
  elvin_peanut: {
    title: "The Golden Sandwich",
    lines: [
      ["smile", "Peanut and something sweet. That is all I ever asked of this world. That, and a golden piano."],
      ["sad", "My tailor said no. My manager said no. My band said no, and then they ate it all."],
      ["happy", "You look like a person who says yes. Nutty, sweet, savory. Fry it until it hums."],
    ],
  },
  marta_mango: {
    title: "Two Centimeters",
    lines: [
      ["calm", "A mango has one flat stone and two good sides. Like most of my neighbors."],
      ["smug", "Each cube is two centimeters wide. I brought a template. I also brought a second one, for you."],
      ["smile", "Very sweet, with a light tart edge, and nothing dripping on the tablecloth."],
    ],
  },
  juno_renjana: {
    title: "The Two Judges",
    lines: [
      ["calm", "We have judged nine hundred dishes together. We have agreed on four."],
      ["smug", "Three. The soup was a misunderstanding.", true],
      ["calm", "Duck. Deep and savory, with serious heat."],
      ["smile", "And on a clean plate. If we agree tonight, somebody has to write it down.", true],
    ],
  },
  wolfie_lobster: {
    title: "A Lobster in a Bow Tie",
    lines: [
      ["happy", "Tonight I cook for nine hundred people in evening dress. And one dog. The dog has a manager."],
      ["calm", "Under lights that bright, food has to be simple. It is the only thing in the room that is not acting."],
      ["smile", "Lobster, naturally sweet, deeply savory. Give it a little elegance. It has earned it."],
    ],
  },
  maximo_vinegar: {
    title: "A Barrel for Every Birthday",
    lines: [
      ["calm", "When a child is born in my village, we do not plant a tree. We fill a barrel."],
      ["awe", "Twenty-five years later, one drop. You close your eyes, and you see your aunt on a bicycle."],
      ["smile", "Old vinegar, sharp and wise, over something savory. Careful. You are cooking with time."],
    ],
  },
  gouda_brie: {
    title: "The Encore",
    lines: [
      ["awe", "Three encores! The lights went out, and they were still singing. I cried into a cracker."],
      ["calm", "After the noise I want something soft. Something that does not need a costume."],
      ["smile", "Brie. Savory, a bit salty, a little sweet, like a lullaby. And two spoons. One is for the drummer."],
    ],
  },
  saul_maple: {
    title: "The Second Handshake",
    lines: [
      ["smug", "I have a very good memory for crusts. For faces, less so."],
      ["calm", "A sweet crust is a promise. Most people break it before the oven is warm."],
      ["smile", "Maple syrup. Sweet from end to end, with one dark, bitter note to keep it honest. My hand is ready."],
    ],
  },
  rojak_merlin: {
    title: "The Magic Pinch",
    lines: [
      ["awe", "There it is. The little white crystals. Quick, stand up straight!"],
      ["happy", "Some people are afraid of it! Some people are also afraid of umbrellas indoors!", true],
      ["smug", "One small pinch, and even a sad soup starts to hum."],
      ["smile", "Full savory power, good and salty. And sharpen your knife, I can hear it crying!", true],
    ],
  },
  nobi_jiroku: {
    title: "Two Old Friends",
    lines: [
      ["happy", "My old friend never leaves his kitchen. I never stay in mine. We meet in the middle, and we argue."],
      ["calm", "He puts chili on tuna.", true],
      ["smile", "A little chili!"],
      ["calm", "Then show us both. Deep as the sea, and only as much heat as the fish allows.", true],
    ],
  },
  rune_foama: {
    title: "The Forest and the Foam",
    lines: [
      ["calm", "He wants to turn it into foam. I want to leave it on the tree."],
      ["happy", "What if we turn the tree into foam?", true],
      ["shock", "He means it. He has a machine."],
      ["calm", "Bitter and sour, please, clean as cold morning air. For once, we agree. Nearly."],
    ],
  },
  beau_caviar: {
    title: "The Golden Elbow",
    lines: [
      ["smug", "Today I season with caviar. One pearl at a time."],
      ["calm", "My assistant counts them. My assistant has been counting since Tuesday."],
      ["smile", "Very salty, very savory, very slow. Put the plate under the elbow, and do not breathe."],
    ],
  },
  joselito_saffron: {
    title: "Sunday for the Whole Town",
    lines: [
      ["awe", "Saffron! The flower opens for one morning, and for that one morning the whole village gets up."],
      ["happy", "The long tables are out. The mayor is peeling onions. Somebody brought a trumpet."],
      ["smile", "Savory and golden, a little bitter at the edge, like a good sunset. Nobody eats alone today."],
    ],
  },
  noir_truffle: {
    title: "The Dog Knows",
    lines: [
      ["calm", "I follow a dog through the forest. She finds more flavor before breakfast than I found in ten years."],
      ["smug", "A truffle does not need gold. It does not need foam. It needs you to get out of the way."],
      ["smile", "As savory as the earth goes, with that bitter shadow. Show it some respect."],
    ],
  },
  gordo_wagyu: {
    title: "The Last Exam",
    lines: [
      ["calm", "Years ago I asked a cook for one good egg. I still think about that egg."],
      ["smug", "This is the other end of the road. The finest beef there is. You can ruin it in nine seconds."],
      ["smile", "Full depth. Salt it properly. Then put down the pan, step back, and be proud. I mean it."],
    ],
  },
  nobi_urchin: {
    title: "Gold from the Cold Sea",
    lines: [
      ["calm", "It has a hundred needles and one soft heart. I know some chefs like that."],
      ["smile", "The first time I tasted it, I forgot the address of my own restaurant."],
      ["awe", "Deep and sweet, like the sea telling you a secret. Please do not talk over it."],
    ],
  },
  tayla_yuzu: {
    title: "The Last Song of the Tour",
    lines: [
      ["sad", "One hundred and fifty shows. Tonight is the last one, and I cannot find my other glove."],
      ["calm", "I want to end on a high note. Something bright that makes the back row sit up."],
      ["happy", "Yuzu. Really sour, and sweet enough to sing along. If it works, this table gets a song of its own."],
    ],
  },
};

export const STAR_TEXTS: Readonly<Record<StarKey, StarTexts>> = {
  gordo: {
    yes: ["smug", "Good. I like nerve. Table for one, and nobody touches my egg timer."],
    no: ["calm", "Honest, at least. Come and find me when you are hungry for it."],
    won: [
      ["awe", "That... is stunning. Seasoned, balanced, cooked with a heart. Do not change a single thing."],
      ["happy", "Finally! A cook! I was about to give up on this entire street."],
    ],
    close: ["smug", "So close it hurts. The idea is right. The finish is still in bed."],
    lost: ["angry", "No. No, no, no. This plate is asking for its mother."],
    left: ["angry", "I have grown a beard waiting for this. A beard! Good night."],
  },
  rojak: {
    yes: ["happy", "Good, good! I sit here. I put my foot on the chair. Now I judge."],
    no: ["sad", "Aiyo. Then I will go home and eat toast like a sad person."],
    won: [
      ["awe", "Wah. I close my eyes and I hear the wok singing. You have made your uncle very proud."],
      ["happy", "So good that I forgot to complain. This never happens. Write down the date!"],
    ],
    close: ["smug", "Not bad, not bad. One more step and it is a proper dish, not a cousin of one."],
    lost: ["shock", "Who taught you this? A video? It was a video. I knew it."],
    left: ["sad", "I waited so long that my noodles at home have grandchildren. Goodbye."],
  },
  jimmy: {
    yes: ["happy", "Lovely stuff! I will grab a seat and tear up some bread while I wait."],
    no: ["smile", "No worries at all. Another day, another salad."],
    won: [
      ["awe", "Oh, that is beautiful. Fresh, punchy, dead simple. My kids would fight over this."],
      ["happy", "Yes! That is what I am talking about. Real food, real people, real quick."],
    ],
    close: ["smile", "Nice! Really nice. A touch more of what we talked about and you have a winner."],
    lost: ["sad", "Hmm. My heart says yes, but my fork has put itself down."],
    left: ["calm", "I am so sorry, I have to dash. I have fifteen minutes for a whole dinner."],
  },
  nella: {
    yes: ["smile", "Wonderful. I will sit by the window and look mysterious until it is ready."],
    no: ["sad", "Then it will be cold toast in the moonlight. I do look good in moonlight."],
    won: [
      ["awe", "Oh. Oh, my. Turn down the lights, I want to be alone with this plate."],
      ["happy", "I came for a taste and I am leaving with a memory. And with the spoon, darling."],
    ],
    close: ["calm", "It whispers, darling. I hoped it would sing. But what a pretty whisper."],
    lost: ["sad", "Some meals are for eating and some are for forgetting. I shall forget this one gently."],
    left: ["calm", "The moon has moved on, and so must I. Goodbye, little kitchen."],
  },
  buddy: {
    yes: ["happy", "That is what I like to hear! I will park the car. It takes two streets."],
    no: ["sad", "My shades are fogging up. That is not steam. I am emotional."],
    won: [
      ["shock", "WOW! My taste buds just high-fived each other! You are going on the map!"],
      ["happy", "Three napkins. THREE! Somebody hug this cook before I do it twice!"],
    ],
    close: ["smile", "So close I could honk! A little more thunder and this place gets its own billboard."],
    lost: ["sad", "Hey, every engine stalls sometimes. Mine did. Twice. On the way here."],
    left: ["calm", "The road is calling, my friend. It says my lunch is somewhere else."],
  },
  julienne: {
    yes: ["happy", "Splendid! I shall sit right here and pretend that I am not watching."],
    no: ["smile", "Never mind, dear. Even I have days on which I only boil an egg."],
    won: [
      ["awe", "Magnificent! You were not afraid at all, and one can taste it."],
      ["happy", "I would like to applaud, but I refuse to put down the fork."],
    ],
    close: ["smile", "Very nearly, dear! Keep the courage, add a little more patience."],
    lost: ["calm", "Well! We have learned something today. I am not sure what, but we have learned it."],
    left: ["sad", "I must be off. My soufflé waits for no one, and it has been waiting since noon."],
  },
  beau: {
    yes: ["smug", "Good. I will sit in the light. The light likes me."],
    no: ["calm", "Fine. The elbow rests today."],
    won: [
      ["awe", "I take off my sunglasses. This happens once a year. Look at my eyes. They are wet."],
      ["smug", "I did not add salt. Do you understand what that means? I did not add salt."],
    ],
    close: ["calm", "Good pose. Good plate. But the two have not met yet."],
    lost: ["sad", "Even my elbow cannot save this one. It has tried. Look, it is tired."],
    left: ["smug", "I have been still for so long that a pigeon sat on me. I am leaving. So is the pigeon."],
  },
  noir: {
    yes: ["smile", "Good. Take your time. I have been angry for forty years, I can wait ten minutes."],
    no: ["calm", "Knowing when to say no is also cooking."],
    won: [
      ["awe", "I have nothing to say. Do you know how long it took me to be able to say that?"],
      ["smile", "This is it. No tricks. It is the plate I would cook for myself if nobody was looking."],
    ],
    close: ["calm", "You were almost brave. Almost is the most painful word on a menu."],
    lost: ["angry", "You cooked for the guest you imagined, not for the one who sits here. Again. Tomorrow."],
    left: ["calm", "I left many kitchens in my life. This one is a pity."],
  },
  wolfie: {
    yes: ["happy", "Fantastic! I will tell the driver to circle the block. He loves circling."],
    no: ["smile", "No problem! Then they get tiny pizzas again. Nobody has ever cried about that. Well, one."],
    won: [
      ["awe", "Ladies and gentlemen, the winner is... this plate! I would like to thank the kitchen!"],
      ["happy", "I have fed half of all the film stars there are, and nobody ever got this. I am keeping it."],
    ],
    close: ["smile", "A nomination! A very good one. The trophy goes to somebody with a little more seasoning."],
    lost: ["sad", "Hmm. This one goes to the after-party of the after-party. By the back door."],
    left: ["calm", "The limousines are honking. When the limousines honk, the chef must run."],
  },
  saul: {
    yes: ["smug", "Right. I will be over there, looking at your bread."],
    no: ["calm", "Fair enough. Better an empty plate than a soft bottom crust."],
    won: [
      ["smile", "Give me your hand. No, the other one, that one is holding a pan. There. Well done."],
      ["awe", "Look at that. Look at it! I have waited eleven years to say this: I have no notes."],
    ],
    close: ["calm", "Good flavor. Nice shape. It needed two more minutes, and so did you."],
    lost: ["smug", "It is brave to serve that. I admire brave. I do not eat brave."],
    left: ["calm", "By now I could have proved a dough. Twice."],
  },
  merry: {
    yes: ["happy", "How kind. I shall sit up straight and be no trouble at all."],
    no: ["smile", "Quite all right, dear. I always carry a biscuit in my handbag."],
    won: [
      ["awe", "Oh, my word. That is simply perfect. I may need a second slice. For my notes."],
      ["happy", "Scrumptious! And such a neat plate. Your grandmother would be very proud."],
    ],
    close: ["smile", "Very nice, dear. The flavor is lovely, it is only a little shy."],
    lost: ["calm", "You have clearly worked very hard. Shall we have a cup of tea instead?"],
    left: ["calm", "I am afraid the last train goes at six, and it does not wait for pudding."],
  },
  maximo: {
    yes: ["happy", "Beautiful! I sit, I wait, I listen to the pan. A pan is a radio, you know."],
    no: ["sad", "Then this story has no last page. It is sad. But sad stories are also stories."],
    won: [
      ["awe", "I am seven years old again. I am under the kitchen table, stealing cheese. Thank you."],
      ["happy", "This plate must go into a museum! No. Wait. I have eaten it. The museum is closed."],
    ],
    close: ["smile", "A wonderful story! But you stopped one page before the kiss."],
    lost: ["sad", "Something fell, and this time it is not beautiful. We will tell nobody."],
    left: ["calm", "I waited like cheese waits. But cheese has thirty months, and I have a train."],
  },
  foama: {
    yes: ["happy", "Excellent! I will measure the silence while I wait. It is very good here."],
    no: ["calm", "A negative result is also a result. I will publish it."],
    won: [
      ["awe", "My tongue has a question, and the question is: why did I ever build the machine?"],
      ["happy", "Nothing floats, nothing smokes, nothing trembles, and it is brilliant. I have to sit down."],
    ],
    close: ["smile", "Fascinating! Ninety percent wonder, ten percent soup."],
    lost: ["shock", "The dish has disappeared, and only the taste is left. Usually I want the opposite."],
    left: ["calm", "My bubble is about to pop, and I have to be there for it. Goodbye."],
  },
  rune: {
    yes: ["smile", "Good. I will wait outside with the snails. They are good company."],
    no: ["calm", "Then I will eat the hedge. It is a fine hedge."],
    won: [
      ["awe", "I can hear the forest. It is very quiet, and it says thank you."],
      ["happy", "You cooked what is really here. That is the hardest thing to find."],
    ],
    close: ["calm", "It grows in the right direction. It needs one more week of sun."],
    lost: ["sad", "This was picked too early, or thought about too long."],
    left: ["calm", "The tide is out, and the beach is full of lunch. I have to go."],
  },
  nobi: {
    yes: ["happy", "Thank you. I will sit on this side. Then on the other side. I like both."],
    no: ["smile", "No problem. The sea is patient, and so am I."],
    won: [
      ["awe", "Two oceans, one plate. I have looked for this for forty years, and it was on your corner."],
      ["happy", "May I have this recipe? I will trade you a very good roof."],
    ],
    close: ["smile", "The boat is in sight of the harbor. One more stroke of the oar."],
    lost: ["sad", "This fish has traveled far and arrived tired."],
    left: ["calm", "My ship leaves with the tide. Next time, we will both be faster."],
  },
  jiroku: {
    yes: ["calm", "Good. I will sit. My back is straight, and I have all day."],
    no: ["calm", "No is a clean word. I respect it."],
    won: [
      ["awe", "...Hm. Yes. In sixty years I have said this nine times. Yes."],
      ["smile", "Tomorrow I will go back to my kitchen and practice. You have made me feel young."],
    ],
    close: ["calm", "Good. Now make it ten thousand times more. Then come and see me."],
    lost: ["calm", "You added one thing too many. It was the hurry."],
    left: ["calm", "I am patient. But my rice is not."],
  },
  dash: {
    yes: ["happy", "Yes! No tablecloth, please. I spill on purpose."],
    no: ["calm", "Fine. I respect a kitchen that closes when it wants to."],
    won: [
      ["shock", "What. What is this. Why is this so good? I am angry about how good this is."],
      ["happy", "That breaks at least three rules. I counted. I would like to break them again."],
    ],
    close: ["smile", "So near. It wants to misbehave. Let it."],
    lost: ["sad", "I have cooked mistakes. I have served some of them. This one, we bury together."],
    left: ["calm", "I have to go. I left something fermenting in a taxi."],
  },
  marta: {
    yes: ["smile", "Lovely. I will use the time to fold your napkins into swans."],
    no: ["calm", "Of course. One should never cook with a crooked apron."],
    won: [
      ["awe", "I would not move a single crumb. And I have moved a great many crumbs."],
      ["happy", "This is going into the good album. The one with the ribbon."],
    ],
    close: ["calm", "Very good. It is only half a centimeter away from wonderful."],
    lost: ["calm", "I am going to say one nice thing. The plate is very clean on the underside."],
    left: ["calm", "I have left you a list. Point one: the clock."],
  },
  raya: {
    yes: ["happy", "Yes! I will set the table, call my mom, and be right back!"],
    no: ["smile", "Totally fine! I have crackers, I have cheese, I have a plan!"],
    won: [
      ["awe", "Oh my gosh. Nobody move. I have not been quiet for this long since school."],
      ["happy", "That took how long? And it tastes like THAT? I am telling every person I know!"],
    ],
    close: ["smile", "Almost there! One more good shake of the pan and I would do a cartwheel."],
    lost: ["sad", "Oh, sweetie. We have all been there. I once burned a salad."],
    left: ["shock", "Is that the time? The groceries! The ice cream! I have to run!"],
  },
  gardenia: {
    yes: ["happy", "Marvelous! I will put these flowers in water. All ninety of them."],
    no: ["smile", "Not to worry. I will tell everybody that it was meant to be a picnic."],
    won: [
      ["awe", "Now that is what I call a lunch. Nobody will leave my garden before Tuesday."],
      ["happy", "I could not love it more. I am bringing you a hydrangea as tall as a horse."],
    ],
    close: ["smile", "So good! Next time, a little more sunshine on it, and it is party food."],
    lost: ["calm", "Let us give it to the neighbors. Not the nice ones."],
    left: ["sad", "My guests are already dancing, and there is nothing on the table yet. I must fly."],
  },
  emerald: {
    yes: ["happy", "Yeah! I will stand back here. For safety. Yours, not mine."],
    no: ["sad", "Not even one little pinch? All right. I will season the sidewalk."],
    won: [
      ["shock", "Whoa! Did you feel that? The windows did! That is a flavor with its own weather!"],
      ["happy", "Kick, crackle, wonderful! I want to throw my hat, but I need it for the soup."],
    ],
    close: ["smile", "Nice spark! Now give me the whole firework."],
    lost: ["sad", "I threw everything I had at it. It just sat there."],
    left: ["calm", "The spice train leaves on time, folks. I am holding the ticket in my teeth."],
  },
  browning: {
    yes: ["happy", "Splendid! I will start all three of my stopwatches."],
    no: ["smile", "Interesting. I will put that in the column called \"Hm\"."],
    won: [
      ["awe", "Hypothesis: this is delicious. Experiment: I ate it. Conclusion: I want another experiment."],
      ["happy", "I have a chart for this. The line leaves the paper on the upper right!"],
    ],
    close: ["smug", "Correct method, small error in the result. I will accept it with half a smile."],
    lost: ["calm", "A failed experiment is still a good story. I will use the oven gloves to tell it."],
    left: ["calm", "According to my thermometers, all eleven, my patience is done in the middle."],
  },
  papa: {
    yes: ["happy", "Yes! I will just sit here and knead something. I always have dough with me."],
    no: ["smug", "All right. I respect that. I will go home and build an oven."],
    won: [
      ["awe", "Close the shop. Close all the shops. Nobody needs to buy anything ever again."],
      ["happy", "Listen to that crunch. Do you hear it? That is the sound of somebody who cares."],
    ],
    close: ["smile", "This is good. It is really good. But I have met its big brother."],
    lost: ["sad", "I can taste the shortcut. It went right past the flavor."],
    left: ["calm", "My sourdough called. It is hungry, and it gets rude."],
  },
  basil: {
    yes: ["smile", "Great. I will sit here and describe everything in a calm voice."],
    no: ["calm", "That is all right. Every good story has a scene like this in the middle."],
    won: [
      ["awe", "That is exactly how it tasted in my head when I was nine. Roll the credits."],
      ["happy", "Not a crumb left, and I am not even sorry. I would watch the second part right now."],
    ],
    close: ["smile", "A very good first take. I would keep it for the extras."],
    lost: ["sad", "Some meals should stay in the cartoon. We were brave to check."],
    left: ["calm", "And... cut. The light is gone, and so is my lunch break."],
  },
  joselito: {
    yes: ["happy", "Yes, my friend! I will invite some people. Do not worry. Only the street."],
    no: ["smile", "Then you sit, and I cook for you! Next time, we change places."],
    won: [
      ["awe", "This plate could stop an argument between two villages. I have seen it happen."],
      ["happy", "Bravo! Come out of the kitchen, everybody wants to embrace you. Everybody!"],
    ],
    close: ["smile", "Good, good! It has the heart. Now give it the salt of a long day."],
    lost: ["calm", "We learn, we laugh, we wash the pan. Tomorrow it is hungry again."],
    left: ["sad", "They need me at the big pan, my friend. Hungry people cannot wait, and they are many."],
  },
  banchan: {
    yes: ["happy", "Yay! I will clear some space. Oh. There is no space. I will hold everything."],
    no: ["smile", "That is okay! Take a bowl. Take two. You look tired, dear."],
    won: [
      ["awe", "So delicious! I am so happy that my flower is wobbling!"],
      ["happy", "Wow, wow, wow! Give me the plate. I want to say thank you to it."],
    ],
    close: ["smile", "Mmm, good! One more little bowl of love and it is perfect."],
    lost: ["sad", "Oh no. It is a little bit sad. Shall we give it a hug and some sesame?"],
    left: ["calm", "My jars are singing without me. I have to go home and join in."],
  },
  sanjit: {
    yes: ["happy", "Very good. I will sit here and smell quietly."],
    no: ["calm", "There is no hurry. A curry is always better on the second day, and so is a promise."],
    won: [
      ["awe", "Every spice came to the party, and nobody shouted. This is mastery, my friend."],
      ["happy", "I have taught this for forty years, and today I am the student. Well done!"],
    ],
    close: ["smile", "Very nice. One spice is still standing at the door. Invite it in."],
    lost: ["calm", "The heat came first and the flavor missed the bus. It happens to all of us."],
    left: ["calm", "My onions are turning golden at home. One must never keep golden onions waiting."],
  },
  merlin: {
    yes: ["happy", "Wonderful! I will juggle the chopsticks. Do not look, it makes me nervous!"],
    no: ["smile", "No? Then I will chop some air. It is very fresh today!"],
    won: [
      ["shock", "Hey! Who put fireworks in my mouth? You did! Bravo!"],
      ["happy", "If you can cook like this, I can retire! But I will not. I have more jokes!"],
    ],
    close: ["smile", "Almost! That was a good joke with a slow ending. Quicker next time!"],
    lost: ["sad", "This one needs a cleaver. Not for the food, for the recipe."],
    left: ["calm", "I have cut everything in reach, even the bill. Time to go!"],
  },
  juno: {
    yes: ["calm", "Good. Do not smile. We have not started yet."],
    no: ["calm", "A wise decision. Fear is also an ingredient."],
    won: [
      ["awe", "...... You may keep the apron."],
      ["smile", "I am smiling. Do not tell anybody. They would never believe you anyway."],
    ],
    close: ["calm", "You are three steps from the top. The third one is the highest."],
    lost: ["angry", "Put down the spoon. Look at the plate. Now tell me what you were thinking."],
    left: ["calm", "Time is up. Hands off the pan."],
  },
  renjana: {
    yes: ["smile", "Good. I will have my notebook ready. It has lines. I like lines."],
    no: ["calm", "Understood. An honest no is neater than a crooked yes."],
    won: [
      ["awe", "Balanced. Clean. Exact. I looked for a mistake, and I am disappointed to have found none."],
      ["happy", "I am closing the notebook. That is the highest grade I have."],
    ],
    close: ["smug", "Eight out of ten. The other two slid off the plate."],
    lost: ["calm", "The idea is sweet. The layers are having an argument."],
    left: ["calm", "Sugar does not wait, and neither do I. Goodbye."],
  },
  sasti: {
    yes: ["happy", "Good child. I will sit here and pretend to read."],
    no: ["smile", "No matter. Rest your hands. The pan will still be there tomorrow."],
    won: [
      ["awe", "That is how my mother stirred it. I did not think I would taste that again."],
      ["happy", "Page four thousand and one! I am writing your name at the top, in my best handwriting."],
    ],
    close: ["smile", "Nearly, child. You left when it was about to become friends with you."],
    lost: ["calm", "You hurried, and it noticed. We will do it again, slowly, together."],
    left: ["sad", "The rice at home is ready, child, and an old woman keeps her promises to rice."],
  },
  elvin: {
    yes: ["happy", "Thank you, thank you kindly. I will hum until it is ready."],
    no: ["sad", "Then I will sing the blues on your doorstep. In the key of hunger."],
    won: [
      ["awe", "Mercy! My knees are shaking, and for once I am not doing it on purpose."],
      ["happy", "The band is standing up. The pans are standing up. Encore, darling, encore!"],
    ],
    close: ["smile", "Mighty fine! It has the rhythm. It only missed one little beat."],
    lost: ["sad", "Well, I have had hits and I have had flops. This one goes on the back of the record."],
    left: ["calm", "The show starts at eight, and the crowd is calling. Elvin has left the restaurant."],
  },
  tayla: {
    yes: ["happy", "Yes! I will write the chorus while you cook. Please make a lot of noise."],
    no: ["sad", "Okay. This is going to be a very quiet song."],
    won: [
      ["awe", "I just got goosebumps. Does anybody have a guitar? Quick, before it cools down!"],
      ["happy", "This is a love song now. I had a sad one ready, and I am throwing it away!"],
    ],
    close: ["smile", "The verse is great. The chorus needs one more try. I know that feeling."],
    lost: ["sad", "I will change your name in the song. I always do."],
    left: ["calm", "I waited three verses and a bridge. That was my song about waiting."],
  },
  kiano: {
    yes: ["smile", "Thank you. That is very kind. I will sit in the corner. I like the corner."],
    no: ["smile", "No problem at all. Have a good day. Really."],
    won: [
      ["awe", "Whoa... I mean, thank you. This made my whole week."],
      ["smile", "You put something good into the world today. I will wash my plate."],
    ],
    close: ["calm", "It is good. I like it. I think you like it a bit less than I do, and that is okay."],
    lost: ["calm", "Hey. It is only one plate. You will cook thousands. I am still on your side."],
    left: ["calm", "I have to catch a bus. Somebody else is driving it, so it will be fine."],
  },
  gouda: {
    yes: ["happy", "Bravo! I will change into my waiting costume. It has a clock on it."],
    no: ["sad", "Then the curtain falls. Dramatically. Watch me leave. Slowly."],
    won: [
      ["shock", "Stop the music! No, start it again! This needs an entrance, a choir, and smoke!"],
      ["awe", "My sweets, I have worn cheese, bread, and a chandelier. I would wear this."],
    ],
    close: ["smile", "It has the voice. It still needs the shoes."],
    lost: ["sad", "The audience is confused. The audience is me."],
    left: ["smug", "A star is never late. But your dinner is. Farewell!"],
  },
  wok: {
    yes: ["smile", "That is the spirit. I will do some push-ups. Tell me when."],
    no: ["sad", "Do you hear that? That was my stomach. It will forgive you. I will talk to it."],
    won: [
      ["awe", "I just had to flex. I am sorry about the shirt. That was a champion of a dish."],
      ["happy", "YES! Tell your pan that it is strong. Tell it that I said so!"],
    ],
    close: ["smile", "Good fight! It went the full distance. Two more reps and it is a champion."],
    lost: ["calm", "Everybody drops the weight once. You pick it up. That is the whole secret."],
    left: ["calm", "Meal number four starts without me. That has never happened before."],
  },
};
