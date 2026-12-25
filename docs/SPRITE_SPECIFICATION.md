# DinnerBits: Sprite Specification

This page describes the pixel art that players and package authors can add. The art built into the game is covered in [ASSET_GUIDELINES.md](ASSET_GUIDELINES.md).

DinnerBits does not load image files. A drawing is a small text grid in JSON, which keeps the style consistent, scales cleanly, works offline, and cannot carry anything harmful.

## Ingredient drawings

An ingredient has either a built-in **shape** with four colors, or its own **drawing**. The drawing wins when both are present.

### Format

```json
{
  "rows": [
    "................",
    "................",
    ".......oo.......",
    "......oggo......",
    ".....ooggoo.....",
    "....olmmmmdo....",
    "...olwmmmmmdo...",
    "...olmmmmmmdo...",
    "...ommmmmmmdo...",
    "...ommmmammdo...",
    "...odmmmmmddo...",
    "....odmmmddo....",
    ".....odddoo.....",
    "......ooo.......",
    "................",
    "................"
  ],
  "palette": {
    "m": "#d8483a",
    "l": "#f58a72",
    "d": "#8f2a26",
    "a": "#ffd27d",
    "g": "#6da160",
    "w": "#fff4e4",
    "o": "#2b1512"
  }
}
```

- `rows` has exactly 16 strings of exactly 16 characters. The first string is the top row.
- Every character is one of the letters below, or `.` for a transparent pixel.
- `palette` gives each letter that is used a color as `#rrggbb`. Transparency, short colors such as `#fff`, and color names are not accepted.

| Letter | Role |
| --- | --- |
| `m` | Main color |
| `l` | Light, for the lit side |
| `d` | Dark, for the shaded side |
| `a` | Accent, such as seeds or a pattern |
| `g` | Green, for leaves and stems |
| `w` | White, for highlights |
| `o` | Outline |

The names describe the intended use; any color is allowed for any letter. A grid of another size, an unknown letter, or a letter without a color makes the whole drawing invalid. It is then left out, and the ingredient shows its shape instead.

### Where it goes

- **In the Studio:** Ingredients → open an entry → Pixel sprite. The editor draws with the mouse, touch, or the keyboard (arrow keys move, Space paints).
- **In a content package:** either the `sprite` field of an ingredient, or a file named `sprites/<ingredient ID>.json`. The file can also redraw an official ingredient.

### Style

- Draw a one-pixel outline with `o`, and keep at least one transparent pixel at the edge.
- Light comes from the top left: `l` and `w` on the upper left, `d` on the lower right.
- Use three to five colors. The drawing has to stay readable at 13 pixels, its smallest size in the game (the list of served dishes).
- Avoid single stray pixels and half-transparent looking patterns.

## Guests and staff

Guests and employees use the built-in characters, each 16×20 pixels. They can be varied without drawing:

| Field | Values |
| --- | --- |
| `sprite` | one of the 36 characters, for example `grandma`, `student`, `fisher`, or `robot`. [CONTENT_REFERENCE.md](CONTENT_REFERENCE.md) lists all of them. |
| `accent` | `#rrggbb` |
| `outfit.color` | `#rrggbb` for the clothes, or `""` for the original color |
| `outfit.accessory` | `none`, `cap`, `glasses`, `scarf`, `flower`, `crown` |

An employee without a `sprite` shows the first letter of the name, or the chef when the outfit is changed.

### Own drawings of people

A `drawing` replaces the character of a guest or an employee. It works like an ingredient drawing, with 20 rows of 16 characters and its own letters:

```json
{
  "rows": [
    "................",
    "......aa........",
    ".....aaaaoo.....",
    "....aaaaaaso....",
    "...aaaaaaaao....",
    "...ddddddddo....",
    "....hskssksho...",
    "....gssssssg....",
    "....ossmmssso...",
    ".....osssso.....",
    "......oooo......",
    "....occcccco....",
    "...occaccacco...",
    "..occcccccccco..",
    "..occcccccccco..",
    "..oscccccccsso..",
    "...occcccccco...",
    "....occcccco....",
    "....oooooooo....",
    "................"
  ],
  "palette": {
    "s": "#d9a273",
    "h": "#5a3a28",
    "c": "#5f8a46",
    "a": "#e8b12c",
    "g": "#2f2a28",
    "m": "#b8544b",
    "k": "#1b1119",
    "d": "#3a2b32",
    "o": "#181018"
  }
}
```

| Letter | Role |
| --- | --- |
| `s`, `S` | Skin, light and shaded |
| `h`, `H` | Hair, light and shaded |
| `c`, `C` | Clothes, light and shaded |
| `a` | Accent, such as a hat, a scarf, or an apron |
| `g` | Second accent, such as glasses |
| `m` | Mouth |
| `k` | Eyes |
| `w` | White |
| `d` | Dark detail |
| `o` | Outline |

The outfit is applied on top: `outfit.color` recolors everything drawn with `c`, and accessories are placed for a head in columns 5 to 12 with the eyes in row 7, counted from 1. Leave the last row empty, so that the person sits on the chair.

- **In the Studio:** Customers or Staff → open an entry → Pixel sprite → Draw. The editor starts with the current character.
- **In a content package:** the `drawing` field, or a file named `sprites/<guest or employee ID>.json`.

## Icons and rooms

Events, weather, seasons, upgrades, achievements, and scenarios choose from built-in icons, listed in [CONTENT_REFERENCE.md](CONTENT_REFERENCE.md). Restaurant rooms combine the eight built-in themes: every part of the room (walls, floor, tables, and so on) can follow the theme or use the version of another one.
