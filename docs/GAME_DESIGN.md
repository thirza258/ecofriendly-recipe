# DinnerBits — Game Design

## Vision

The player is a chef who understands ingredients, not a cook following named recipes. Guests describe what they crave using flavor language; the player translates that into a dish, balances six flavor dimensions, and serves it before patience runs out.

Success feels like a cozy indie restaurant sim: a warm room, small character stories, a satisfying cooking loop, and visible restaurant growth.

## Pillars

1. **Read the craving.** Every guest has a real internal target profile, and every riddle is generated from that profile.
2. **Flavor is the puzzle.** Ingredient choice, quantity, freshness, pairings, and conflicts all matter.
3. **A living restaurant.** Guests enter, sit, wait, react, and return; time of day, weather, lights, and small animations make the room feel alive.
4. **Grow without losing the plot.** Upgrades, staff, levels, events, and stars expand the restaurant while flavor deduction stays central.
5. **Respect the player's time.** Local-first saves, pause/speed controls, reduced motion, and no mandatory network calls.

## Starting configuration

| Feature | Start |
| --- | --- |
| Seats | 8 (expandable to 10) |
| Max active guests | 8+ (roster-limited; 10 seats) |
| Cooking stations | 2 (expandable to 4) |
| Pantry categories | 10 |
| Initial ingredients | 20 |
| Total ingredients | 90 |
| Day | 08:00–22:00 game time (2 game minutes per real second at 1×) |
| Coins | 500 |
| Reputation | 0 · 1 star · level 1 |
| Staff | none |

## Four-pane gameplay screen

### 1. Dining Room

- Eight (later ten) seat cards laid out as restaurant booths.
- Guests arrive with a walk-in animation, target-flavor speech bubble, patience bar, badges for regulars/special guests, and status markers for active stations.
- Clicking a guest selects them and opens a detail strip with the full riddle, target ranges, relationship note, and a **Cook order** or **Go to pot** action.
- Low patience turns the bubble and bar red; zero patience clears any associated pot and records a failure.
- After service, the guest shows a personality-specific reaction and grade before leaving.
- The room includes a wall with wainscoting, window sky by time of day, lights, shelves, plants, and rain for rainy events. Customers and furniture animate.

### 2. Cooking Station

- Each station is one active order. Empty stations list waiting guests so any station can take an order.
- Assemble up to 6 ingredients, each up to quantity 3, by dragging from the pantry or using the **+** buttons.
- Each ingredient card shows quantity, originality, and controls to increase/decrease/remove.
- Six live flavor rows show the predicted dish profile; target bands are overlaid for focus flavors.
- Live predicted target match, quality, conflicts, synergy labels, and notebook hints.
- Cooking runs asynchronously; other stations and guests keep moving. A ready dish can be served or discarded.
- Serving triggers evaluation, payment, reputation, relationship changes, achievements, and a service result card.

### 3. Pantry

- Search by name, category, or flavor; filter by all ten categories; sort by kitchen order, name, flavor, stock, cost, or freshness.
- Cards show stock available (minus quantities reserved in other station pots), freshness dot, seasonal badge, primary flavor values, and a subtle “craving” highlight when the ingredient carries a flavor in the selected guest's target.
- Click for the full ingredient inspector: story, flavor profile, freshness, stock cap, rarity, eco tags, cost, and add-to-pot action.
- Market modal sells stock in 1/5/10 bundles with small bulk discounts and a pantry cap.

### 4. Information

**Flavor Guide** — searchable flavor table (0–5 in six dimensions), locked/undiscovered ingredients, 40 pairing notes, kitchen wisdom, and discovery tracking based on ingredients actually cooked.

**Reputation** — star/level progress, 9 stat tiles, upgrade shop (9 upgrades with prerequisites and levels), staff (5 employees, 3 training levels, salaries), 18 achievements, and the wall of star guests.

**Served Log** — every dish with customer, request, ingredients, flavor profile vs. target, quality, score, grade, coins, patience, synergies, conflicts, feedback, and time. Filters for all/perfect/learning.

## Customer system

Each archetype has a fixed name, title, sprite, personality description, patience, difficulty, favorite/disliked flavors, tolerance, tip multiplier, unlock level, special status, and reaction pools. Thirty-six ordinary guests come to the restaurant. The first ten are:

