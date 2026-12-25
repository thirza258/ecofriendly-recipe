# DinnerBits — Flavor System

This is the canonical description of the deterministic flavor engine. The implementation lives in `ecofriendly_frontend/src/game/domain/flavorEngine.ts` with helpers in `flavors.ts`, `ingredients.ts`, `synergies.ts` and `orders.ts`. A mirror for server-side order verification lives in `ecofriendly-backend/game/flavor_engine.py`.

> The numbers on this page are the official ones, used by Story Mode, the Creative Kitchen sandbox, and Challenges. Custom games can change nearly all of them; see [CONTENT_REFERENCE.md](CONTENT_REFERENCE.md#flavor-engine). The order of the steps is always the same.

## Six dimensions

Every ingredient contributes an integer 0–5 to each dimension:

| Key | Display | Flavor meaning |
| --- | --- | --- |
| `salty` | Salty | Salt, brine, seasoning |
| `sweet` | Sweet | Sugar, fruit, honey, roundness |
| `sour` | Sour | Acidity, citrus, tang |
| `spicy` | Spicy | Chili and pepper heat |
| `bitter` | Bitter | Green, earthy, roasted edges |
| `umami` | Umami | Savory depth, aged sauces, mushrooms, sea |

Ingredient example (Fish): `salty 1, umami 3`. Values are shown to players in the Flavor Guide and pantry.

## Dish calculation

### 1. Normalize

- Unknown ingredients are dropped.
- Quantity clamps to 1–3 and duplicates merge.
- The dish is capped at 6 distinct ingredients.
- Freshness clamps to 0–100.

### 2. Ingredient contribution

For each ingredient and dimension:

```
contribution = ingredient.flavor[dimension]
             × quantityWeight(quantity)
             × freshnessMultiplier(freshness)
```

```
quantityWeight: 1 → 0.70, 2 → 1.00, 3 → 1.25
freshnessMultiplier: 0.85 + 0.15 × (freshness / 100)
```

Diminishing returns mean three units are stronger than two, but not 50% stronger each time. Stale ingredients lose some flavor and quality.

### 3. Synergy bonuses

Forty pairings fire once per dish when both ingredients are present. Examples:

| Pair | Effect | Name |
| --- | --- | --- |
| Fish + Lemon | umami +1, sour +1 | Sea Breeze |
| Fish + Soy Sauce | umami +1 | Deep Tide |
| Chili + Honey | sweet +1, spicy −1 | Sweet Ember |
| Tomato + Garlic | umami +1, sweet +1 | Garden Glow |
| Lemon + Honey | sour +1, sweet +1 | Honeyed Lemon |
| Mushroom + Soy Sauce | umami +1 | Forest & Soy |
| Coconut Milk + Chili | spicy −1, sweet +1 | Calm Curry |
| Shrimp + Garlic | umami +1, salty +1 | Shrimp Scampi |
| Tomato + Basil | umami +1, bitter −1 | Summer Garden |
| Beef + Black Pepper | umami +1 | Pepper Steak |
| Miso + Kombu | umami +2, salty −1 | Tidal Miso |
| Truffle + Mushroom | umami +1 | Midnight Forest |
| Dark Chocolate + Chili | bitter −1, sweet +1 | Mayan Ember |
| Brie + Honey | sweet +1, umami +1 | Golden Brie |
| Mango + Lime | sweet +1, sour −1 | Tropic Spark |
| Ginger + Honey | spicy −1, sweet +1 | Warm Hearth |
| Aged Vinegar + Honey | sour +1, sweet +1 | Sweet & Sharp |
| Saffron + Butter | sweet +1, bitter −1 | Golden Hour |
| Salmon + Lemon | umami +1, sour +1 | Riverlight |
| Spinach + Butter | bitter −1, umami +1 | Silken Greens |

### 4. Conflicts

Evaluated after synergies:

- **Salt Overload** — salty ≥ 4.5 and sweet ≥ 1.5 → sweet −1.
- **Heat Overload** — spicy ≥ 4.6 → subtract 1 from umami (or sweet if no umami).
- **Sour Overload** — sour ≥ 4.6 and umami ≥ 1.5 → umami −1.
- **Bitter Overload** — bitter ≥ 3.8 and sweet ≤ 1.3 → umami −1.
- **Muddled Flavors** — 6 distinct ingredients → every flavor ≥ 3.4 loses 1.
- **Overwhelming** — raw intensity > 21 → the highest flavor loses 1.

All values clamp to integers 0–5.

### 5. Quality

Quality (shown as a percentage) starts from a freshness base and is modified by pairings, conflicts, ingredient count, and flavor dominance:

```
quality = 0.60 + 0.28 × avgFreshness/100
        + min(3, synergyCount) × 0.035
        − conflictCount × 0.045
        − (n == 1 ? 0.02 : 0)
        − max(0, n − 4) × 0.025
        + dominance bonus 0.02
        clamp 0.45 … 1.10
```

Quality contributes to the final score and is recorded in the Served Log. Fresh ingredients and clean recipes cook better.

## Customer target profiles

Guests do not order dishes. They have an internal range and weight per dimension:

```ts
{
  salty: { min: 0, max: 1, weight: 0.1 },
  sweet: { min: 2, max: 4, weight: 1.5 },
  sour:  { min: 0, max: 1, weight: 0.1 },
  spicy: { min: 0, max: 0, weight: 0.42 },  // disliked
  bitter:{ min: 0, max: 1, weight: 0.1 },
  umami: { min: 3, max: 5, weight: 1.65 }
}
```

Generation rules:

- Begin with six low-background ranges.
- Beginner guests focus on 2 dimensions; intermediate 2–3; advanced 3. Intermediate guests occasionally use 3.
- At least one focus is a personal favorite.
- Disliked flavors become 0-max avoid notes with a real penalty weight.
- Focus center is 2–4 (beginner) or 3–4 (advanced), with a band width of 0–2.
- Advanced guests also get a small optional “echo” flavor so chasing only headlines is not perfect.
- Difficulty/archetype determine range widths and weights.

## Riddle generation

The riddle is generated from the exact target object in `orders.ts`:

1. Take up to three focus flavors by weight.
2. Choose a light/medium/strong phrase based on the range midpoint.
3. Join with templates varying by guest difficulty.
4. Choose one disliked/avoid dimension (target max ≤ 1) and add “Please, nothing too…”.
5. Prefix with the mystery guest's riddle framing where applicable.

**Invariant:** every non-avoid hint points to a focus range with weight ≥ 0.8; every avoid hint points to a dimension with max ≤ 1. Tests generate profiles and riddles for every archetype across many seeds and assert this.

The riddle never names ingredients. LLMs are not used for scoring or content generation.

## Scoring

For each dimension:

```
T_d = (min + max) / 2
```

- If target weight ≥ 0.6 (“headline”), error = `|F_d − T_d|`.
- If weight < 0.6 (“background”), error = 0 inside the acceptable `[min,max]` band, otherwise the distance outside it.
- Error is multiplied by the weight. Weights and errors are summed.

```
raw = 100 × (1 − Σ(w_d × error_d) / (5 × Σw_d))
```

Coverage penalty prevents a dish that matches only half the profile from scoring excellently:

- Focus dimension off by ≥ 2 → −8
- Focus dimension off by ≥ 3 → −12 (the larger penalty applies)

Then customer modifiers apply:

- Quality: `round((quality − 0.85) × 22)`
- Each favorite at ≥ 3: +2 (max +4)
- Each disliked at ≥ 3: −7 (at 2: −3); floor −10
- Personality tolerance (e.g. Grandma +4, Critic −6) and difficulty tolerance
- Eco bonus: +2 when at least two sustainable ingredients are used
- Loyalty: +0–3 for returning regulars
- Staff: Assistant/Head Chef bonuses
- Perfect-preservation rule: an exact base-score match ≥ 99 stays at least 95 even for strict personalities.

Final score clamps 0–100.

### Grades

| Score | Grade | Reaction |
| --- | --- | --- |
| 95–100 | Perfect | delighted |
| 80–94 | Excellent | very satisfied |
| 65–79 | Good | satisfied |
| 45–64 | Acceptable | slightly disappointed |
| 25–44 | Poor | unhappy; reduced payment |
| 0–24 | Terrible | rejects dish; no payment |

Feedback finds the largest weighted miss among headline flavors and combines it with a personality-specific reaction pool. Disliked flavors take priority in complaints. Synergy and sustainability notes are added to good dishes.

## Rewards

```
base = 12 + ingredientCost × 0.75 + difficultyBase + avgRarity × 2
scoreMultiplier = 0.5 + score / 100
qualityMultiplier = 0.92 + (quality − 0.85) × 0.45
patienceMultiplier = 0.7 + (remaining / max) × 0.45
coins = base × scoreMultiplier × qualityMultiplier × patienceMultiplier
      × personalityTip × eventMultiplier × seasonalMultiplier
      × rewardUpgrades × difficultyReward
```

- Perfect adds `20% of base + 6`.
- Score < 25 → 0 coins.
- Score < 45 → 55% of the calculated coins.
- Reputation by grade: perfect +12, great +8, good +5, acceptable +1, poor −2, terrible −6. Special customers earn +1 on positive results. Decoration multiplies positive gains.
- Losing a guest to zero patience: −4 reputation.
- Clean-day tracking: ≥5 served and 0 waste unlocks the “Waste Not” achievement. The Cleaner reduces waste quantities.

## Determinism

Given the same ingredient IDs, quantities, freshness values, customer target, and customer archetype, all flavor math, quality, score, grade, feedback choice, and reaction are identical. The feedback/reaction RNG is seeded from the archetype, recipe, score, and quality.

The server mirrors the calculation for synced orders but ignores client-submitted scores. It uses the ingredient catalog from PostgreSQL and the same quantity/freshness/synergy/conflict/scoring rules. Staff/loyalty/seasonal specifics can differ from the local display; the leaderboard is intentionally described as server-verified from synced ingredient data.

## Edge cases

- Empty recipe → invalid, quality 0, score 0.
- Unknown ingredients are rejected by the server; the frontend silently ignores unknown IDs.
- Quantity clamps to 1–3; ingredients cap at 6.
- Duplicate ingredient rows merge.
- Values never leave 0–5.
- Zero-weight targets are rejected by the server; the browser always generates weighted targets.
- A dish with no detectable flavor is invalid.

## Test coverage

Frontend: canonical fish/chili/honey profile, determinism, quantity diminishing returns, clamps, freshness effects, salt conflict, pairings firing once, bounds, target scoring, grades, riddle constraints across all archetypes/seeds, evaluation determinism, rewards, seating, daily stars.

Backend: deterministic dish calculation, empty recipe rejection, target validation, grade mapping, server order scoring, idempotency, and upgrade transactions.