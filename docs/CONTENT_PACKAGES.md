# DinnerBits: Content Packages

A content package adds ingredients, guests, pairings, events, scenarios, and more to new custom games. It is a set of JSON files. A package never contains programs, and DinnerBits never runs anything from one.

Packages are managed under **Configuration Studio → Advanced → Content packages**. They apply to custom games that are started from a profile. Story Mode, running games, and scenarios are not affected: a scenario carries everything it needs in its own file.

Every field, range, and rule is listed in [CONTENT_REFERENCE.md](CONTENT_REFERENCE.md).

## A complete example

Create a folder with these files, then choose **Import a folder**. A test installs exactly this example, so it always works with the current version.

```text
tropical-harmony/
├── manifest.json
├── ingredients/
│   └── ingredients.json
├── flavors/
│   ├── synergies.json
│   └── conflicts.json
├── progression/
│   └── settings.json
├── sprites/
│   └── tropical-harmony.papaya.json
└── locales/
    └── es.json
```

`manifest.json`

```json
{
  "id": "tropical-harmony",
  "name": "Tropical Harmony",
  "version": "1.0.0",
  "author": "Your name",
  "description": "Papaya, a pairing for it, and a rule against sugary dishes.",
  "minimumGameVersion": "1.0.0",
  "dependencies": [],
  "incompatible": []
}
```

`ingredients/ingredients.json`

```json
[
  {
    "id": "tropical-harmony.papaya",
    "name": "Papaya",
    "description": "Soft, orange, and honeyed.",
    "note": "Lime wakes it up.",
    "category": "fruits",
    "rarity": 2,
    "unlockLevel": 1,
    "tags": ["tropical"],
    "shape": "fruit",
    "colors": ["#f08a3c", "#ffc07a", "#b5561d", "#3a2a1b"],
    "flavors": { "salty": 0, "sweet": 4, "sour": 1, "spicy": 0, "bitter": 0, "umami": 0 },
    "cost": 9,
    "sustainable": true
  }
]
```

`flavors/synergies.json`

```json
[
  {
    "id": "tropical-harmony.papaya_coconut",
    "label": "Tropical Harmony",
    "description": "A tropical combination that creates a rich and refreshing flavor.",
    "ingredients": ["tropical-harmony.papaya", "coconut_milk"],
    "bonus": { "sweet": 1, "umami": 1 }
  }
]
```

`flavors/conflicts.json`

```json
[
  {
    "id": "tropical-harmony.excessive_sweetness",
    "name": "Excessive Sweetness",
    "description": "Sugar covers everything else.",
    "trigger": "dish",
    "match": "all",
    "conditions": [
      { "subject": "flavor.sweet", "op": ">=", "value": 4.5 },
      { "subject": "flavor.bitter", "op": "<=", "value": 1 }
    ],
    "effects": [
      { "target": "dish.quality", "op": "add", "value": -0.05 },
      { "target": "flavor.umami", "op": "add", "value": -1 }
    ]
  }
]
```

`progression/settings.json`

```json
{ "progression.startingLevel": 2 }
```

`sprites/tropical-harmony.papaya.json`

```json
{
  "rows": [
    "................",
    "......oo........",
    ".....oggo.......",
    "....oglgo.......",
    "...oommmoo......",
    "..olmmmmmmo.....",
    "..olmmmmmmmo....",
    ".olmmmoommmmo...",
    ".olmmoaaommmo...",
    ".olmmoaaommmdo..",
    ".olmmmoommmmdo..",
    "..olmmmmmmmdo...",
    "..oolmmmmmddo...",
    "....ooddddoo....",
    "......oooo......",
    "................"
  ],
  "palette": {
    "m": "#f08a3c",
    "l": "#ffc07a",
    "d": "#b5561d",
    "a": "#3a2a1b",
    "g": "#6da160",
    "o": "#4a2a18"
  }
}
```

`locales/es.json`

```json
{
  "Papaya": "Papaya",
  "Soft, orange, and honeyed.": "Suave, naranja y con sabor a miel.",
  "Lime wakes it up.": "La lima la despierta.",
  "Tropical Harmony": "Armonía tropical",
  "Excessive Sweetness": "Dulzor excesivo"
}
```

The quickest way to start your own package is the other way round: build the content in the Studio and choose **Create from this profile**. The exported file holds everything that the profile adds to the official game.

## Files

All files are optional, but a package needs at least one of them besides the manifest. Files with other names are listed when the package is imported and otherwise ignored.