| Guest | Personality | Patience | Difficulty |
| --- | --- | --- | --- |
| Mabel | Patient Grandma | 120s | Beginner |
| Theo | Hungry Student | 65s | Beginner |
| Poppy | Sweet Tooth | 95s | Intermediate |
| Enzo | Spice Lover | 85s | Intermediate |
| Ravi | Gourmet Traveler | 100s | Advanced |
| Vivienne | Food Critic | 90s | Advanced |
| The Veiled Guest | Mystery Customer | 80s | Intermediate |
| Jules | Food Blogger | 100s | Intermediate |
| Orla | Ingredient Collector | 110s | Advanced |
| Auguste | The Chef | 105s | Advanced |

The other twenty-six range from a harbor fisherman, a night nurse, and a mail carrier at level 1 to a retired pilot, an opera diva, and a prince in disguise at the highest levels. They speak only from their table: the dining room shows what they say in the detail strip, and nothing ever covers the kitchen.

Difficulties unlock across restaurant levels. Returning guests remember their last dish and score and may reference it. Loyalty grows with high scores and decays after poor ones; high loyalty adds a small bonus.

### Riddles

Riddles are rule-based, not LLM-generated. Focus flavors become adjective phrases at three strengths; disliked flavors add an avoidance line; templates vary by difficulty. Example:

> “I am looking for something warmly spicy, deeply savory, and pleasantly sweet. Please, nothing too bitter.”

The generated words and the hidden scoring target are derived from the same object; a test iterates every archetype and many seeds to assert that non-avoid hints point to real focus ranges and avoid hints point to low-target dimensions.

## Star guests

Now and then somebody famous walks in. The clock stops, and a scene covers the whole screen like in a visual novel: a large portrait, dialog that types itself, and an order for one very good dish. **Only star guests do this.** Everybody else keeps to the dining room.

- Thirty-six star guests appear in 79 scenes, and in ten of them two stars come together. They are affectionate parodies of famous cooks and celebrities with invented names, drawn as cartoons. Never use a real name, a real photo, or a known catchphrase.
- A star asks for certain flavors, often for a certain ingredient, and for a number of points. The player can **cook for them**, **raise the stakes** (8 points more for double the reward, and a loss of reputation on failure), **ask for a tip** (which ingredients fit, but then the stakes cannot be raised), or **turn them down** at no cost.
- The star then sits at a normal table with 165 seconds of patience. The table and the pot show the ingredient and the points.
- The dish decides how the scene ends: impressed (coins, reputation, often a rare ingredient as a gift), nearly good enough (up to 12 points short, a third of the coins), disappointed, or left hungry.
- Up to three moments a day, each with a chance of 80%, are spread over the opening hours. The very first star comes after three served plates. Scenes unlock with restaurant levels 1 to 8, and new faces come first.
- The points asked for can always be reached. The game searches for the best dish this kitchen can cook and stays at least 6 points below it.
- The wall of star guests under Reputation shows who has visited and their best dish.
- Settings has a switch for Story Mode. Custom games decide with their rules, under Events in the Configuration Studio.

## Orders, patience, and service

- One order per guest; one guest per station; one station per order.
- Patience drains only while waiting. Cooking and serving are real-time, but multiple orders can run simultaneously.
- If patience reaches zero, the guest leaves, reputation drops by 4, and any active dish becomes waste.
- Serving a dish while patience is high improves both the quality multiplier and the reward. A rejected dish (<25) pays nothing and can cost reputation.
- Patience, cooking, and time-of-day all scale together when game speed changes; pause and any modal stop the clock.

## Day cycle

1. **Opening** — a daily event is announced (or an ordinary day begins).
2. **Service** — arrivals, orders, cooking, serving, patience failures, market purchases.
3. **Closing** — when the player closes early or 22:00 arrives, waiting guests are counted as missed, active cooked dishes become waste, and staff salaries are paid.
4. **Report** — stars, satisfaction, revenue, ingredient costs, salaries, profit, served/perfect/missed, waste, eco score, reputation change, and notes.
5. **Next day** — freshness decays, the pantry manager restocks, seasonal ingredients rotate, and a new event may begin.

