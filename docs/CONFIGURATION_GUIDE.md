# DinnerBits: Configuration Guide

DinnerBits can be played as it is, or with rules of your own. This guide explains the parts that make this possible: profiles, custom games, scenarios, the laboratory, and content packages. The second half is for developers.

Three things never change, whatever you configure:

- **Story Mode, Creative Kitchen's sandbox, and Challenges** always use the official rules.
- **Custom games have their own save slots.** They never touch the Story save, the cloud backup, or the leaderboard.
- **Everything works offline.** Nothing on these pages needs the backend.

## For players

### Where to find it

| Main menu | What it is for |
| --- | --- |
| **Custom Games** | Start, continue, back up, and share games with your own rules |
| **Scenarios** | Play or build restaurants with goals and ways to lose |
| **Configuration Studio** | Change the rules and create content |
| **Creative Kitchen → Laboratory** | Test dishes on many guests and see how every number comes about |

### Profiles

A profile is a complete set of rules. Eight official presets come with the game: DinnerBits Classic, Cozy Experience, Hardcore Restaurant, Realistic Restaurant, Casual Cooking, Experimental Kitchen, Economy Simulator, and Endless Creative. They never change: as soon as you edit something in a preset, you continue in your own copy.

Your own profiles can be renamed, duplicated, exported, imported, and deleted under **Game Presets**. Saving keeps up to three earlier versions that you can restore, as long as the browser has room for them. The **default profile** is preselected for new custom games.

### The Studio

- **Sections** are on the left. The **Detail** switch decides how much you see: *Basic* shows the settings most people want, *Advanced* adds detailed ones for every system, and *Expert* shows every number the engine uses.
- **Every setting** shows its allowed range, its original value, and a button to go back to it. The star adds it to **Favorites**. The search field finds settings and content in all sections.
- **Preview**, on the right, shows what a change means in play, calculated by the real engine: how long guests wait, what a dish scores, how often events happen.
- **Compare** lists everything that differs from the preset you started with or from any other profile.
- **Validation** checks the rules. Errors have to be fixed before a game can start, warnings do not. Each one leads to the setting it is about.
- **Simulation** lets an automatic cook play several days with your rules and with the original ones. Star guests stay away from it, so their coins come on top.
- **Undo** and **Redo** cover every edit, including Reset.

Two sections belong to this device and not to the profile: **Audio** and **Accessibility**.

### Creating content

Ingredients, categories, guests, traits, pairings, conflicts, events, weather, seasons, employees, achievements, skill paths, and custom rules are lists. You can add, copy, change, switch off, or remove entries. Entries that other content refers to are named by validation if they go missing.

Custom rules and conflicts follow the pattern *when … if … then …*. For example: when a price is quoted, if the ingredient is sustainable, then the market price ×0.9. They can only use the conditions and effects in the lists, so they are always safe to share.

### Custom games

A custom game takes a **copy of its rules** when it starts. Editing, renaming, or deleting the profile later does not change the game. If you want the new rules, open **Rules of this game** in the pause menu: it lists what changed since, and **Apply these changes** adopts it. Coins, goals, and progress stay, and content that no longer exists remains usable where you already own it: stocked ingredients, hired staff, and learned skills.

There are eight slots. Each keeps a backup, the last save of the previous day. **Load backup** asks first and then goes back to it. The save you leave becomes the new backup, so you can change your mind.

Games can be exported and imported as files. If a game cannot be saved because the browser's storage is full, you are asked before you leave it and can export it first. The same happens when the game was continued in another tab: the older tab never overwrites the newer save.

### Good to know when you change the rules