| File | Content |
| --- | --- |
| `ingredients/ingredients.json` | Ingredients |
| `ingredients/categories.json` | Ingredient categories |
| `ingredients/collections.json` | Named groups of ingredients |
| `customers/customers.json` | Guests |
| `customers/traits.json` | Traits that guests can combine |
| `flavors/synergies.json` | Pairings |
| `flavors/conflicts.json` | Conflicts, checked whenever a dish is mixed |
| `events/events.json` | Daily events |
| `events/weather.json` | Kinds of weather |
| `events/seasons.json` | Seasons |
| `economy/rules.json` | Rules for prices, pay, costs, guests, and unlocks |
| `staff/employees.json` | Employees |
| `progression/achievements.json` | Achievements |
| `progression/trees.json` | Skill paths |
| `progression/settings.json` | Settings of the Progression section, as `"path": value` |
| `scenarios/scenarios.json` | List of exported scenario files |
| `sprites/<ID>.json` | A drawing for the ingredient, guest, or employee with that ID, see [SPRITE_SPECIFICATION.md](SPRITE_SPECIFICATION.md) |
| `locales/<language>.json` | Translations; the languages are `en`, `es`, `id`, `ja`, `zh`, and `hi` |

Each content file is a list of entries, even when it holds only one. The six flavors and the nine upgrades cannot be changed by packages, because the rest of the game depends on them; profiles can change them.

## Manifest

| Field | Needed | Meaning |
| --- | --- | --- |
| `id` | yes | Lowercase letters, digits, `.`, `_`, and `-`; starts with a letter or digit; up to 40 characters. Never change it: updates and dependencies use it. |
| `name` | yes | Up to 60 characters. |
| `version` | yes | Three numbers, such as `1.4.0`. |
| `description`, `author` | no | Up to 600 and 60 characters. |
| `minimumGameVersion` | no | Oldest DinnerBits version that can use the package. |
| `dependencies` | no | List of `{ "id": "other-package", "version": "1.0.0" }`. The version is the oldest one that will do. |
| `incompatible` | no | IDs of packages that must not be used together with this one. |
| `schemaVersion` | no | Version of the file format, currently `1`. Files from a newer format are refused. |

## IDs

- An entry with a **new ID** is added. An entry with an **existing ID** replaces that entry, also an official one. The preview before the import names every official entry that would change.
- IDs are permanent. Saved games refer to them, so rename the `name`, never the `id`.
- Start your IDs with the package ID, as in the example. Two packages that use the same ID would replace each other.
- An entry with `"enabled": false` stays known but is not used. This is how a package can switch off an official guest or event.

## Folder or single file

A folder is convenient for editing. For sharing, use **Export** to get a single file:

```text
{
  "format": "dinnerbits-package",
  "schemaVersion": 1,
  "manifest": { ... },
  "files": {
    "ingredients/ingredients.json": [ ... ],
    "sprites/tropical-harmony.papaya.json": { ... }
  }
}
```

Both forms go through the same checks. ZIP files are not supported; unpack them first.

## Load order, dependencies, and overlaps

Packages load from top to bottom, and the later one wins when two define the same entry. The Studio lists every overlap. A package has to come after the packages it depends on; **Fix the order** sorts them. Switching a package on also switches on what it needs.

A package that cannot be used (missing dependency, wrong version, incompatible partner) is skipped for new games until the problem is solved, and the Studio says why.

## Running games keep their content

A custom game stores a complete copy of its rules when it starts. Updating, switching off, or removing a package therefore never changes a game that is already running.

If you want a running game to follow the new version, open **Rules of this game** in the pause menu and choose **Apply these changes**. Content that no longer exists stays available where the game already uses it: owned ingredients can still be cooked, and regular guests are still known. It is only no longer sold and no longer drawn for new visits.

## Limits and safety

| Limit | Value |
| --- | --- |
| File size | 5 MB in total |
| Files per package | 200 |
| Scenarios per package | 10 |
| Installed packages | 20 |
| Translations per language | 2,000 |

The limits per kind of content are in the reference.

- Files are parsed as JSON and copied field by field into new objects. Unknown fields are dropped, so a file cannot add hidden data or change built-in objects.
- Text is cleaned of control characters and invisible direction marks, and shortened to its limit. It is always shown as text, never as HTML.
- Colors must be `#rrggbb`. Drawings are 16×16 grids of letters, not image files.
- Rules can only read the listed subjects and change the listed targets, and every result is kept within fixed bounds.
- A package is checked on top of the official game before it is installed. Errors are shown with the entry they belong to.
