# DinnerBits: Content and Settings Reference

This file is generated from the tables the game uses. Do not edit it by hand: run `npm run docs:reference` in `ecofriendly_frontend` after changing `paramRegistry.ts`, `contentSchema.ts`, `ruleEngine.ts`, or `goals.ts`. A test fails while it is out of date.

How the pieces fit together is explained in [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md) and [CONTENT_PACKAGES.md](CONTENT_PACKAGES.md).

Conventions:

- **ID**: letters, digits, `_`, `:`, `.`, and `-`, starting with a letter or digit, up to 80 characters. IDs are permanent.
- **Flavors**: `salty`, `sweet`, `sour`, `spicy`, `bitter`, `umami`.
- **Percentages** are written as fractions: `0.25` means 25%.
- **Times** are minutes after midnight: `480` means 08:00.
- **×1** is neutral for every multiplier.
- **expected** in the column “If missing”: the entry still loads, with a neutral value and a warning.
- Unknown fields are ignored. A value of the wrong type uses its default and is reported. A value outside its range is reported as an error, and the rules cannot be used until it is fixed.

## Content

### Flavor dimensions

Not part of content packages. Exactly these 6 entries exist; they can be changed but not added or removed.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `key` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `label` | text, up to 24 characters | expected | **Display name.** |
| `description` | text, up to 240 characters | expected | **Description.** |
| `color` | `"#rrggbb"` | expected | **Color.** |
| `icon` | `"salty"`, `"sweet"`, `"sour"`, `"spicy"`, `"bitter"`, `"umami"` | `"salty"` | **Icon.** |
| `category` | text, up to 24 characters, may be empty | expected | **Category.** Groups flavors in the guide. |
| `visible` | `true` or `false` | `true` | **Shown in the interface.** Hidden flavors still count toward the score. |
| `enabled` | `true` or `false` | `true` | **Enabled.** A disabled flavor is ignored in dishes, cravings, and scores. |
| `importance` | ×0 to ×5 | ×1 | **Scoring importance.** Multiplies this flavor's weight in every score. |
| `min` | 0 to 4 | 0 | **Minimum value.** |
| `max` | 1 to 5 | 5 | **Maximum value.** |
| `base` | 0 to 4 | 0 | **Default value.** Every dish starts with this much of the flavor. |

### Categories

Package file: `ingredients/categories.json`. Up to 60 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `key` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `label` | text, up to 24 characters | expected | **Name.** |
| `description` | text, up to 240 characters, may be empty | may be left out | **Description.** |
| `icon` | `"fish"`, `"shrimp"`, `"chili"`, `"crystal"`, `"citrus"`, `"tomato"`, `"mushroom"`, `"leaf"`, `"bottle"`, `"jar"`, `"cheese"`, `"grain"`, `"steak"`, `"fruit"`, `"root"`, `"truffle"`, `"flower"`, `"chocolate"`, `"drumstick"`, `"butter"`, `"egg"`, `"carrot"`, `"potato"`, `"corn"`, `"banana"`, `"apple"`, `"strawberry"`, `"noodles"`, `"bacon"`, `"avocado"`, `"eggplant"`, `"crab"`, `"squid"`, `"peanut"`, `"bean"`, `"star"`, `"roe"`, `"urchin"`, `"sheet"`, `"herb"`, `"stick"`, `"block"`, `"beans"` | `"leaf"` | **Icon.** |
| `color` | `"#rrggbb"` | expected | **Color.** |
| `storage` | `"pantry"`, `"cold"` | may be left out | **Storage.** Which capacity these ingredients use. |
| `decay` | 0 to 50 | may be left out | **Nightly freshness loss.** |
| `market` | `true` or `false` | may be left out | **Sold at the market.** |

### Ingredients

Package file: `ingredients/ingredients.json`. Up to 400 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 280 characters, may be empty | expected | **Description.** |
| `note` | text, up to 200 characters, may be empty | expected | **Cooking note.** |
| `category` | category ID | expected | **Category.** |
| `rarity` | `1`, `2`, `3` | `1` | **Rarity.** |
| `unlockLevel` | 1 to 8 | 1 | **Unlock level.** |
| `tags` | list of up to 10 words | may be left out | **Tags.** Searchable words that rules can also check. |
| `origin` | text, up to 40 characters, may be empty | may be left out | **Origin.** |
| `seasons` | list of up to 24 season IDs | may be left out | **Available in seasons.** Leave empty for all year. Only matters when seasons are on. |
| `shape` | `"fish"`, `"shrimp"`, `"chili"`, `"crystal"`, `"citrus"`, `"tomato"`, `"mushroom"`, `"leaf"`, `"bottle"`, `"jar"`, `"cheese"`, `"grain"`, `"steak"`, `"fruit"`, `"root"`, `"truffle"`, `"flower"`, `"chocolate"`, `"drumstick"`, `"butter"`, `"egg"`, `"carrot"`, `"potato"`, `"corn"`, `"banana"`, `"apple"`, `"strawberry"`, `"noodles"`, `"bacon"`, `"avocado"`, `"eggplant"`, `"crab"`, `"squid"`, `"peanut"`, `"bean"`, `"star"`, `"roe"`, `"urchin"`, `"sheet"`, `"herb"`, `"stick"`, `"block"`, `"beans"` | `"leaf"` | **Icon shape.** |
| `colors` | list of four `"#rrggbb"` colors | expected | **Colors.** Main, light, dark, and accent. |
| `sprite` | [drawing](SPRITE_SPECIFICATION.md) of 16×16 pixels | may be left out | **Pixel sprite.** Optional 16×16 drawing that replaces the icon shape. |
| `flavors` | object with all six flavors, each 0 to 5 | expected | **Flavors.** |
| `intensity` | ×0.1 to ×3 | may be left out | **Intensity.** Multiplies everything this ingredient contributes. |
| `cost` | 1 to 1000 coins | 5 coins | **Purchase price.** |
| `sellPrice` | 0 to 1000 coins | may be left out | **Resale price.** 0 uses the market resale rate. You never get back more than you paid. |
| `rewardBonus` | 0 to 500 coins | may be left out | **Reward bonus.** Coins added to the price of any dish that uses it. |
| `rarityMultiplier` | ×0 to ×10 | may be left out | **Rarity pay.** Multiplies the pay this ingredient's rarity adds. |
| `stockCap` | 0 to 500 | may be left out | **Stock limit.** 0 uses the pantry limit. |
| `bulkDiscount` | `true` or `false` | may be left out | **Bulk discounts.** |
| `initialFreshness` | 1 to 100 | may be left out | **Freshness when bought.** |
| `maxFreshness` | 1 to 100 | may be left out | **Highest freshness.** |
| `decayRate` | 0 to 100 | same as the category | **Nightly freshness loss.** |
| `spoilAt` | 0 to 100 | may be left out | **Spoils at.** At or below this freshness the spoilage effect applies. |
| `spoilEffect` | `"none"`, `"sour"`, `"bitter"`, `"quality"`, `"discard"` | may be left out | **Spoilage effect.** |
| `refrigerated` | `true` or `false` | may be left out | **Benefits from refrigeration.** The refrigerator upgrade slows its decay. |
| `storage` | `"pantry"`, `"cold"` | same as the category | **Storage.** |
| `sustainable` | `true` or `false` | `false` | **Sustainable.** |
| `local` | `true` or `false` | may be left out | **Locally sourced.** |
| `impact` | 0 to 10 | may be left out | **Environmental impact.** 0 is best. Lowers the daily eco score. |
| `wasteClass` | `"standard"`, `"compost"`, `"landfill"` | may be left out | **Food waste class.** |
| `cookTime` | ×0.1 to ×5 | may be left out | **Cooking time.** Averaged over the ingredients in a dish. |
| `quality` | -0.3 to 0.3 (-30% to 30%) | may be left out | **Quality modifier.** |
| `texture` | text, up to 20 characters, may be empty | may be left out | **Texture.** For example crisp, creamy, or chewy. |
| `avoidWith` | list of up to 20 ingredient or category IDs | may be left out | **Clashes with.** Ingredients or categories that lower quality in the same dish. |
| `cookingEffect` | `"none"`, `"mellow"`, `"brighten"`, `"deepen"` | may be left out | **Special effect.** |

### Collections

Package file: `ingredients/collections.json`. Up to 40 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `description` | text, up to 240 characters, may be empty | expected | **Description.** |
| `ingredients` | list of up to 200 ingredient IDs | expected | **Ingredients.** |

### Guests