- **Events:** fixed days come first, then events that are still going on, then random ones. A long event therefore ends early when the limit for one day is used up. A guaranteed guest comes once a day. Freshness effects count for the whole day, whatever the hours of the event.
- **Market:** stock remembers the average price you paid. If selling is allowed, you never get back more than that.
- **Waiting line:** guests outside do not lose patience during the daily break.
- **Debt:** if newer rules allow less debt than you have, the debt stays and has to be paid off.
- **Star guests** follow the rules under Events → Settings: how many times a day one may come, how likely each visit is, and how demanding and generous they are. The points they ask for always stay within what the kitchen can reach. A custom game does not look at the switch for Story Mode in the Settings dialog.
- **Weather, seasons, and events** show their effect on arrivals, patience, prices, and freshness in the game, with every factor that applies.

### Seeds

The seed decides which guests come, what they crave, and which events and weather occur. The same rules, the same seed, and the same actions always lead to the same game. Choose a random seed, your own number, or today's seed, which is the same for everyone on that day. Events and weather can have a separate seed.

### Scenarios

A scenario is a set of rules together with a starting state, goals, and ways to lose. Start from one of eleven templates, from a profile, or from the Story Mode rules. Templates stay as they are; editing one creates your own copy.

- Up to twelve goals, each with an optional last day. Either all of them or one of them is needed to win. Eco score and profit margin look at the whole run.
- A scenario whose goals can never be reached, for example 500 guests with a limit of 20 a day for 10 days, does not start. The message leads to the goal.
- Up to twelve ways to lose, such as bankruptcy or three losing days in a row.
- **Test** lets an automatic cook play the scenario, so you see whether it can be won at all.
- **Export** writes one file that contains everything. Your profiles and packages are not needed to play it.

### The laboratory

Mix a dish, invite up to eight guests, and compare their scores side by side. The analysis shows where each flavor comes from, which pairings and conflicts apply, and how the final score is put together. **Suggestions** searches for ingredients that would improve the dish for a guest; it is plain calculation and always gives the same answer. Taking over a suggestion or an experiment replaces the dish on the bench, and **Undo** brings the previous one back.

Experiments can be saved, reopened, and compared. The newest 40 are kept, and the laboratory names the one it removes to make room.

### Files

| File | Contains |
| --- | --- |
| Profile | One set of rules |
| Collection | A group of ingredients with their categories |
| Scenario | Rules, starting state, and goals |
| Custom game | A running game with its own copy of the rules |
| Content package | Additions for new custom games, see [CONTENT_PACKAGES.md](CONTENT_PACKAGES.md) |

All of them are JSON and at most 5 MB. Small files are written with line breaks, large ones without. A file that cannot be read completely is never written over something you already have: imports always create a new entry.

### Limits

| What | Most |
| --- | --- |
| Profiles, scenarios, content packages | 20 each |
| Custom game slots | 8 |
| Saved experiments | 40 |

Browsers usually give a website about 5 MB of storage. A profile takes about 0.1 MB, and so does each of its earlier versions. A custom game starts at about 0.1 MB, grows to about 0.35 MB, and has a backup of the same size. When storage is full, earlier versions of profiles are removed one by one to make room for games and profiles. If that is not enough, saving fails with a message and the last saved version stays intact.

---

## For developers

### How rules reach the engine

```text
paramRegistry.ts ──┐
contentSchema.ts ──┼─> RulesetSnapshot ──compileRuleset()──> Ruleset ──> engine, service, UI
content/*.ts ──────┘    plain JSON:                          lookups, only
                        { params, content }                  enabled entries
```

- `paramRegistry.ts` declares every setting once. Types, defaults, forms, search, ranges, comparisons, and resets come from that table.
- `contentSchema.ts` does the same for every field of every kind of content. A field that is not listed cannot enter a profile, neither through the Studio nor through an import.
- A **snapshot** is what profiles, scenarios, and saves store. `compileRuleset` turns it into a `Ruleset` once per snapshot.
- Engine functions take the `Ruleset` as an argument. Components read it with `useRules()`. ESLint blocks direct imports of the official constants in components, stores, and sprites, except on the screens that always play by the official rules.

