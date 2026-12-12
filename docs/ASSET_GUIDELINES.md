# DinnerBits — Asset & Visual Guidelines

## Principles

1. **One registry, no hardcoded art.** Every customer and ingredient is defined in
   `src/game/sprites/sprites.tsx`; UI icons come from `sprites/icons.tsx`. Components ask the
   registry for art, never duplicate pixel matrices.
2. **Procedural and self-contained.** There are no external image files. Sprites are pixel
   matrices rendered as crisp SVG rectangles (`shape-rendering: crispEdges`), so the game
   runs with no asset download and scales cleanly.
3. **Pixel density is consistent.** Ingredient and icon matrices are 16×16; customer sprites
   are 16×20. Render sizes are integer-ish multiples (14, 18, 22, 26, 30, 34, 38, 48…).
4. **Readability beats fidelity.** Flavor names are always displayed alongside color.
   Critical data is never encoded by hue alone. Body copy uses Nunito; pixel display fonts
   are reserved for headings, labels, and controls.

## Sprite registry

```
src/game/sprites/
├── sprites.tsx       # customer matrices/palettes, PixelSprite renderer,
│                     # ingredient shape matrices, dish art, flavor icons
├── food.tsx          # IngredientIcon / FlavorIcon / DishIcon wrappers
└── icons.tsx         # PixelIcon UI glyphs, StarRating
```

### Customer sprites

Customer art is composed from:

- A shared 16×20 base silhouette (head, face, body, arms, outline).
- A per-archetype hair/hat overlay.
- Optional accessories (glasses, bowtie, scarf, apron, phone, leaf, etc.).
- Palette keys: `o` outline, `s`/`S` skin/shadow, `h`/`H` hair/shadow, `c`/`C`
  clothes/shadow, `a` accent, `g` glasses, `w` white, `m` mouth, `k` pupils, `d` dark.

To add a customer:

1. Add the `CustomerSpriteKey` union member.
2. Add a palette and overlay layers in `buildCustomerSprite`.
3. Add the archetype to `domain/customers.ts` with stats, favorites, unlocks, dialogue,
   and reactions.
4. Update the shared catalog JSON (`game/data/catalogs.json`) via the extraction process
   or by editing it consistently, then re-run `seed_game` on the backend.
5. Check the room at desktop and phone widths.

### Ingredient sprites

Ingredients reference one of 20 shape matrices (`fish`, `shrimp`, `chili`, `crystal`,
`citrus`, `tomato`, `mushroom`, `leaf`, `bottle`, `jar`, `cheese`, `grain`, `steak`,
`fruit`, `root`, `truffle`, `flower`, `chocolate`, `drumstick`, `butter`) and a four-color
palette `[main, light, dark, accent]`. This keeps silhouettes distinct while allowing
39 uniquely colored ingredient icons without 39 separate matrices.

Adding an ingredient:

1. Add the object to `domain/ingredients.ts` with full six-dimensional flavors, cost,
   rarity, unlock level, story, note, sustainability, and icon palette.
2. Add its ID to the initial stock list and quantities if it unlocks at level 1.
3. Update the backend catalog JSON/seed data and run `python manage.py seed_game`.
4. Verify it appears in the Pantry, Market, Flavor Guide, and both sandbox modes.

### Dish and flavor art

- `DishIcon` draws a pixel plate tinted by the dish's dominant flavor.
- `FlavorIcon` uses a dedicated shape/palette for each dimension (salt crystal, sugar
  crystal, citrus, chili, leaf, mushroom).
- Steam, bubbles, and simmer effects are CSS layers, not sprites.

### Icons

`PixelIcon` provides a matrix registry for coins, stars, clocks, hearts, pots, stations,
sparkles, arrows, toggles, employee/upgrade categories, and more. Icons use
`fill="currentColor"` so a single matrix can adopt the surrounding color. Add a matrix
and the `IconName` union member; avoid emoji because platform rendering breaks the style
and color control.