Package file: `customers/customers.json`. Up to 120 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 30 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `title` | text, up to 40 characters | expected | **Title.** |
| `description` | text, up to 280 characters, may be empty | expected | **Description.** |
| `category` | text, up to 24 characters, may be empty | may be left out | **Category.** Shown in the guest list and usable in rules, for example Regulars. |
| `unlockLevel` | 1 to 8 | 1 | **Unlock level.** |
| `rarity` | `"common"`, `"uncommon"`, `"rare"` | may be left out | **Rarity.** Uncommon guests arrive half as often, rare ones a fifth. |
| `special` | `true` or `false` | `false` | **Special guest.** Visits at most once a day and gives extra reputation. |
| `sprite` | `"grandma"`, `"student"`, `"critic"`, `"traveler"`, `"sweet"`, `"spice"`, `"mystery"`, `"blogger"`, `"collector"`, `"chef"`, `"fisher"`, `"nurse"`, `"postal"`, `"kid"`, `"farmer"`, `"dancer"`, `"professor"`, `"surfer"`, `"librarian"`, `"courier"`, `"auntie"`, `"painter"`, `"coach"`, `"gamer"`, `"monk"`, `"astronomer"`, `"rocker"`, `"florist"`, `"detective"`, `"pilot"`, `"banker"`, `"diva"`, `"witch"`, `"sommelier"`, `"robot"`, `"royal"` | `"student"` | **Character.** |
| `accent` | `"#rrggbb"` | expected | **Accent color.** |
| `outfit` | `{ "color": "#rrggbb" or "", "accessory": ... }` with `none`, `cap`, `glasses`, `scarf`, `flower`, `crown` | may be left out | **Outfit.** Clothing color and accessory. |
| `drawing` | [drawing](SPRITE_SPECIFICATION.md) of 16×20 pixels | may be left out | **Pixel sprite.** Optional 16×20 drawing that replaces the character. The outfit still applies. |
| `patience` | 10 to 600 s | 90 s | **Patience.** |
| `drain` | ×0 to ×5 | may be left out | **Patience loss.** Higher loses patience faster. |
| `arrivalWeight` | ×0 to ×10 | may be left out | **Arrival chance.** Relative to other guests. |
| `budget` | 0 to 10000 coins | may be left out | **Spending limit.** Most coins they pay for one dish. 0 means no limit. |
| `tipMultiplier` | ×0 to ×5 | ×1 | **Generosity.** Multiplies what they pay. |
| `difficulty` | `"beginner"`, `"intermediate"`, `"advanced"` | `"beginner"` | **Difficulty.** |
| `returnRate` | ×0 to ×10 | may be left out | **Return chance.** Multiplies their arrival chance after a first visit. |
| `loyaltyGrowth` | ×0 to ×5 | may be left out | **Loyalty growth.** |
| `loyaltyDecay` | 0 to 5 | may be left out | **Loyalty lost per day.** |
| `traits` | list of up to 5 trait IDs | may be left out | **Traits.** Traits combine. |
| `signature` | list of up to 8 ingredient IDs | may be left out | **Signature ingredients.** Used by the Ingredient specialist trait. |
| `favorites` | list of up to 6 flavors | expected | **Favorite flavors.** |
| `disliked` | list of up to 5 flavors | expected | **Disliked flavors.** |
| `strictAvoid` | `true` or `false` | may be left out | **Strict about dislikes.** Doubles the importance of avoiding disliked flavors. |
| `tolerance` | -25 to 25 | 0 | **Tolerance.** Points added to every score from this guest. |
| `focusCount` | 0 to 5 | may be left out | **Focus flavors.** 0 follows their difficulty. |
| `targetDifficulty` | `"beginner"`, `"intermediate"`, `"advanced"` | same as their difficulty | **Craving difficulty.** How complex their cravings are. |
| `ranges` | object with any flavors, each `{ "min": 0, "max": 5 }` | may be left out | **Fixed flavor ranges.** Always ask for these amounts when they focus on the flavor. |
| `weights` | object with any flavors, each 0 to 5 | may be left out | **Flavor weights.** Multiplies how much each flavor matters to them. |
| `dialogue` | `"default"`, `"riddle"`, `"blunt"`, `"poetic"`, `"formal"` | may be left out | **Dialogue style.** |
| `quote` | text, up to 160 characters, may be empty | expected | **Quote.** |
| `reactions` | object with `perfect`, `great`, `good`, `meh`, `poor`, `terrible`; each a list of up to 5 lines | expected | **Reactions.** Up to five lines for each grade. |
| `customDialogue` | `true` or `false` | may be left out | **Use these lines in every language.** Otherwise other languages use the built-in translated reactions. |

### Traits

Package file: `customers/traits.json`. Up to 60 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 30 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `patience` | ×0.1 to ×5 | may be left out | **Patience.** |
| `tip` | ×0 to ×5 | may be left out | **Tips.** |
| `spending` | ×0.1 to ×5 | may be left out | **Spending.** |
| `tolerance` | -25 to 25 | may be left out | **Tolerance.** |
| `reputation` | ×0 to ×5 | may be left out | **Reputation impact.** Multiplies gains and losses. |
| `loyalty` | ×0 to ×5 | may be left out | **Loyalty growth.** |
| `returnRate` | ×0 to ×10 | may be left out | **Return chance.** |
| `varietyBonus` | 0 to 25 | may be left out | **Variety bonus.** Score for dishes with four or more ingredients. |
| `ecoBonus` | 0 to 25 | may be left out | **Sustainable dish bonus.** |
| `ecoPenalty` | 0 to 25 | may be left out | **Unsustainable dish penalty.** Points lost when nothing in the dish is sustainable. |
| `signatureBonus` | 0 to 25 | may be left out | **Signature ingredient bonus.** |
| `perfectPay` | ×1 to ×5 | may be left out | **Pay for perfection.** Multiplies pay for a perfect dish. |
| `hidesCraving` | `true` or `false` | may be left out | **Hides the craving.** The flavor chips stay hidden, so only the riddle helps. |

### Synergies