The layers build on each other in one direction. Nothing on the left imports from the right:

```text
types → content → configuration → engine → service → runs
                                                      ├─> preview, scenarios, packages, laboratory, autopilot
                                                      └─> services (storage) → stores → components
```

### Adding a setting

1. Add one entry to `PARAM_GROUPS` in `paramRegistry.ts`. The default has to describe the official game exactly.
2. Read it in the engine from `rules.params`.
3. Run `npx vitest run tests/knobs`. These tests move every setting on its own and fail if nothing in the game reacts. A setting that only affects the display is listed there as such.
4. Add its label and help text to the translations, see below.
5. Run `npm run docs:reference`.

The Studio form, search, validation of the range, comparison, and import need no further code. Rules between settings, such as "closing after opening", go into `configValidation.ts`.

### Adding a field to content

Add it to the type in `types.ts` and to the matching table in `contentSchema.ts`, mark it `optional` so that older files stay valid, and use the neutral value in the engine while it is missing. The knob tests cover content fields as well.

### Adding a condition or an effect

Add it to `RULE_SUBJECTS` or `RULE_TARGETS` in `ruleEngine.ts` with its limits, then supply or apply the value where the trigger runs. Nothing in a rule is ever evaluated as code.

### Translations

The English text is the key: `t("Save profile")`. A text without a translation is shown in English. There are two dictionaries for each language:

- `src/game/i18n/locales/<language>.ts` holds what the main menu, Story Mode, Creative Kitchen, and Challenges show. It is part of the first download.
- `src/game/i18n/extended/<language>.ts` holds the editors, the laboratory, and custom games. It is larger and loads together with the first of these parts.

`npx vitest run tests/i18n.test.ts` lists every text that a language lacks, placeholders that do not match, and texts that are no longer used. Values that contain translated text and are kept between renders belong into `useTextMemo` instead of `useMemo`, so that they follow a change of language.

### Changing the file format

Raise `CONFIG_SCHEMA_VERSION` and add a step to `configMigration.ts` that turns the previous version into the new one. All files of one kind go through the same step. Files from a newer version are refused.

### Keeping the official game unchanged

`tests/golden.test.ts` replays complete games and compares them with `tests/fixtures/official-golden.json`, down to the order of the fields in the save. If it fails, the official game has changed. Update the fixture only for an intended balance change:

```bash
UPDATE_GOLDEN=1 npx vitest run tests/golden.test.ts
```

Everything that only custom games need is stored in `progress.ext`. Its presence is what marks a custom game: the Story save and the cloud client refuse such games.

### Determinism

Custom games advance in fixed steps, take IDs from counters, and use separate random streams for guests, events, and weather. Real time appears only in timestamps, and `Math.random()` only picks the number of a game with a random seed. `tests/customGames.test.ts` plays several days of every preset twice and compares the results.

### Storage

| Key | Content |
| --- | --- |
| `dinnerbits.config.profile.<id>` | One profile |
| `dinnerbits.config.history.<id>` | Its earlier versions |
| `dinnerbits.config.studio.v1` | Default profile, favorites, detail level |
| `dinnerbits.scenario.<id>` | One scenario |
| `dinnerbits.package.<id>`, `dinnerbits.packages.v1` | Packages and their order |
| `dinnerbits.custom.save.<slot>`, `dinnerbits.custom.backup.<slot>` | One custom game and its backup |
| `dinnerbits.custom.index.v1` | Summary of the slots for the menu |
| `dinnerbits.lab.experiments.v1` | Experiments |

Each record is written in one step. If the browser refuses the write, the previous record is still there.

### Security

Imports are measured before they are parsed, limited in depth and size, and copied field by field into new objects; nothing from a file is spread or merged into existing data. IDs, colors, and drawings have to match a fixed pattern. Text is cleaned and always rendered as text. The checksum in a file detects accidental changes; it is not a signature.