Ingredient freshness decays faster for seafood/meat, then dairy, produce/herbs, then dry goods. The Premium Refrigerator and Pantry Manager slow decay. Discounts for buying 5/10 help keep stock fresh.

## Economy and progression

- Reward = base dish price × score multiplier × quality × patience multiplier × personality tip × event/seasonal/upgrade multipliers, plus a perfect bonus.
- Revenue, tips, ingredient expenses, salaries, profit, and waste are tracked per day.
- Reputation gains depend on grade and special guests; decoration upgrades amplify positive gains.
- Restaurant levels: Tiny Kitchen → Cozy Restaurant → Neighborhood Favorite → Popular Bistro → Gourmet Kitchen → Famous Restaurant → Master Chef → Culinary Legend.
- Stars are a separate 1–5 reputation milestone track.
- Level-ups unlock new ingredients (with a free sample stock) and new customer archetypes.
- Achievements reward milestones and clean/perfect service; they persist in the save.

## Upgrades

Extra Tables (+2 seats, max 10 total), Better Stove (cook speed), Advanced Cooking Station (+1 station, up to 4), Larger Pantry (stock cap), Premium Refrigerator (freshness), Better Furniture (patience), Restaurant Decoration (reputation/rewards), Faster Service Counter (patience drain), Recipe Notebook (taste hints).

## Staff

Waiter (patience + reward), Pantry Manager (morning restock + freshness), Assistant Chef (score), Head Chef (more score), Cleaner (less waste/eco score). Each has a hiring cost, daily salary, three levels, and a training cost. Salaries are paid at close.

## Events and story

A seeded daily event system adds modifiers and flavor: Opening Day, rainy rush, local food festival, critic rumor (forces a critic visit), harvest morning, thin shelves, anniversary, heatwave, quiet evening, birthday reservation, market day, and starry night. Star guests, special guests, returning regulars, level milestones, and reports provide the story texture.

## Additional modes

- **Creative Kitchen** — all 90 ingredients unlimited, no timers or penalties, live flavor math, random dish generator, and a rerollable practice craving with “Taste & Judge”.
- **Challenges** — a deterministic Daily Craving seeded from the date, plus The Heatwave, The Garden Table, Midnight Dessert, and Ocean's Edge. Limited pantries, no timers, personal best saved locally.
- **Story Mode** — the main restaurant progression.
- **Custom Games** — the same restaurant with rules from a configuration profile. Eight save slots of their own, a visible seed, and optional systems that the Story does not use: weather, seasons, running costs and finance reports, skill paths, loyalty, turn-based or manual time, and content packages.
- **Scenarios** — custom games with a starting state, goals, and ways to lose. Eleven templates, and a creator for new ones.
- **Laboratory** (inside Creative Kitchen) — test one dish on up to eight guests, see how every number comes about, get calculated suggestions, and compare saved experiments.

Profiles, scenarios, and content are made in the **Configuration Studio**; see [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md). Story Mode, the Creative Kitchen sandbox, and Challenges always use the official rules.

## Controls and accessibility

- Click/tap a guest to select; click any guest action.
- Drag pantry cards into a station, or use the **+** button; ingredient quantities are button-controlled.
- Tab/Shift+Tab through controls, Enter/Space to activate, Escape to close a dialog or pause.
- Game speed 1×/1.5×/2×/3×, pause, reduced motion, UI scale, numeric flavor labels, always-on flavor names, master/music/SFX volumes.
- Original looping score “Cozy Ember” (warm jazz waltz) plus synthesized interaction sounds; music begins after the first user gesture.
- Mobile uses four bottom pane tabs and keeps every action touch-friendly; no screen requires drag-and-drop.
- Language can be changed from Settings or the main-menu selector; the `html lang` attribute and appropriate CJK/Devanagari font fallbacks update with it.

## Deliberate boundaries

The core loop, progression, persistence, backend API, all three modes, and six interface languages (English, Spanish, Indonesian, Japanese, Simplified Chinese, and Hindi) are implemented. Some long-form lore and previously saved log/reaction text may remain in English until it is regenerated or retranslated. Multiplayer and recipe collectibles remain future content.