Package file: `flavors/synergies.json`. Up to 400 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `label` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `rarity` | `"common"`, `"uncommon"`, `"rare"` | may be left out | **Rarity.** |
| `ingredients` | list of 2 to 6 ingredient IDs | expected | **Ingredients.** All of them must be in the dish. |
| `bonus` | object with any flavors, each -5 to 5 | expected | **Flavor changes.** Negative values are penalties. |
| `stacks` | 1 to 6 | may be left out | **Repeats.** 1 fires once per dish. Higher values repeat with larger quantities. |
| `priority` | -100 to 100 | may be left out | **Priority.** Higher fires first and survives the pairing limit. |
| `hidden` | `true` or `false` | may be left out | **Secret until discovered.** The guide hides it until a dish triggers it. |
| `minLevel` | 1 to 8 | may be left out | **Works from level.** |
| `conditions` | list of [conditions](#conditions) | may be left out | **Extra conditions.** |

### Custom conflicts

Package file: `flavors/conflicts.json`. Up to 100 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `trigger` | `"dish"` | `"dish"` | **Checked.** |
| `match` | `"all"`, `"any"` | `"all"` | **Needs.** |
| `conditions` | list of [conditions](#conditions) | expected | **Conditions.** |
| `effects` | list of [effects](#effects) | expected | **Effects.** |

### Events

Package file: `events/events.json`. Up to 120 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `title` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 320 characters, may be empty | expected | **Description.** |
| `hint` | text, up to 200 characters, may be empty | expected | **Hint.** |
| `icon` | `"rain"`, `"sun"`, `"star"`, `"leaf"`, `"bell"`, `"fire"`, `"moon"`, `"heart"`, `"coin"` | `"star"` | **Icon.** |
| `accent` | `"#rrggbb"` | expected | **Color.** |
| `weight` | ×0 to ×20 | may be left out | **Relative chance.** 0 keeps it out of the random pool. |
| `days` | list of up to 60 day numbers | may be left out | **Fixed days.** Always happens on these days. |
| `minLevel` | 1 to 8 | may be left out | **From level.** |
| `durationDays` | 1 to 30 days | may be left out | **Duration.** |
| `startMinute` | 0 to 1440 (00:00 to 24:00) | may be left out | **Starts at.** Modifiers apply from this time. |
| `endMinute` | 0 to 1440 (00:00 to 24:00) | may be left out | **Ends at.** |
| `conditions` | list of [conditions](#conditions) | may be left out | **Required conditions.** |
| `spawnMultiplier` | ×0.1 to ×5 | ×1 | **Guest arrivals.** |
| `patienceMultiplier` | ×0.1 to ×5 | ×1 | **Guest patience.** |
| `drainMultiplier` | ×0 to ×5 | may be left out | **Patience loss.** |
| `forceArchetype` | customer ID or `""` | may be left out | **Guaranteed guest.** |
| `rewardMultiplier` | ×0 to ×5 | ×1 | **Pay.** |
| `tipMultiplier` | ×0 to ×5 | may be left out | **Tips.** |
| `priceMultiplier` | ×0.05 to ×10 | may be left out | **Market prices.** |
| `freshnessBonus` | -100 to 100 | 0 | **Morning freshness.** Added to every ingredient on the first morning of the event. |
| `decayMultiplier` | ×0 to ×5 | may be left out | **Freshness loss.** Applies to the night before each day of the event. |
| `flavorScale` | object with any flavors, each 0 to 3 | may be left out | **Flavor strength.** Multiplies these flavors in every dish. |
| `unavailable` | list of up to 40 ingredient or category IDs | may be left out | **Not delivered.** The market does not sell these ingredients and categories as long as this lasts. Stock on the shelves stays. |
| `effect` | `"none"`, `"rain"`, `"snow"`, `"glow"`, `"dim"` | may be left out | **Atmosphere.** |
| `reward` | `{ "coins", "reputation", "ingredientId", "quantity", "minServed" }` | may be left out | **Reward.** Given at closing if enough guests were served. |

### Upgrades

Not part of content packages. Exactly these 9 entries exist; they can be changed but not added or removed.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 240 characters, may be empty | expected | **Description.** |
| `effectText` | text, up to 120 characters, may be empty | expected | **Effect text.** |
| `icon` | `"seat"`, `"stove"`, `"station"`, `"pantry"`, `"fridge"`, `"furniture"`, `"decor"`, `"counter"`, `"notebook"` | `"decor"` | **Icon.** |
| `baseCost` | 0 to 100000 coins | 300 coins | **Cost.** |
| `costGrowth` | ×1 to ×10 | ×1.6 | **Cost growth per level.** |
| `maxLevel` | 0 to 10 | 1 | **Highest level.** |
| `prerequisiteLevel` | 1 to 8 | 1 | **Restaurant level needed.** |

### Employees

Package file: `staff/employees.json`. Up to 40 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 30 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `role` | text, up to 40 characters | expected | **Role.** |
| `description` | text, up to 240 characters, may be empty | expected | **Description.** |
| `ability` | text, up to 140 characters, may be empty | expected | **Ability text.** |
| `accent` | `"#rrggbb"` | expected | **Accent color.** |
| `sprite` | `""`, `"grandma"`, `"student"`, `"critic"`, `"traveler"`, `"sweet"`, `"spice"`, `"mystery"`, `"blogger"`, `"collector"`, `"chef"`, `"fisher"`, `"nurse"`, `"postal"`, `"kid"`, `"farmer"`, `"dancer"`, `"professor"`, `"surfer"`, `"librarian"`, `"courier"`, `"auntie"`, `"painter"`, `"coach"`, `"gamer"`, `"monk"`, `"astronomer"`, `"rocker"`, `"florist"`, `"detective"`, `"pilot"`, `"banker"`, `"diva"`, `"witch"`, `"sommelier"`, `"robot"`, `"royal"` | may be left out | **Character.** |
| `outfit` | `{ "color": "#rrggbb" or "", "accessory": ... }` with `none`, `cap`, `glasses`, `scarf`, `flower`, `crown` | may be left out | **Outfit.** Clothing color and accessory. |
| `drawing` | [drawing](SPRITE_SPECIFICATION.md) of 16×20 pixels | may be left out | **Pixel sprite.** Optional 16×20 drawing that replaces the character. The outfit still applies. |
| `skills` | object of [skills](#skills) | may be left out | **Skills per level.** Combine any skills to invent a role. |
| `productivity` | ×0 to ×5 | may be left out | **Productivity.** Multiplies every skill. |
| `specialty` | category ID or `""` | may be left out | **Specialty.** Doubles their dish score bonus for this category. |
| `hireCost` | 0 to 100000 coins | 300 coins | **Hiring cost.** |
| `baseSalary` | 0 to 10000 coins | 12 coins | **Salary per level.** |
| `trainingRate` | 0 to 10 (0% to 1000%) | may be left out | **Training cost.** Share of the hiring cost, per current level. |
| `experienceDays` | 0 to 60 days | may be left out | **Experience needed.** Days worked per level before the next training. |
| `maxLevel` | 1 to 10 | 3 | **Highest level.** |
| `prerequisiteLevel` | 1 to 8 | 1 | **Restaurant level needed.** |
| `shiftStart` | 0 to 1440 (00:00 to 24:00) | may be left out | **Shift starts.** |
| `shiftEnd` | 0 to 1440 (00:00 to 24:00) | may be left out | **Shift ends.** |

### Achievements

Package file: `progression/achievements.json`. Up to 80 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 160 characters, may be empty | expected | **Description.** |
| `icon` | `"star"`, `"coin"`, `"heart"`, `"flame"`, `"leaf"`, `"book"`, `"trophy"`, `"pot"`, `"clock"`, `"people"`, `"moon"` | `"star"` | **Icon.** |
| `metric` | `"served"`, `"perfect"`, `"maxSeated"`, `"stars"`, `"level"`, `"coins"`, `"returningServed"`, `"bestCriticScore"`, `"bestSynergyCount"`, `"cleanDays"`, `"day"`, `"fastServes"`, `"mysteryGreat"`, `"discovered"`, `"greenDays"` | `"served"` | **Measures.** |
| `target` | 1 to 1000000 | 1 | **Goal.** |

### Weather

Package file: `events/weather.json`. Up to 20 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 24 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `icon` | `"rain"`, `"sun"`, `"star"`, `"leaf"`, `"bell"`, `"fire"`, `"moon"`, `"heart"`, `"coin"` | `"sun"` | **Icon.** |
| `accent` | `"#rrggbb"` | expected | **Color.** |
| `effect` | `"none"`, `"rain"`, `"snow"`, `"glow"`, `"dim"` | `"none"` | **Atmosphere.** |
| `weight` | 0 to 100 | 1 | **Relative chance.** |
| `arrivals` | ×0.1 to ×5 | ×1 | **Guest arrivals.** |
| `patience` | ×0.1 to ×5 | ×1 | **Guest patience.** |
| `rewards` | ×0 to ×5 | ×1 | **Pay.** |
| `prices` | ×0.05 to ×10 | ×1 | **Market prices.** |
| `decay` | ×0 to ×5 | ×1 | **Freshness loss.** |
| `eventChance` | ×0 to ×5 | ×1 | **Event chance.** |
| `unavailable` | list of up to 40 ingredient or category IDs | may be left out | **Not delivered.** The market does not sell these ingredients and categories as long as this lasts. Stock on the shelves stays. |

### Seasons

Package file: `events/seasons.json`. Up to 24 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 24 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `icon` | `"rain"`, `"sun"`, `"star"`, `"leaf"`, `"bell"`, `"fire"`, `"moon"`, `"heart"`, `"coin"` | `"leaf"` | **Icon.** |
| `accent` | `"#rrggbb"` | expected | **Color.** |
| `days` | 1 to 365 days | 14 days | **Length.** |
| `order` | -50 to 50 | may be left out | **Place in the calendar.** The season with the lowest number starts the year. |
| `ingredients` | list of up to 200 ingredient IDs | expected | **In season.** Sold at the seasonal price. |
| `discount` | 0.1 to 2 (10% to 200%) | 85% | **Seasonal price.** Share of the normal price. |
| `decay` | ×0 to ×5 | ×1 | **Freshness loss.** |
| `cravings` | list of up to 6 flavors | expected | **Cravings.** Flavors guests ask for more often. |
| `arrivals` | ×0.1 to ×5 | ×1 | **Guest arrivals.** |
| `patience` | ×0.1 to ×5 | ×1 | **Guest patience.** |
| `eventChance` | ×0 to ×5 | ×1 | **Event chance.** |
| `weather` | object with weather IDs and their relative chance | expected | **Weather chances.** Overrides the relative chance of each weather. |

### Skill paths

Package file: `progression/trees.json`. Up to 12 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `icon` | `"star"`, `"people"`, `"leaf"`, `"heart"` | `"star"` | **Icon.** |
| `accent` | `"#rrggbb"` | expected | **Color.** |
| `nodes` | list of up to 16 [skill nodes](#skill-nodes) | expected | **Skills.** |

### Custom rules

Package file: `economy/rules.json`. Up to 100 entries.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `enabled` | `true` or `false` | may be left out | **Enabled.** Turn off to keep the entry without using it. |
| `description` | text, up to 200 characters, may be empty | expected | **Description.** |
| `trigger` | `"order"`, `"market"`, `"guest"`, `"dayStart"`, `"dayEnd"` | `"dayEnd"` | **Checked.** |
| `match` | `"all"`, `"any"` | `"all"` | **Needs.** |
| `conditions` | list of [conditions](#conditions) | expected | **Conditions.** |
| `effects` | list of [effects](#effects) | expected | **Effects.** |

### Skills

Used by employees (`skills`, per level) and by skill nodes.

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `patienceDrain` | 0 to 0.5 (0% to 50%) | 0% | **Slower patience loss.** Share by which guests lose patience more slowly, per level. |
| `reward` | 0 to 1 (0% to 100%) | 0% | **Higher pay.** Extra pay per dish, per level. |
| `tips` | 0 to 1 (0% to 100%) | 0% | **Better tips.** Extra tips, per level. |
| `reputation` | 0 to 1 (0% to 100%) | 0% | **More reputation.** Extra reputation gains, per level. |
| `dishScore` | 0 to 15 | 0 | **Dish score.** Points added to every dish, per level. |
| `dishQuality` | 0 to 0.3 (0% to 30%) | 0% | **Dish quality.** Quality added to every dish, per level. |
| `cookingSpeed` | 0 to 1 (0% to 100%) | 0% | **Cooking speed.** Extra cooking speed, per level. |
| `waste` | 0 to 1 (0% to 100%) | 0% | **Less waste.** Share of waste avoided, per level. |
| `freshnessDecay` | 0 to 0.5 (0% to 50%) | 0% | **Slower spoilage.** Share of overnight freshness loss prevented, per level. |
| `purchaseDiscount` | 0 to 0.3 (0% to 30%) | 0% | **Purchase discount.** Discount on market prices, per level. |
| `morningRestock` | 0 to 1 | 0 | **Morning restock.** Set to 1 to restock low shelves every morning. |
| `teamwork` | 0 to 1 (0% to 100%) | 0% | **Staff efficiency.** Makes all other skills of your employees stronger, per level. |
| `seats` | 0 to 4 | 0 | **More seats.** Seats added on top of the seat ceiling, per level. |
| `stations` | 0 to 2 | 0 | **More stations.** Cooking stations added on top of the station ceiling, per level. |
| `greenDiscount` | 0 to 0.3 (0% to 30%) | 0% | **Sustainable sourcing.** Discount on sustainable ingredients, per level. |
| `greenReputation` | 0 to 1 (0% to 100%) | 0% | **Eco reputation.** Extra reputation for dishes with enough sustainable ingredients, per level. |
| `loyalty` | 0 to 1 (0% to 100%) | 0% | **Loyalty growth.** Share by which loyalty grows faster, per level. |
| `returnRate` | 0 to 1 (0% to 100%) | 0% | **Returning guests.** Share by which guests who know the restaurant arrive more often, per level. |
| `earlyUnlock` | 0 to 3 | 0 | **Earlier ingredients.** Ingredients unlock this many restaurant levels earlier, per level. |

### Skill nodes

| Field | Accepts | If missing | Meaning |
| --- | --- | --- | --- |
| `id` | ID | required | **ID.** Permanent. Saves and packages use it. |
| `name` | text, up to 40 characters | expected | **Name.** |
| `description` | text, up to 160 characters, may be empty | expected | **Description.** |
| `cost` | 1 to 20 | 1 | **Skill points.** |
| `requires` | list of up to 4 skill IDs | expected | **Requires.** |
| `skills` | object of [skills](#skills) | expected | **Effects.** |

## Rules

Conflicts, custom rules, event requirements, and pairing requirements share one vocabulary. A rule has at most 8 conditions and 8 effects.

| Trigger | Runs |
| --- | --- |
| `dish` | When a dish is mixed |
| `order` | When a dish is served |
| `market` | When a price is quoted |
| `guest` | When a guest arrives |
| `dayStart` | Every morning |
| `dayEnd` | Every evening |

### Conditions

`{ "subject": "flavor.sweet", "op": ">=", "value": 4.5 }`

| `op` | Meaning |
| --- | --- |
| `>=` | at least |
| `<=` | at most |
| `>` | more than |
| `<` | less than |
| `==` | is |
| `!=` | is not |
| `every` | every (days) |

| Subject | Compares | Available in | Meaning |
| --- | --- | --- | --- |
| `flavor.salty` | number, 0 to 60 | `dish`, `order` | Salty |
| `flavor.sweet` | number, 0 to 60 | `dish`, `order` | Sweet |
| `flavor.sour` | number, 0 to 60 | `dish`, `order` | Sour |
| `flavor.spicy` | number, 0 to 60 | `dish`, `order` | Spicy |
| `flavor.bitter` | number, 0 to 60 | `dish`, `order` | Bitter |
| `flavor.umami` | number, 0 to 60 | `dish`, `order` | Umami |
| `dish.ingredients` | number, 0 to 12 | `dish`, `order` | Ingredients in the dish |
| `dish.units` | number, 0 to 72 | `dish`, `order` | Units in the dish |
| `dish.freshness` | number, 0 to 100 | `dish`, `order` | Average freshness |
| `dish.cost` | number, 0 to 100000 | `dish`, `order` | Ingredient cost |
| `dish.sustainable` | number, 0 to 12 | `dish`, `order` | Sustainable ingredients |
| `dish.synergies` | number, 0 to 50 | `dish`, `order` | Pairings triggered |
| `dish.ingredient` | ingredient ID, with `==` or `!=` | `dish`, `order` | Dish contains |
| `dish.category` | category ID, with `==` or `!=` | `dish`, `order` | Dish contains category |
| `dish.tag` | text, with `==` or `!=` | `dish`, `order` | Dish contains tag |
| `order.score` | number, 0 to 100 | `order` | Score |
| `order.quality` | number, 0 to 200 | `order` | Dish quality (%) |
| `customer.id` | customer ID, with `==` or `!=` | `order`, `guest` | Guest |
| `customer.trait` | trait ID, with `==` or `!=` | `order`, `guest` | Guest has trait |
| `customer.category` | text, with `==` or `!=` | `order`, `guest` | Guest category |
| `customer.tier` | `beginner`, `intermediate`, `advanced` | `order`, `guest` | Guest tier |
| `customer.special` | `1` for yes, `0` for no | `order`, `guest` | Special guest |
| `customer.loyalty` | number, 0 to 20 | `order`, `guest` | Guest loyalty |
| `ingredient.id` | ingredient ID, with `==` or `!=` | `market` | Ingredient |
| `ingredient.category` | category ID, with `==` or `!=` | `market` | Ingredient category |
| `ingredient.tag` | text, with `==` or `!=` | `market` | Ingredient tag |
| `ingredient.cost` | number, 0 to 10000 | `market` | List price |
| `ingredient.rarity` | number, 1 to 3 | `market` | Rarity (1-3) |
| `ingredient.sustainable` | `1` for yes, `0` for no | `market` | Sustainable |
| `ingredient.local` | `1` for yes, `0` for no | `market` | Locally sourced |
| `ingredient.seasonal` | `1` for yes, `0` for no | `market` | In season or today's special |
| `market.units` | number, 1 to 1000 | `market` | Units bought |
| `day.profit` | number, -1000000 to 1000000 | `dayEnd` | Profit today |
| `day.sales` | number, 0 to 1000000 | `dayEnd` | Sales today |
| `day.satisfaction` | number, 0 to 100 | `dayEnd` | Satisfaction today |
| `time.day` | number, 1 to 10000 | every trigger | Day |
| `time.minute` | number, 0 to 1440 | `dish`, `order`, `market`, `guest`, `dayEnd` | Time of day |
| `restaurant.level` | number, 1 to 8 | every trigger | Restaurant level |
| `restaurant.reputation` | number, 0 to 1000000 | every trigger | Reputation |
| `restaurant.stars` | number, 1 to 5 | every trigger | Stars |
| `restaurant.coins` | number, -1000000 to 100000000 | every trigger | Coins |
| `restaurant.served` | number, 0 to 10000 | `dish`, `order`, `market`, `guest`, `dayEnd` | Guests served today |
| `restaurant.waste` | number, 0 to 100000 | every trigger | Waste today |
| `event.id` | event ID, with `==` or `!=` | every trigger | Event running |
| `weather.id` | weather ID, with `==` or `!=` | every trigger | Weather |
| `season.id` | season ID, with `==` or `!=` | every trigger | Season |

### Effects

`{ "target": "cost.rent", "op": "add", "value": 5, "per": "level" }`

All multipliers of a target are applied first, then all additions. Totals stay within the limits below.

| Target | `add` total | `multiply` total | Other | Available in |
| --- | --- | --- | --- | --- |
| `flavor.salty` Salty | -5 to 5 | ×0 to ×3 |  | `dish` |
| `flavor.sweet` Sweet | -5 to 5 | ×0 to ×3 |  | `dish` |
| `flavor.sour` Sour | -5 to 5 | ×0 to ×3 |  | `dish` |
| `flavor.spicy` Spicy | -5 to 5 | ×0 to ×3 |  | `dish` |
| `flavor.bitter` Bitter | -5 to 5 | ×0 to ×3 |  | `dish` |
| `flavor.umami` Umami | -5 to 5 | ×0 to ×3 |  | `dish` |
| `dish.quality` Dish quality | -1 to 1 | ×0 to ×2 |  | `dish` |
| `order.score` Score | -50 to 50 |  |  | `order` |
| `order.pay` Payment | -1000 to 1000 | ×0 to ×10 |  | `order` |
| `order.tip` Tip | -1000 to 1000 | ×0 to ×10 |  | `order` |
| `order.reputation` Reputation from the order | -100 to 100 | ×0 to ×10 |  | `order` |
| `order.loyalty` Guest loyalty | -10 to 10 |  |  | `order` |
| `guest.patience` Guest patience | -300 to 300 | ×0.1 to ×10 |  | `guest` |
| `guest.gap` Time until the next guest | -240 to 240 | ×0.1 to ×10 |  | `guest` |
| `market.price` Market price | -10000 to 10000 | ×0.05 to ×20 |  | `market` |
| `cost.rent` Rent | -10000 to 10000 | ×0 to ×20 |  | `dayEnd` |
| `cost.utilities` Utilities | -10000 to 10000 | ×0 to ×20 |  | `dayEnd` |
| `cost.operating` Operating costs | -10000 to 10000 | ×0 to ×20 |  | `dayEnd` |
| `cost.salaries` Salaries | -10000 to 10000 | ×0 to ×20 |  | `dayEnd` |
| `inventory.value` Value of stored ingredients |  | ×0 to ×2 |  | `dayEnd` |
| `game.coins` Coins | -10000 to 10000 |  |  | `dayStart`, `dayEnd` |
| `game.reputation` Reputation | -1000 to 1000 |  |  | `dayStart`, `dayEnd` |
| `unlock.ingredient` Unlock ingredient |  |  | `unlock` with a ingredient ID | `order`, `dayStart`, `dayEnd` |
| `unlock.customer` Unlock guest |  |  | `unlock` with a customer ID | `order`, `dayStart`, `dayEnd` |
| `notify` Show a message |  |  | `notify` with a text | `order`, `dayStart`, `dayEnd` |

`per` repeats an effect:

| `per` | Meaning |
| --- | --- |
| `once` | Once |
| `day` | For each completed day |
| `week` | For each completed week |
| `level` | For each level above the first |
| `loyalty` | For each loyalty point |

## Scenario goals

| Objective `type` | `target` | `subject` | Meaning |
| --- | --- | --- | --- |
| `earn` | 1 to 10000000 |  | **Earn coins.** Coins earned from guests over the whole run. |
| `reputation` | 1 to 20000 |  | **Reach a reputation.** Reached once is enough. |
| `stars` | 2 to 5 |  | **Reach a star rating.** Reached once is enough. |
| `serve` | 1 to 100000 |  | **Serve guests.** Dishes served over the whole run. |
| `satisfaction` | 1 to 100 |  | **Keep satisfaction high.** Average score of every dish served, after at least five dishes. Has to hold at the end, not only once. |
| `perfect` | 1 to 10000 |  | **Cook perfect dishes.** Perfect dishes over the whole run. |
| `eco` | 1 to 100 |  | **Keep the eco score high.** Average eco score of every closed day. Has to hold at the end, not only once. |
| `survive` | 1 to 1000 |  | **Survive for a number of days.** Days closed without failing. |
| `margin` | 1 to 95 |  | **Keep a profit margin.** Profit as a share of income over every closed day. Has to hold at the end, not only once. |
| `guest` | 1 to 1000 | customer ID | **Serve one guest.** Visits from this guest that you serve. |
| `ingredient` | 1 to 10000 | ingredient ID | **Cook with an ingredient.** Units of this ingredient used in dishes. |
| `noClosures` | not used |  | **Never close early.** Closing the restaurant before the last seating breaks this goal. Has to hold at the end, not only once. |

| Failure `type` | `value` | Meaning |
| --- | --- | --- |
| `bankruptcy` | not used | **Bankruptcy.** The till cannot cover the evening's costs. |
| `reputation` | 0 to 20000 | **Reputation falls to.** Counts once reputation has been above this value. |
| `losses` | 1 to 365 | **Losing days in a row.** Days that end with a loss, without a break. |
| `lostGuests` | 1 to 10000 | **Guests lost.** Guests at a table who left without being served. |
| `waste` | 1 to 100000 | **Ingredients wasted.** Wasted units over the whole run. |
| `days` | 1 to 1000 | **Out of time after day.** The run is lost if the goals are not met by the end of this day. |

## Settings

Profiles and scenarios store settings as `params.<group>.<name>`. Content packages can change the progression settings only, written as `"group.name": value`.

### Gameplay

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `time.flow` | `realtime`, `slow`, `accelerated`, `turns`, `manual` | Real time | basic | **How time passes.** Turn-based time moves only when you act. Manual time moves only when you press the advance button. |
| `time.turnMinutes` | 1 to 120 min | 10 min | advanced | **Minutes per turn.** How far the clock moves per action in turn-based time, or per press in manual time. |
| `time.openMinute` | 0 to 1320 (00:00 to 22:00) | 08:00 | basic | **Opening time.** When each day starts. |
| `time.lastSeatingMinute` | 30 to 1440 (00:30 to 24:00) | 20:30 | advanced | **Last seating.** No new guests arrive after this time. |
| `time.closeMinute` | 60 to 1440 (01:00 to 24:00) | 22:00 | basic | **Closing time.** When service ends for the day. |
| `time.closing` | `automatic`, `manual`, `continuous` | Close and show the daily report | advanced | **Closing behavior.** What happens when the clock reaches closing time. |
| `time.firstArrivalDelay` | 0 to 240 min | 8 min | expert | **First guest delay.** Minutes between opening and the first possible guest. |
| `time.minutesPerSecond` | 0.25 to 12 | 2 | advanced | **Game minutes per second.** How many restaurant minutes pass during one real second at 1x speed. |
| `time.maxSpeed` | 1 to 8 | 3 | advanced | **Fastest game speed.** Highest speed offered by the speed control. |
| `time.autosaveSeconds` | 10 to 600 s | 30 s | advanced | **Autosave interval.** Real seconds between automatic saves. |
| `arrivals.mode` | `random`, `fixed`, `rush`, `chance` | Random gaps | basic | **Arrival pattern.** How the time until the next guest is decided. |
| `arrivals.gapMin` | 1 to 600 min | 38 min | advanced | **Shortest random gap.** Fewest minutes between two guests with random gaps or rush hours. |
| `arrivals.gapMax` | 1 to 600 min | 68 min | advanced | **Longest random gap.** Most minutes between two guests with random gaps or rush hours. |
| `arrivals.fixedGap` | 1 to 600 min | 45 min | advanced | **Fixed gap.** Minutes between guests with no randomness. Events and difficulty still scale it. |
| `arrivals.chance` | 0.01 to 1 (1% to 100%) | 25% | advanced | **Arrival chance.** Probability that a guest walks in at each check. |
| `arrivals.chanceEvery` | 1 to 120 min | 10 min | advanced | **Check interval.** Minutes between arrival checks when guests arrive by chance. |
| `arrivals.lunchStart` | 0 to 1440 (00:00 to 24:00) | 12:00 | advanced | **Lunch rush starts.** Start of the first rush hour window. |
| `arrivals.lunchEnd` | 0 to 1440 (00:00 to 24:00) | 13:30 | advanced | **Lunch rush ends.** End of the first rush hour window. |
| `arrivals.dinnerStart` | 0 to 1440 (00:00 to 24:00) | 18:00 | advanced | **Dinner rush starts.** Start of the second rush hour window. |
| `arrivals.dinnerEnd` | 0 to 1440 (00:00 to 24:00) | 20:00 | advanced | **Dinner rush ends.** End of the second rush hour window. |
| `arrivals.rushRate` | ×0.25 to ×6 | ×2 | advanced | **Rush arrival rate.** How much faster guests arrive during a rush. |
| `arrivals.quietRate` | ×0.1 to ×3 | ×0.8 | advanced | **Quiet arrival rate.** Arrival rate outside rush hours. |
| `arrivals.eventInfluence` | ×0 to ×3 | ×1 | advanced | **Event influence on arrivals.** 0 ignores events, 1 is normal, and higher values exaggerate busy and quiet days. |
| `arrivals.levelSpeedup` | 0 to 0.2 (0% to 20%) | 2.2% | expert | **Extra guests per level.** Share by which gaps shrink with every restaurant level. |
| `arrivals.levelSpeedupCap` | 0 to 0.8 (0% to 80%) | 16% | expert | **Extra guests cap.** Largest total shortening from restaurant levels. |
| `arrivals.minimumGap` | 1 to 240 min | 16 min | expert | **Smallest possible gap.** Gaps never drop below this, whatever the modifiers. |
| `limits.activeGuests` | 1 to 24 | 10 | basic | **Most guests at once.** Guests in the room at the same time. Seats also limit this. |
| `limits.ingredientsPerDish` | 1 to 12 | 6 | advanced | **Ingredients per dish.** Different ingredients one dish can hold. |
| `limits.unitsPerIngredient` | 1 to 6 | 3 | advanced | **Units per ingredient.** How many units of one ingredient a dish can hold. |
| `limits.dailyOrders` | 0 to 300 | 0 | advanced | **Guests per day.** No more guests arrive after this many. 0 means no limit. |
| `limits.dailyEvents` | 0 to 3 | 1 | advanced | **Events per day.** Events that can run on the same day. Fixed days come first, then events that are still going on. |
| `limits.queue` | 0 to 12 | 0 | advanced | **Waiting line.** Guests who wait outside when every seat is taken. 0 sends them away. |
| `limits.queuePatience` | 5 to 240 min | 30 min | advanced | **Waiting line patience.** Minutes a guest waits outside before giving up. |
| `difficulty.patience` | ×0.25 to ×4 | ×1 | basic | **Guest patience.** Higher is more forgiving. |
| `difficulty.flavorMatching` | -15 to 15 | 0 | basic | **Flavor matching.** Points added to every dish score. Negative values demand precision. |
| `difficulty.ingredientCost` | ×0.1 to ×5 | ×1 | basic | **Ingredient costs.** Multiplies every market price. |
| `difficulty.guestFrequency` | ×0.25 to ×4 | ×1 | basic | **Guest frequency.** Higher values bring guests more often. |
| `difficulty.cookingTime` | ×0.25 to ×4 | ×1 | basic | **Cooking time.** Higher values cook more slowly. |
| `difficulty.freshnessLoss` | ×0 to ×5 | ×1 | basic | **Freshness loss.** 0 stops overnight decay. Higher values spoil food faster. |
| `difficulty.expectations` | -1 to 2 | 0 | basic | **Guest expectations.** Flavors added to, or removed from, what each guest cares about. |
| `difficulty.reputationPenalty` | ×0 to ×4 | ×1 | basic | **Reputation penalties.** 0 disables reputation loss. |
| `difficulty.dailyExpenses` | ×0 to ×5 | ×1 | basic | **Daily expenses.** Multiplies salaries, rent, utilities, and other running costs. |
| `difficulty.eventFrequency` | ×0 to ×3 | ×1 | basic | **Event frequency.** Multiplies the chance of a daily event. |
| `difficulty.progressionSpeed` | ×0.1 to ×10 | ×1 | basic | **Progression speed.** Multiplies reputation gains. |
| `difficulty.dynamic` | `true` or `false` | Off | basic | **Adaptive difficulty.** Adjusts arrivals and patience after each day, and shows you the change. It never touches flavor targets or scoring. |
| `difficulty.dynamicStep` | 0.01 to 0.2 (1% to 20%) | 5% | expert | **Adaptive step.** Change in arrivals and patience per adaptive step. |

### Restaurant

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `restaurant.name` | text, up to 40 characters | The Little Ladle | basic | **Restaurant name.** Suggested name for new games. |
| `restaurant.description` | text, up to 240 characters | Empty | basic | **Restaurant description.** Shown when a game with this configuration starts. |
| `restaurant.tables` | 1 to 24 | 8 | basic | **Tables.** Tables in the room before upgrades. |
| `restaurant.seatsPerTable` | 1 to 4 | 1 | advanced | **Seats per table.** Tables times seats gives the starting capacity. |
| `restaurant.maxSeats` | 1 to 24 | 10 | advanced | **Seat ceiling.** Upgrades can never add seats beyond this. Skills can. |
| `restaurant.stations` | 1 to 8 | 2 | basic | **Cooking stations.** Stations available before upgrades. |
| `restaurant.maxStations` | 1 to 8 | 4 | advanced | **Station ceiling.** Upgrades can never add stations beyond this. Skills can. |
| `restaurant.shelfCapacity` | 1 to 500 | 20 | advanced | **Stock per ingredient.** Units of one ingredient the pantry can hold before upgrades. |
| `restaurant.pantryCapacity` | 0 to 5000 | 0 | advanced | **Pantry capacity.** Total units of dry goods. 0 means no limit. |
| `restaurant.coldCapacity` | 0 to 5000 | 0 | advanced | **Cold storage capacity.** Total units of chilled goods. 0 means no limit. |
| `restaurant.staffCapacity` | 0 to 20 | 5 | advanced | **Staff capacity.** Employees you can have on the team. |
| `service.efficiency` | ×0.25 to ×4 | ×1 | basic | **Service efficiency.** Higher values slow down patience loss for everyone. |
| `service.breakStart` | 0 to 1440 (00:00 to 24:00) | 00:00 | advanced | **Break starts.** No guests arrive and nobody loses patience during the break. Set both times equal for no break. |
| `service.breakEnd` | 0 to 1440 (00:00 to 24:00) | 00:00 | advanced | **Break ends.** End of the daily break. |
| `service.staffStart` | 0 to 1440 (00:00 to 24:00) | 00:00 | advanced | **Staff start work.** Employee bonuses apply from this time. |
| `service.staffEnd` | 0 to 1440 (00:00 to 24:00) | 24:00 | advanced | **Staff finish work.** Employee bonuses stop at this time. |
| `service.workload` | 0 to 0.5 (0% to 50%) | 0% | advanced | **Kitchen workload.** Extra cooking time for each other station already cooking. |
| `service.patienceDrain` | ×0 to ×5 | ×1 | expert | **Patience loss per second.** Patience points a waiting guest loses each second. |
| `service.eatingMinutes` | 1 to 180 min | 14 min | advanced | **Eating time.** Minutes a served guest keeps their seat. |
| `service.leavingMinutes` | 0 to 60 min | 4 min | expert | **Leaving time.** Minutes a guest takes to leave. |
| `service.fastServe` | 0 to 1 (0% to 100%) | 80% | expert | **Fast service mark.** Patience that must remain for a dish to count as fast. |
| `service.restockKinds` | 0 to 20 | 2 | expert | **Morning restock variety.** Ingredients an inventory manager restocks, plus one per level. |
| `service.restockUnits` | 0 to 50 | 2 | expert | **Morning restock amount.** Units added to each restocked ingredient, plus one per level. |
| `service.restockBelow` | 0 to 100 | 8 | expert | **Restock threshold.** Only shelves below this count are restocked. |
| `upgradeEffects.seats` | 0 to 12 | 2 | expert | **Extra Tables.** Seats added per level. |
| `upgradeEffects.stove` | 0 to 2 (0% to 200%) | 12% | expert | **Better Stove.** Cooking speed added per level. |
| `upgradeEffects.stations` | 0 to 4 | 1 | expert | **Advanced Cooking Station.** Stations added per level. |
| `upgradeEffects.shelf` | 0 to 200 | 12 | expert | **Larger Pantry.** Units of stock added per level. |
| `upgradeEffects.fridge` | 0 to 1 (0% to 100%) | 30% | expert | **Premium Refrigerator.** Freshness loss prevented per level. |
| `upgradeEffects.furniture` | 0 to 1 (0% to 100%) | 10% | expert | **Better Furniture.** Guest patience added per level. |
| `upgradeEffects.decorReputation` | 0 to 1 (0% to 100%) | 10% | expert | **Restaurant Decoration: reputation.** Reputation gains added per level. |
| `upgradeEffects.decorReward` | 0 to 1 (0% to 100%) | 2% | expert | **Restaurant Decoration: pay.** Pay added per level. |
| `upgradeEffects.counter` | 0 to 0.5 (0% to 50%) | 8% | expert | **Faster Service Counter.** Patience loss prevented per level. This is the counter's efficiency. |

### Cooking Mechanics

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `cooking.baseSeconds` | 0 to 120 s | 7 s | basic | **Base cooking time.** Seconds every dish needs, whatever is in it. |
| `cooking.secondsPerIngredient` | 0 to 30 s | 1.3 s | advanced | **Time per ingredient.** Seconds added for each different ingredient. |
| `cooking.secondsPerUnit` | 0 to 30 s | 0.7 s | advanced | **Time per unit.** Seconds added for each unit in the pot. |
| `cooking.minimumSeconds` | 0 to 60 s | 3.5 s | advanced | **Fastest dish.** No dish cooks faster than this. |
| `freshness.enabled` | `true` or `false` | On | basic | **Ingredients lose freshness.** Turn off to keep every ingredient perfect forever. |
| `freshness.seasonalBonus` | 0 to 50 | 4 | expert | **Specials stay fresh.** Freshness that today's seasonal ingredients keep overnight. |
| `quality.base` | 0 to 1.5 (0% to 150%) | 60% | advanced | **Starting quality.** Quality of a dish before freshness and technique. |
| `quality.freshness` | 0 to 1 (0% to 100%) | 28% | advanced | **Freshness contribution.** Quality added by perfectly fresh ingredients. |
| `quality.singlePenalty` | 0 to 0.5 (0% to 50%) | 2% | expert | **Single-ingredient penalty.** Quality lost by a dish with only one ingredient. |
| `quality.crowdFree` | 1 to 12 | 4 | expert | **Comfortable ingredient count.** Each ingredient beyond this lowers quality. |
| `quality.crowdPenalty` | 0 to 0.3 (0% to 30%) | 2.5% | expert | **Crowding penalty.** Quality lost per ingredient beyond the comfortable count. |
| `quality.textureBonus` | 0 to 0.3 (0% to 30%) | 0% | advanced | **Texture contrast bonus.** Quality added when a dish combines two or more textures. |
| `quality.clashPenalty` | 0 to 0.5 (0% to 50%) | 5% | advanced | **Incompatible ingredient penalty.** Quality lost per pair of ingredients marked as incompatible. |
| `quality.minimum` | 0 to 1 (0% to 100%) | 45% | expert | **Lowest quality.** Quality never drops below this. |
| `quality.maximum` | 0.5 to 2 (50% to 200%) | 110% | expert | **Highest quality.** Quality never rises above this. |

### Flavor Engine

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `flavor.quantity1` | ×0 to ×5 | ×0.7 | advanced | **1 unit.** Share of an ingredient's flavor that one unit contributes. |
| `flavor.quantity2` | ×0 to ×5 | ×1 | advanced | **2 units.** Share of an ingredient's flavor that two units contribute. |
| `flavor.quantity3` | ×0 to ×5 | ×1.25 | advanced | **3 units.** Share of an ingredient's flavor that three units contribute. |
| `flavor.quantity4` | ×0 to ×5 | ×1.4 | expert | **4 units.** Only used when a dish may hold four or more units of one ingredient. |
| `flavor.quantity5` | ×0 to ×5 | ×1.5 | expert | **5 units.** Only used when a dish may hold five or more units of one ingredient. |
| `flavor.quantity6` | ×0 to ×5 | ×1.6 | expert | **6 units.** Only used when a dish may hold six units of one ingredient. |
| `flavor.freshnessFloor` | ×0 to ×2 | ×0.85 | advanced | **Flavor when stale.** Flavor strength of an ingredient with no freshness left. |
| `flavor.freshnessRange` | ×0 to ×2 | ×0.15 | advanced | **Flavor gained by freshness.** Strength added on top when the ingredient is perfectly fresh. |
| `flavor.contributionCap` | 0.5 to 10 | 10 | advanced | **Contribution cap.** Most points one ingredient can add to one flavor. |
| `flavor.duplicates` | `merge`, `first`, `strongest` | Add the units together | expert | **Duplicate ingredients.** What happens when a recipe lists the same ingredient twice. |
| `flavor.rounding` | `nearest`, `down`, `up`, `half` | Nearest whole point | expert | **Flavor rounding.** How the final flavor values are rounded. |
| `flavor.dominanceBonus` | 0 to 0.5 (0% to 50%) | 2% | advanced | **Clear focus bonus.** Quality added when one flavor clearly leads the dish. |
| `flavor.dominanceLevel` | 1 to 5 | 3 | expert | **Clear focus level.** Points the leading flavor needs for the focus bonus. |
| `flavor.dominanceLead` | 0 to 5 | 2 | expert | **Clear focus lead.** Points the leading flavor must be ahead of the next one. |
| `synergy.enabled` | `true` or `false` | On | basic | **Pairing bonuses.** Turn off to ignore every synergy. |
| `synergy.strength` | ×0 to ×3 | ×1 | advanced | **Pairing strength.** Multiplies every synergy bonus and penalty. |
| `synergy.limit` | 0 to 50 | 20 | advanced | **Pairings per dish.** Most synergies one dish can trigger. |
| `synergy.qualityBonus` | 0 to 0.3 (0% to 30%) | 3.5% | expert | **Quality per pairing.** Quality added by each synergy. |
| `synergy.qualityCap` | 0 to 20 | 3 | expert | **Pairings that add quality.** Synergies beyond this no longer raise quality. |
| `conflicts.flavorLoss` | 0 to 5 | 1 | advanced | **Flavor lost per conflict.** Points removed from the flavor a conflict drowns out. |
| `conflicts.qualityLoss` | 0 to 0.5 (0% to 50%) | 4.5% | advanced | **Quality lost per conflict.** Quality removed by each conflict. |
| `conflicts.salt` | `true` or `false` | On | advanced | **Salt Overload.** Heavy salt flattens sweetness. |
| `conflicts.saltLevel` | 0 to 12 | 4.5 | expert | **Salt Overload: salty from.** Salty value that starts the conflict. |
| `conflicts.saltSweet` | 0 to 12 | 1.5 | expert | **Salt Overload: sweet from.** Sweet value needed for salt to have something to flatten. |
| `conflicts.heat` | `true` or `false` | On | advanced | **Heat Overload.** Heavy spice overwhelms gentler flavors. |
| `conflicts.heatLevel` | 0 to 12 | 4.6 | expert | **Heat Overload: spicy from.** Spicy value that starts the conflict. |
| `conflicts.heatUmami` | 0 to 12 | 1.5 | expert | **Heat Overload: umami from.** Umami is reduced first when it is at least this strong. |
| `conflicts.heatSweet` | 0 to 12 | 2 | expert | **Heat Overload: sweet from.** Sweet is reduced instead when umami is weak and sweet is at least this strong. |
| `conflicts.sour` | `true` or `false` | On | advanced | **Sour Overload.** Heavy acid drowns out umami. |
| `conflicts.sourLevel` | 0 to 12 | 4.6 | expert | **Sour Overload: sour from.** Sour value that starts the conflict. |
| `conflicts.sourUmami` | 0 to 12 | 1.5 | expert | **Sour Overload: umami from.** Umami value needed for the conflict. |
| `conflicts.bitter` | `true` or `false` | On | advanced | **Bitter Overload.** Heavy bitterness without sweetness buries depth. |
| `conflicts.bitterLevel` | 0 to 12 | 3.8 | expert | **Bitter Overload: bitter from.** Bitter value that starts the conflict. |
| `conflicts.bitterSweet` | 0 to 12 | 1.3 | expert | **Bitter Overload: sweet up to.** Sweetness above this softens the bitterness and prevents the conflict. |
| `conflicts.crowding` | `true` or `false` | On | advanced | **Muddled Flavors.** Too many ingredients dull every strong flavor. |
| `conflicts.crowdingCount` | 1 to 13 | 6 | expert | **Muddled Flavors: ingredients from.** Ingredient count that starts the conflict. |
| `conflicts.crowdingLevel` | 0 to 12 | 3.4 | expert | **Muddled Flavors: flavors from.** Flavors at least this strong are dulled. |
| `conflicts.intensity` | `true` or `false` | On | advanced | **Overwhelming.** A dish with too much of everything loses its strongest note. |
| `conflicts.intensityTotal` | 1 to 80 | 21 | expert | **Overwhelming: total above.** Sum of all flavors that starts the conflict. |
| `scoring.perfect` | 1 to 100 | 95 | basic | **Perfect from.** Lowest score that counts as Perfect. |
| `scoring.great` | 1 to 100 | 80 | advanced | **Excellent from.** Lowest score that counts as Excellent. |
| `scoring.good` | 1 to 100 | 65 | advanced | **Good from.** Lowest score that counts as Good. |
| `scoring.meh` | 1 to 100 | 45 | advanced | **Acceptable from.** Lowest score that counts as Acceptable. Below this, guests pay less. |
| `scoring.poor` | 0 to 100 | 25 | advanced | **Poor from.** Below this a dish is Terrible and guests refuse to pay. |
| `scoring.errorScale` | 1 to 15 | 5 | expert | **Scoring leniency.** Points of average error that bring the score to zero. Higher is more lenient. |
| `scoring.headlineWeight` | 0 to 3 | 0.6 | expert | **Headline flavor weight.** Flavors weighted at least this much are scored against the middle of their range. |
| `scoring.background` | `band`, `midpoint`, `ignore` | Only penalize outside the range | advanced | **Background flavors.** How flavors the guest did not focus on affect the score. |
| `scoring.coverageWeight` | 0 to 3 | 1 | expert | **Coverage check weight.** Flavors weighted at least this much can trigger a miss penalty. |
| `scoring.coverageGap` | 0.5 to 5 | 2 | expert | **Miss distance.** Distance from the target that counts as a miss. |
| `scoring.coveragePenalty` | 0 to 50 | 8 | advanced | **Miss penalty.** Points lost for each important flavor that misses. |
| `scoring.coverageSevereGap` | 0.5 to 5 | 3 | expert | **Severe miss distance.** Distance from the target that counts as a severe miss. |
| `scoring.coverageSeverePenalty` | 0 to 50 | 12 | advanced | **Severe miss penalty.** Points lost for each important flavor that misses badly. |
| `scoring.qualityWeight` | 0 to 100 | 22 | advanced | **Quality weight.** How strongly dish quality moves the score. |
| `scoring.qualityPivot` | 0 to 1.5 (0% to 150%) | 85% | expert | **Neutral quality.** Quality that neither adds nor removes points. |
| `scoring.favoriteBonus` | 0 to 25 | 2 | advanced | **Favorite flavor bonus.** Points for each favorite flavor that comes through clearly. |
| `scoring.favoriteLevel` | 0 to 5 | 3 | expert | **Favorite flavor level.** Strength a favorite flavor needs to earn its bonus. |
| `scoring.favoriteCap` | 0 to 50 | 4 | expert | **Favorite bonus cap.** Most points favorite flavors can add. |
| `scoring.dislikePenalty` | 0 to 50 | 7 | advanced | **Disliked flavor penalty.** Points lost when a disliked flavor is strong. |
| `scoring.dislikeLevel` | 0 to 5 | 3 | expert | **Strong dislike level.** Strength at which a disliked flavor costs the full penalty. |
| `scoring.dislikeMildPenalty` | 0 to 50 | 3 | expert | **Mild dislike penalty.** Points lost when a disliked flavor is noticeable. |
| `scoring.dislikeMildLevel` | 0 to 5 | 2 | expert | **Mild dislike level.** Strength at which a disliked flavor becomes noticeable. |
| `scoring.dislikeCap` | 0 to 100 | 10 | expert | **Dislike penalty cap.** Most points disliked flavors can remove. |
| `scoring.ecoBonus` | 0 to 25 | 2 | advanced | **Sustainable dish bonus.** Points for a dish with enough sustainable ingredients. |
| `scoring.ecoCount` | 1 to 12 | 2 | expert | **Sustainable ingredients needed.** Sustainable ingredients a dish needs for its bonus. |
| `scoring.personality` | ×0 to ×3 | ×1 | advanced | **Personality influence.** Multiplies how strict or forgiving each guest is. |
| `scoring.loyaltyStep` | 1 to 20 | 2 | expert | **Loyalty per bonus point.** Loyalty needed for each bonus point. |
| `scoring.loyaltyCap` | 0 to 25 | 3 | expert | **Loyalty bonus cap.** Most points loyalty can add. |
| `scoring.perfectGuarantee` | `true` or `false` | On | expert | **Flawless flavor is always perfect.** A dish that matches the target exactly is Perfect even for the strictest guest. |

### Ingredients

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `sustainability.base` | 0 to 100 | 92 | expert | **Starting eco score.** Eco score of a day without waste. |
| `sustainability.waste` | 0 to 100 | 22 | advanced | **Waste penalty.** Eco points lost per wasted unit per guest served. |
| `sustainability.lost` | 0 to 50 | 4 | expert | **Lost guest penalty.** Eco points lost for each guest who left unserved. |
| `sustainability.impact` | 0 to 20 | 2 | advanced | **Environmental impact penalty.** Eco points lost per point of average ingredient impact. |
| `sustainability.local` | 0 to 50 | 8 | advanced | **Local sourcing bonus.** Eco points for a day cooked entirely with local ingredients. |

### Customers

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `targets.maximum` | 1 to 5 | 4 | advanced | **Strongest craving.** Highest center a guest's target can have. |
| `targets.minimum` | 0 to 5 | 3 | advanced | **Weakest craving.** Lowest center for intermediate and advanced guests. |
| `targets.beginnerMinimum` | 0 to 5 | 2 | advanced | **Weakest beginner craving.** Lowest center for beginner guests. |
| `targets.spread` | 0 to 2 | 1 | advanced | **Craving tolerance.** Widest distance a guest accepts on each side of their craving. |
| `targets.pairChance` | 0 to 1 (0% to 100%) | 55% | expert | **Two-flavor chance.** Chance that an intermediate guest focuses on two flavors instead of three. |
| `targets.weightBeginner` | 0.8 to 3 | 1.3 | expert | **Beginner flavor weight.** Importance of each flavor a beginner guest asks for. |
| `targets.weightIntermediate` | 0.8 to 3 | 1.5 | expert | **Intermediate flavor weight.** Importance of each flavor an intermediate guest asks for. |
| `targets.weightAdvanced` | 0.8 to 3 | 1.65 | expert | **Advanced flavor weight.** Importance of each flavor an advanced guest asks for. |
| `targets.lateLevel` | 1 to 9 | 5 | expert | **Late game level.** Restaurant level from which guests become more particular. |
| `targets.lateWeight` | 0 to 1 | 0.05 | expert | **Late game extra weight.** Importance added to every craving from that level on. |
| `targets.backgroundWeight` | 0 to 0.5 | 0.1 | expert | **Background weight.** Importance of flavors the guest did not mention. |
| `targets.backgroundMaximum` | 0 to 5 | 1 | expert | **Background allowance.** How strong an unmentioned flavor may be before it costs points. |
| `targets.avoidWeight` | 0.3 to 3 | 0.42 | expert | **Avoided flavor weight.** Importance of keeping disliked flavors out. |
| `targets.echoWeight` | 0 to 0.5 | 0.18 | expert | **Hidden note weight.** Importance of the extra balance note advanced guests have. |
| `targets.echoMaximum` | 0 to 5 | 2 | expert | **Hidden note allowance.** How strong that extra note may be. |
| `guests.maxLoyalty` | 1 to 20 | 5 | advanced | **Highest loyalty.** Loyalty a guest can build up. |
| `guests.loyaltyPerfect` | 0 to 10 | 2 | advanced | **Loyalty for a perfect dish.** Loyalty gained when a dish is Perfect. |
| `guests.loyaltyGreat` | 0 to 10 | 1 | advanced | **Loyalty for an excellent dish.** Loyalty gained when a dish is Excellent. |
| `guests.loyaltyBad` | 0 to 10 | 2 | advanced | **Loyalty lost on a bad dish.** Loyalty lost when a dish is worse than Acceptable. |
| `guests.loyaltyTip` | 0 to 0.5 (0% to 50%) | 0% | advanced | **Extra tip per loyalty.** Tip increase for each point of loyalty. |
| `guests.requestChance` | 0 to 1 (0% to 100%) | 0% | basic | **Special requests.** Chance that a loyal guest asks for a specific ingredient. |
| `guests.requestLoyalty` | 0 to 20 | 2 | advanced | **Loyalty for requests.** Loyalty a guest needs before they make requests. |
| `guests.requestScore` | 0 to 25 | 4 | advanced | **Request score bonus.** Points for including the requested ingredient. |
| `guests.requestPay` | 0 to 2 (0% to 200%) | 15% | advanced | **Request pay bonus.** Extra pay for including the requested ingredient. |

### Economy

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `economy.startingCoins` | 0 to 1000000 coins | 500 coins | basic | **Starting coins.** Coins in the till on the first morning. |
| `economy.revenue` | ×0.1 to ×10 | ×1 | basic | **Daily revenue.** Multiplies everything guests pay. |
| `economy.spending` | ×0.1 to ×10 | ×1 | basic | **Guest spending.** Multiplies the price of a dish before bonuses. |
| `economy.tipRate` | 0 to 1 (0% to 100%) | 8% | basic | **Tips.** Tip as a share of the price for acceptable dishes. |
| `economy.tipsPaid` | `true` or `false` | Off | advanced | **Tips are paid out.** Adds tips to your coins. The official game only reports them. |
| `economy.basePay` | 0 to 1000 coins | 12 coins | advanced | **Base price.** Coins every dish is worth. |
| `economy.ingredientPay` | ×0 to ×10 | ×0.75 | advanced | **Ingredient markup.** Share of the ingredient cost added to the price. |
| `economy.payBeginner` | 0 to 1000 coins | 4 coins | expert | **Beginner guest pay.** Coins added when serving a beginner guest. |
| `economy.payIntermediate` | 0 to 1000 coins | 9 coins | expert | **Intermediate guest pay.** Coins added when serving an intermediate guest. |
| `economy.payAdvanced` | 0 to 1000 coins | 15 coins | expert | **Advanced guest pay.** Coins added when serving an advanced guest. |
| `economy.rarityPay` | 0 to 200 coins | 2 coins | expert | **Rarity pay.** Coins added per point of average ingredient rarity. |
| `economy.scoreFloor` | ×0 to ×2 | ×0.5 | expert | **Pay at zero score.** Price factor at zero points. Each point adds one percent. |
| `economy.qualityBase` | ×0 to ×3 | ×0.92 | expert | **Pay at neutral quality.** Price factor at 85% quality. |
| `economy.qualityRange` | ×0 to ×5 | ×0.45 | expert | **Quality influence on pay.** How strongly quality moves the price. |
| `economy.qualityFloor` | ×0 to ×1 | ×0.7 | expert | **Lowest quality factor.** Poor quality never lowers the price below this factor. |
| `economy.patienceFloor` | ×0 to ×2 | ×0.7 | expert | **Pay without patience.** Price factor when the guest has no patience left. |
| `economy.patienceRange` | ×0 to ×3 | ×0.45 | expert | **Patience influence on pay.** Price factor added at full patience. |
| `economy.seasonalPay` | ×0.5 to ×3 | ×1.08 | advanced | **Today's special bonus.** Price factor for dishes that use one of today's seasonal ingredients. |
| `economy.perfectShare` | 0 to 5 (0% to 500%) | 20% | advanced | **Perfect dish bonus.** Share of the base price added for a perfect dish. |
| `economy.perfectFlat` | 0 to 1000 coins | 6 coins | expert | **Perfect dish flat bonus.** Coins added for a perfect dish. |
| `economy.poorShare` | 0 to 1 (0% to 100%) | 55% | expert | **Pay for a poor dish.** Share of the price guests pay when a dish is only Poor. |
| `economy.overdraft` | 0 to 100000 coins | 0 coins | advanced | **Overdraft.** How far below zero the till may go before the restaurant is bankrupt. |
| `market.price` | ×0.05 to ×10 | ×1 | basic | **Ingredient prices.** Multiplies every market price, on top of difficulty. |
| `market.inflation` | 0 to 0.5 (0% to 50%) | 0% | advanced | **Inflation.** Price increase each period. |
| `market.inflationDays` | 1 to 60 days | 7 days | advanced | **Inflation period.** Days between price increases. |
| `market.bulkSmallAt` | 2 to 200 | 5 | expert | **Small bulk quantity.** Units needed for the first discount. |
| `market.bulkSmallPrice` | 0.1 to 1 (10% to 100%) | 95% | advanced | **Small bulk price.** Share of the normal price paid at that quantity. |
| `market.bulkLargeAt` | 2 to 200 | 10 | expert | **Large bulk quantity.** Units needed for the second discount. |
| `market.bulkLargePrice` | 0.1 to 1 (10% to 100%) | 90% | advanced | **Large bulk price.** Share of the normal price paid at that quantity. |
| `market.specialsPrice` | 0.1 to 2 (10% to 200%) | 100% | advanced | **Price of today's specials.** Share of the normal price for today's seasonal ingredients. |
| `market.selling` | `true` or `false` | Off | advanced | **Sell surplus stock.** Lets you sell ingredients back to the market. |
| `market.sellRate` | 0 to 1 (0% to 100%) | 40% | advanced | **Resale value.** Share of the purchase price you get back. |
| `upkeep.rent` | 0 to 10000 coins | 0 coins | basic | **Rent.** Coins charged every evening. |
| `upkeep.rentPerLevel` | 0 to 1000 coins | 0 coins | advanced | **Rent per level.** Rent added for each restaurant level above the first. |
| `upkeep.utilities` | 0 to 10000 coins | 0 coins | basic | **Utilities.** Fixed daily cost of water, gas, and light. |
| `upkeep.utilitiesPerDish` | 0 to 100 coins | 0 coins | advanced | **Utilities per dish.** Cost added for every dish cooked. |
| `upkeep.maintenance` | 0 to 500 coins | 0 coins | advanced | **Maintenance.** Daily cost for each upgrade level you own. |
| `upkeep.operating` | 0 to 10000 coins | 0 coins | advanced | **Other operating costs.** Any other fixed daily cost. |
| `upkeep.tax` | 0 to 0.6 (0% to 60%) | 0% | advanced | **Taxes.** Share of each day's profit paid as tax. 0 disables taxes. |
| `upkeep.salaries` | ×0 to ×10 | ×1 | advanced | **Salaries.** Multiplies every employee's salary. |
| `upkeep.hiring` | ×0 to ×10 | ×1 | advanced | **Hiring costs.** Multiplies the price of hiring. |
| `upkeep.training` | ×0 to ×10 | ×1 | advanced | **Training costs.** Multiplies the price of training. |
| `upkeep.upgrades` | ×0 to ×10 | ×1 | advanced | **Upgrade costs.** Multiplies the price of every upgrade. |
| `upkeep.finance` | `true` or `false` | Off | basic | **Finance reports.** Adds a ledger with profit and loss, margins, and trends. |

### Progression

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `progression.startingLevel` | 1 to 8 | 1 | basic | **Starting level.** Restaurant level on the first morning. |
| `progression.startingReputation` | 0 to 20000 | 0 | basic | **Starting reputation.** Reputation on the first morning. |
| `progression.unlockEverything` | `true` or `false` | Off | basic | **Unlock everything.** Every ingredient, guest, upgrade, and employee is available from the start. |
| `progression.achievements` | `true` or `false` | On | advanced | **Achievements.** Track achievements in games with this configuration. |
| `progression.trees` | `true` or `false` | Off | basic | **Skill paths.** Earn skill points with each level and spend them on lasting bonuses. |
| `progression.pointsPerLevel` | 0 to 10 | 1 | advanced | **Skill points per level.** Points earned with each new restaurant level. |
| `progression.dailyCoins` | 0 to 10000 coins | 0 coins | advanced | **Daily coin reward.** Coins received every morning. |
| `progression.dailyReputation` | 0 to 500 | 0 | advanced | **Daily reputation reward.** Reputation received every morning. |
| `progression.unlockStock` | 0 to 100 | 4 | advanced | **Stock for new ingredients.** Units you receive when an ingredient unlocks. |
| `progression.level2` | 1 to 20000 | 55 | advanced | **Level 2 at.** Reputation needed for level 2. |
| `progression.level3` | 1 to 20000 | 150 | advanced | **Level 3 at.** Reputation needed for level 3. |
| `progression.level4` | 1 to 20000 | 300 | advanced | **Level 4 at.** Reputation needed for level 4. |
| `progression.level5` | 1 to 20000 | 500 | advanced | **Level 5 at.** Reputation needed for level 5. |
| `progression.level6` | 1 to 20000 | 750 | advanced | **Level 6 at.** Reputation needed for level 6. |
| `progression.level7` | 1 to 20000 | 1050 | advanced | **Level 7 at.** Reputation needed for level 7. |
| `progression.level8` | 1 to 20000 | 1400 | advanced | **Level 8 at.** Reputation needed for level 8. |
| `progression.star2` | 1 to 20000 | 100 | advanced | **2 stars at.** Reputation needed for the second star. |
| `progression.star3` | 1 to 20000 | 280 | advanced | **3 stars at.** Reputation needed for the third star. |
| `progression.star4` | 1 to 20000 | 520 | advanced | **4 stars at.** Reputation needed for the fourth star. |
| `progression.star5` | 1 to 20000 | 800 | advanced | **5 stars at.** Reputation needed for the fifth star. |
| `reputation.perfect` | -100 to 200 | 12 | advanced | **Perfect dish.** Reputation for a Perfect dish. |
| `reputation.great` | -100 to 200 | 8 | advanced | **Excellent dish.** Reputation for an Excellent dish. |
| `reputation.good` | -100 to 200 | 5 | advanced | **Good dish.** Reputation for a Good dish. |
| `reputation.meh` | -100 to 200 | 1 | advanced | **Acceptable dish.** Reputation for an Acceptable dish. |
| `reputation.poor` | -100 to 200 | -2 | advanced | **Poor dish.** Reputation for a Poor dish. |
| `reputation.terrible` | -100 to 200 | -6 | advanced | **Terrible dish.** Reputation for a Terrible dish. |
| `reputation.special` | 0 to 100 | 1 | advanced | **Special guest bonus.** Extra reputation when a special guest is pleased. |
| `reputation.lostGuest` | 0 to 200 | 4 | advanced | **Lost guest.** Reputation lost when a guest leaves without being served. |

### Events

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `events.enabled` | `true` or `false` | On | basic | **Daily events.** Turn off for ordinary days only. |
| `events.chance` | 0 to 1 (0% to 100%) | 52% | basic | **Event chance.** Chance that an unscheduled day has an event. |
| `events.scheduled` | `true` or `false` | On | advanced | **Scheduled events.** Events with fixed days always happen on those days. |
| `events.specials` | 0 to 12 | 3 | advanced | **Today's specials.** Seasonal ingredients picked each morning. |
| `stories.enabled` | `true` or `false` | On | basic | **Star guests.** Famous cooks and celebrities drop in and ask for one very good dish. |
| `stories.perDay` | 1 to 8 | 3 | advanced | **Chances per day.** How many times a day a star guest may look in. |
| `stories.chance` | 0 to 1 (0% to 100%) | 80% | basic | **Chance of a visit.** Chance that a star guest comes at each of these times. |
| `stories.points` | -30 to 15 | 0 | advanced | **Points asked for.** Raises or lowers the points a star guest asks for. Never more than your kitchen can reach. |
| `stories.reward` | ×0 to ×5 | ×1 | advanced | **Rewards.** Multiplies the coins and the reputation a star guest promises. |

### Environment

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `weather.enabled` | `true` or `false` | Off | basic | **Weather.** Each day gets weather that affects guests, prices, and freshness. |
| `weather.visible` | `true` or `false` | On | advanced | **Show weather outside.** Draws the weather in the dining room window. |
| `seasons.enabled` | `true` or `false` | Off | basic | **Seasons.** Follow the season calendar below, with its own ingredients and prices. |
| `seasons.cravingChance` | 0 to 1 (0% to 100%) | 35% | advanced | **Seasonal cravings.** Chance that a guest craves a flavor of the season. |

### Visuals

| Setting | Accepts | Default | Level | Meaning |
| --- | --- | --- | --- | --- |
| `visuals.theme` | `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Cozy Cottage | basic | **Theme.** Look of the whole dining room. |
| `visuals.walls` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Walls.** Wallpaper and trim. |
| `visuals.floors` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Floors.** Floor pattern and color. |
| `visuals.tables` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Tables.** Table tops. |
| `visuals.chairs` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Chairs.** Chairs at empty seats. |
| `visuals.windows` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Windows.** Window frames and the view. |
| `visuals.plants` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Plants.** Greenery in the corners. |
| `visuals.lighting` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Lighting.** Lamps and their glow. |
| `visuals.decorations` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Decorations.** Pictures and shelves. |
| `visuals.kitchen` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Kitchen equipment.** The pass and the kitchen sign. |
| `visuals.counter` | `theme`, `cozy_cottage`, `modern_bistro`, `japanese`, `trattoria`, `retro_diner`, `fantasy_tavern`, `tropical`, `minimalist` | Follow theme | advanced | **Counter.** The strip between wall and floor. |