## Environment & animation

The dining room is pure CSS/React:

- Wall wallpaper, wainscoting, baseboard, shelves, picture frames, window sky by phase.
- Wood floor with repeating gradients and a warm vignette.
- Booths with table surfaces, plates, candles, chair backs, selected/occupied states.
- Guest speech bubbles and patience bars that switch palette at low patience.
- Arrival/leaving/eating states; subtle bobbing; steam; rain for rainy events.
- Pendant/sconce glows and flickering bulbs.
- All animation is disabled or shortened with `.reduce-motion` / `prefers-reduced-motion`.

Add keyframes in `src/index.css` next to the existing animation utilities. Names follow
`anim-*` (bob, float, pop, bounce-in, slide-up, walk-in, walk-out, toast, pulse, spin, etc.).

## Typography and color

- Display/headings: **Press Start 2P** (`.font-arcade`, pane titles, micro labels).
- Buttons, inputs, selects: **Pixelify Sans**.
- Body/dialogue/labels: **Nunito** for legibility at small sizes.
- Palette tokens live in `src/index.css` and `tailwind.config.js`:
  ink/plum backgrounds, cream text, ember amber, tomato red, sage green, tide teal,
  wood browns. Flavor colors are defined once in `domain/flavors.ts` and mirrored in the
  server's flavor metadata.
- Panels use 2px dark borders, hard offset shadows, inset highlights, and no rounded
  corners beyond 2–3px.

## Audio

`services/audio.ts` routes everything through master/music/SFX gain buses.

### Background score

The game ships **“Cozy Ember”**, an original 62.6-second waltz in F major:

- 92 BPM, 3/4; felt-piano comping, celesta melody, upright bass, brushed waltz
  accompaniment, warm pad, very quiet vinyl texture, and a stereo comb/allpass room tail.
- Stored at `public/audio/cozy-ember.mp3` (160 kbps stereo, 44.1 kHz) and looped through a
  Web Audio `AudioBufferSourceNode` so the existing music-volume slider applies directly.
- Generated from scratch by `scripts/generate-cozy-song.mjs` using only mathematical
  oscillators, envelopes, deterministic noise, and the `@breezystack/lamejs` MP3 encoder.
  No samples or third-party recordings are involved.
- Regenerate with `npm run music:generate`.
- If the file cannot be loaded or decoded, the engine falls back to a generative ambient
  loop. Music starts only after a user gesture.
- Practical: keep the loop seam faded, master below clipping (peak ≈ 0.8 after decode),
  and regenerate + test in a browser after changing the arrangement.

### Sound effects

All SFX are synthesized live with oscillators and filtered noise: clicks, ingredient pops,
cooking start, ready bell, serve chime, perfect fanfare, coins, errors, arrivals, upgrades,
achievements, and day end. To add one, extend the `SfxName` union and implement a small
oscillator/noise recipe.

Volumes are independent and persisted; the game remains playable with audio unavailable.

## UI composition rules

- The four-pane grid is the canonical desktop layout; panes own their scrolling.
- The mobile layout uses four tabbed panes and keeps actions ≥ 24–32px tall.
- Do not shrink the desktop UI into a phone; use the pane tabs.
- Keep game logic out of components. Components read store selectors and call domain/store
  actions; visual-only state stays local.
- Use focus-visible rings, aria labels on icon buttons, `role="dialog"` modals, and flavor
  text labels.
- Avoid new external asset or icon dependencies without a licensing/offline review.

## Adding visual content checklist

- [ ] Sprite/icon added to the centralized registry.
- [ ] Palette accessible against both wood/dark panels.
- [ ] Integer render sizes; no blurry half-pixel scaling.
- [ ] Tooltip/aria label and flavor text present.
- [ ] Reduced-motion path considered.
- [ ] Desktop 1440×900, laptop 1024×768, phone 390×844 checked.
- [ ] Backend catalog synced if the content is player-visible data.
- [ ] Frontend build/test and backend seed/tests run.