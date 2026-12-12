/* eslint-disable react-refresh/only-export-components */
import type { CSSProperties, ReactNode } from "react";
import type {
  CustomerSpriteKey,
  FlavorKey,
  IngredientShape,
} from "../domain/types";
import { FLAVORS } from "../domain/flavors";

type Palette = Record<string, string>;

export interface SpriteDef {
  rows: string[];
  palette: Palette;
  width: number;
  height: number;
}

const BASE_CUSTOMER_PALETTE: Palette = {
  o: "#181018",
  w: "#fff7e0",
  k: "#1b1119",
  m: "#b8544b",
  d: "#3a2b32",
};

function rows16(rows: string[]): string[] {
  return rows.map((row) => row.padEnd(16, ".").slice(0, 16));
}

function mergeRows(base: string[], ...layers: string[][]): string[] {
  const height = Math.max(base.length, ...layers.map((layer) => layer.length));
  const output: string[] = [];
  for (let y = 0; y < height; y++) {
    const baseRow = base[y] ?? "................";
    const chars = baseRow.padEnd(16, ".").slice(0, 16).split("");
    for (const layer of layers) {
      const layerRow = layer[y];
      if (!layerRow) continue;
      for (let x = 0; x < 16; x++) {
        const ch = layerRow[x];
        if (ch && ch !== ".") chars[x] = ch;
      }
    }
    output.push(chars.join(""));
  }
  return output;
}

function paint(
  cells: Array<[number, number, string]>,
): string[] {
  const rows = Array.from({ length: 20 }, () => Array.from({ length: 16 }, () => "."));
  for (const [x, y, ch] of cells) {
    if (y >= 0 && y < 20 && x >= 0 && x < 16) rows[y][x] = ch;
  }
  return rows.map((row) => row.join(""));
}

const CUSTOMER_BASE = rows16([
  "................",
  "................",
  ".....oooooo.....",
  "....osssssso....",
  "....osssssso....",
  "....osssssso....",
  "....oskssksso...",
  "....osssssso....",
  "....ossmmssso...",
  ".....osssso.....",
  "......oooo......",
  "....occcccco....",
  "...occcccccco...",
  "..occcccccccco..",
  "..occcccccccco..",
  "..oscccccccsso..",
  "...occcccccco...",
  "....occcccco....",
  "....oooooooo....",
  "................",
]);

const GREY_BUN = rows16([
  "................",
  "......hhhh......",
  ".....hhhhhh.....",
  "....hhhhhhhh....",
  "....hh....hh....",
  "...hh......hh...",
  "...h........h...",
  "...h........h...",
  "...hh......hh...",
  "....h......h....",
]);

const STUDENT_BEANIE = rows16([
  "................",
  "......aa........",
  ".....aaaa.......",
  "....aaaaaa......",
  "...aaaaaaaa.....",
  "...dddddddd.....",
  "....h......h....",
]);

const CRITIC_HAIR = rows16([
  "................",
  "................",
  ".....hhhhhh.....",
  "....hhhhhhhh....",
  "....hhhhhhhh....",
  "....hhhhhhhh....",
  "....h......h....",
  "....h......h....",
]);

const TRAVELER_HAT = rows16([
  "................",
  "....aaaaaaaa....",
  "...aaaaaaaaaa...",
  "..aaaaaaaaaaaa..",
  "..dddddddddddd..",
  "................",
  "....h......h....",
  "....h......h....",
]);

const SWEET_BOB = rows16([
  "................",
  ".....hhhhhh.....",
  "....hhhhhhhh....",
  "...hhhhhhhhhh...",
  "...hh......hh...",
  "..hh........hh..",
  "..hh........hh..",
  "..hh........hh..",
  "..hh........hh..",
  "...hh......hh...",
]);

const SPICE_MOHAWK = rows16([
  "................",
  ".......h........",
  "......h.h.......",
  ".....h.h.h......",
  "....hhhhhhh.....",
  "....h.hhh.h.....",
  "....h.....h.....",
]);

const MYSTERY_HOOD = rows16([
  "................",
  ".....aaaaaa.....",
  "....aaaaaaaa....",
  "...aaaaaaaaaa...",
  "..aaaaaaaaaaaa..",
  "..aa........aa..",
  "..aa........aa..",
  "..aa........aa..",
  "...aa......aa...",
  "....aaaaaaaa....",
]);

const BLOGGER_BERET = rows16([
  "................",
  "......aaaa......",
  ".....aaaaaa.....",
  "....aaaaaaaa....",
  "...aaaaaaaaaa...",
  "....dddddddd....",
  "....h......h....",
]);

const COLLECTOR_HAT = rows16([
  "................",
  "....aaaaaaaa....",
  "...aaaaaaaaaa...",
  "..dddddddddddd..",
  "................",
  "....h......h....",
  "....h......h....",
]);

const CHEF_TOQUE = rows16([
  "................",
  ".....aaaaaa.....",
  "....aaaaaaaa....",
  "....aaaaaaaa....",
  "....aaaaaaaa....",
  "...dddddddddd...",
  "....h......h....",
]);

const CUSTOMER_PALETTES: Record<CustomerSpriteKey, Palette> = {
  grandma: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#f0c3a2",
    S: "#d79b78",
    h: "#e9e4da",
    H: "#bbb3a6",
    c: "#9a7aa8",
    C: "#6d5279",
    a: "#d4b483",
    g: "#4b3b2b",
  },
  student: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#d9a273",
    S: "#b47b4f",
    h: "#5a3a28",
    H: "#3b2519",
    c: "#5f8a46",
    C: "#3f622e",
    a: "#e8b12c",
    g: "#2f2a28",
  },
  critic: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#e3b18f",
    S: "#c28c6c",
    h: "#3b2a3f",
    H: "#251a29",
    c: "#432c4e",
    C: "#2b1b33",
    a: "#b07acc",
    g: "#d9c6b0",
  },
  traveler: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#b97a50",
    S: "#955c37",
    h: "#2f221c",
    H: "#1d140f",
    c: "#2f7f80",
    C: "#1e5859",
    a: "#f0c857",
    g: "#d7c09a",
  },
  sweet: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#f1c7b1",
    S: "#d39f86",
    h: "#d97c9e",
    H: "#a45675",
    c: "#f4a7c3",
    C: "#b56c8b",
    a: "#fff0d0",
    g: "#7e4b60",
  },
  spice: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#c8865a",
    S: "#a56640",
    h: "#2f1e1a",
    H: "#1a0f0d",
    c: "#b8423c",
    C: "#7f2823",
    a: "#f0a93b",
    g: "#3a1a14",
  },
  mystery: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#b78f9f",
    S: "#96707f",
    h: "#221a2b",
    H: "#140f1a",
    c: "#4a3b60",
    C: "#2e243d",
    a: "#8a7aa8",
    g: "#d8c9e0",
  },
  blogger: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#eac19c",
    S: "#c7986f",
    h: "#8a5a3b",
    H: "#5d3a25",
    c: "#e0a53d",
    C: "#a66f1d",
    a: "#6cc7c3",
    g: "#6d4a2d",
  },
  collector: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#d7a477",
    S: "#b47f51",
    h: "#6a4630",
    H: "#452a1a",
    c: "#6d8a4a",
    C: "#4a622f",
    a: "#d9b878",
    g: "#d7c09a",
  },
  chef: {
    ...BASE_CUSTOMER_PALETTE,
    s: "#e6b795",
    S: "#c08d6b",
    h: "#4a3830",
    H: "#2e211b",
    c: "#e8e3da",
    C: "#bbb4a8",
    a: "#c33e3b",
    g: "#4a3830",
  },
};

function buildCustomerSprite(key: CustomerSpriteKey): SpriteDef {
  const glasses = paint([
    [5, 6, "g"],
    [7, 6, "g"],
    [10, 6, "g"],
    [12, 6, "g"],
  ]);
  const bowTie = paint([
    [7, 11, "a"],
    [8, 11, "a"],
    [6, 12, "a"],
    [9, 12, "a"],
  ]);
  const shawl = paint([
    [5, 11, "a"],
    [6, 11, "a"],
    [7, 11, "a"],
    [8, 11, "a"],
    [9, 11, "a"],
    [10, 11, "a"],
    [4, 12, "a"],
    [11, 12, "a"],
  ]);
  const scarf = paint([
    [4, 11, "a"],
    [5, 11, "a"],
    [6, 11, "a"],
    [7, 11, "a"],
    [8, 11, "a"],
    [9, 11, "a"],
    [10, 11, "a"],
    [11, 11, "a"],
    [7, 12, "a"],
    [8, 12, "a"],
  ]);
  const hoodCollar = paint([
    [5, 11, "a"],
    [6, 11, "a"],
    [7, 11, "a"],
    [8, 11, "a"],
    [9, 11, "a"],
    [10, 11, "a"],
    [4, 12, "a"],
    [11, 12, "a"],
  ]);
  const phone = paint([
    [12, 13, "g"],
    [12, 14, "g"],
    [12, 15, "w"],
  ]);
  const toqueBand = paint([
    [4, 6, "d"],
    [5, 6, "d"],
    [10, 6, "d"],
    [11, 6, "d"],
  ]);
  const apron = paint([
    [7, 13, "a"],
    [8, 13, "a"],
    [7, 14, "a"],
    [8, 14, "a"],
    [7, 15, "a"],
    [8, 15, "a"],
    [7, 16, "a"],
    [8, 16, "a"],
    [6, 17, "a"],
    [7, 17, "a"],
    [8, 17, "a"],
    [9, 17, "a"],
  ]);
  const buttons = paint([
    [7, 13, "d"],
    [8, 16, "d"],
  ]);
  const bow = paint([
    [10, 1, "a"],
    [11, 1, "a"],
    [10, 2, "a"],
    [11, 2, "a"],
  ]);
  const headband = paint([
    [4, 5, "a"],
    [5, 5, "a"],
    [6, 5, "a"],
    [7, 5, "a"],
    [8, 5, "a"],
    [9, 5, "a"],
    [10, 5, "a"],
    [11, 5, "a"],
  ]);
  const hatLeaf = paint([
    [10, 0, "c"],
    [11, 0, "c"],
    [12, 1, "c"],
  ]);

  let layers: string[][] = [];
  switch (key) {
    case "grandma":
      layers = [GREY_BUN, glasses, shawl];
      break;
    case "student":
      layers = [STUDENT_BEANIE, paint([[4, 7, "g"], [11, 7, "g"]]), paint([[6, 12, "a"], [9, 12, "a"]])];
      break;
    case "critic":
      layers = [CRITIC_HAIR, glasses, bowTie];
      break;
    case "traveler":
      layers = [TRAVELER_HAT, scarf];
      break;
    case "sweet":
      layers = [SWEET_BOB, bow, shawl];
      break;
    case "spice":
      layers = [SPICE_MOHAWK, headband];
      break;
    case "mystery":
      layers = [MYSTERY_HOOD, hoodCollar];
      break;
    case "blogger":
      layers = [BLOGGER_BERET, scarf, phone];
      break;
    case "collector":
      layers = [COLLECTOR_HAT, glasses, hatLeaf];
      break;
    case "chef":
      layers = [CHEF_TOQUE, toqueBand, apron, buttons];
      break;
    default:
      layers = [];
  }

  return {
    rows: mergeRows(CUSTOMER_BASE, ...layers),
    palette: CUSTOMER_PALETTES[key],
    width: 16,
    height: 20,
  };
}

export const CUSTOMER_SPRITES: Record<CustomerSpriteKey, SpriteDef> = {
  grandma: buildCustomerSprite("grandma"),
  student: buildCustomerSprite("student"),
  critic: buildCustomerSprite("critic"),
  traveler: buildCustomerSprite("traveler"),
  sweet: buildCustomerSprite("sweet"),
  spice: buildCustomerSprite("spice"),
  mystery: buildCustomerSprite("mystery"),
  blogger: buildCustomerSprite("blogger"),
  collector: buildCustomerSprite("collector"),
  chef: buildCustomerSprite("chef"),
};

const INGREDIENT_SHAPES: Record<IngredientShape, string[]> = {
  fish: [
    "................",
    "................",
    "..........oooo..",
    ".........ommmmo.",
    "..oo....ommmmmo.",
    ".omo..oommmmmmo.",
    "omooommmmmmmmwo.",
    ".ommmmmmmmmmmmo.",
    "..oooommmmmmmo..",
    "......ommmmmmo..",
    ".......ommmmo...",
    "........oooo....",
    "................",
    "................",
    "................",
    "................",
  ],
  shrimp: [
    "..oo............",
    ".ommo...........",
    "..ommo..........",
    "...ommo.........",
    "....ommo........",
    ".....ommo.......",
    "......ommo......",
    ".......ommo.....",
    "......oommo.....",
    ".....ommmo......",
    "....ommmo.......",
    "...ommo.........",
    "..ommmo.........",
    "..ommmo.........",
    "...ooo..........",
    "................",
  ],
  chili: [
    "................",
    "............gg..",
    "...........ggg..",
    "..........oo....",
    ".........ommo...",
    "........ommmo...",
    ".......ommmmo...",
    "......ommmmo....",
    ".....ommmmo.....",
    "....ommmmo......",
    "...ommmmo.......",
    "..ommmmo........",
    "..ommo..........",
    "..oo............",
    "................",
    "................",
  ],
  crystal: [
    "................",
    ".......oo.......",
    "......olmo......",
    ".....olmmmo.....",
    "..oo.ommmmo.oo..",
    ".olmo.oooo.omlo.",
    ".ommmmooooommmo.",
    ".ommmmo..ommmmo.",
    "..oooo....oooo..",
    ".....oo.........",
    "....olmo........",
    "...olmmmo.......",
    "...ommmmo.......",
    "....oooo........",
    "................",
    "................",
  ],
  citrus: [
    "................",
    "........gg......",
    ".......gggg.....",
    "......ooooo.....",
    ".....ommmmmo....",
    "....omlmmmmmo...",
    "...omlmmmmmmmo..",
    "...ommmmmmmmmo..",
    "...ommmmmmmmmo..",
    "....ommmmmmmo...",
    ".....ommmmmo....",
    "......ooooo.....",
    "................",
    "................",
    "................",
    "................",
  ],
  tomato: [
    "................",
    ".......gg.......",
    "......gggg......",
    ".....ooooo......",
    "....ommmmmo.....",
    "...ommmmmmmo....",
    "..ommlmmmmmmo...",
    "..ommmmmmmmmo...",
    "..ommmmmmmmmo...",
    "...ommmmmmmo....",
    "....ommmmmo.....",
    ".....ooooo......",
    "................",
    "................",
    "................",
    "................",
  ],
  mushroom: [
    "................",
    ".....ooooo......",
    "...oommmmoo.....",
    "..ommmmmmmmo....",
    "..ommmmmmmmo....",
    "..ommmmmmmmo....",
    "....oooooo......",
    "....ollllo......",
    "....ollllo......",
    "....ollllo......",
    "....ollllo......",
    ".....oooo.......",
    "................",
    "................",
    "................",
    "................",
  ],
  leaf: [
    "................",
    "........gg......",
    ".......gggg.....",
    "......gggggg....",
    ".....ggggggg....",
    "....gggggggg....",
    "...ggggggggg....",
    "..gggggggggg....",
    ".ggggggggggg....",
    "..ggggggggg.....",
    "...gggggggg.....",
    "....gggggg......",
    ".....ggggg......",
    "......ggg.......",
    ".......g........",
    "................",
  ],
  bottle: [
    "................",
    "......oooo......",
    "......oaao......",
    "......oaao......",
    "......ommo......",
    ".....oooomo.....",
    ".....ommmmo.....",
    ".....ommlmo.....",
    ".....ommmmo.....",
    ".....ommmmo.....",
    ".....ommmmo.....",
    ".....ommmmo.....",
    ".....ommmmo.....",
    "......oooo......",
    "................",
    "................",
  ],
  jar: [
    "................",
    "................",
    "....oooooooo....",
    "....ollllllo....",
    "....ommmmmmo....",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "....oooooooo....",
    "................",
    "................",
    "................",
    "................",
  ],
  cheese: [
    "................",
    "................",
    "....oooooooo....",
    "...ommmmmmmmo...",
    "..ommmmmmmmmmo..",
    "..omldmmmmmmmo..",
    "..ommmmmmmmdmo..",
    "..ommmdmmmmmmo..",
    "..ommmmmmmmdo...",
    "...ommmmmmmo....",
    "....ommmmmo.....",
    ".....oooooo.....",
    "................",
    "................",
    "................",
    "................",
  ],
  grain: [
    "................",
    "................",
    "................",
    "....oooooooo....",
    "...ommmmmmmmo...",
    "...owwwwwwwwo...",
    "..owwwwwwwwwwo..",
    "..owwwwwwwwwwo..",
    "...owwwwwwwwo...",
    "....oooooooo....",
    ".......oo.......",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  steak: [
    "................",
    "................",
    "................",
    "....oooooooo....",
    "...ommmmmmmmo...",
    "..ommmlmmmmmmo..",
    "..ommmmmmmdmmo..",
    "..ommmdmmmmmmo..",
    "...ommmmmmmmo...",
    "....oooooooo....",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  fruit: [
    "................",
    "........gg......",
    ".......gggg.....",
    "......ooooo.....",
    ".....ommmmmo....",
    "....omlmmmmmo...",
    "...omlmmmmmmmo..",
    "...ommmmmmmmmo..",
    "...ommmmmmmmmo..",
    "....ommmmmmmo...",
    ".....ommmmmo....",
    "......ooooo.....",
    "................",
    "................",
    "................",
    "................",
  ],
  root: [
    "................",
    "......oo........",
    ".....ommo.......",
    "....ommmmo......",
    "...ommmmmmmo....",
    "...ommmmmmmo....",
    "....ommmmmo.....",
    ".....ommmo......",
    "......ommo......",
    ".......omo......",
    "........oo......",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  truffle: [
    "................",
    "................",
    ".....oooooo.....",
    "...oommmmmmoo...",
    "..ommmmmmmmmmo..",
    "..ommdmmmmmmmo..",
    ".ommmmmmmmmmmmo.",
    ".ommmmmmmdmmmmo.",
    "..ommmmmmmmmmo..",
    "...ommmmmmmmo...",
    "....oooooooo....",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  flower: [
    "................",
    ".......a........",
    "......aaa.......",
    ".....aa.aa......",
    "....a..m..a.....",
    "....aa.m.aa.....",
    ".....a.m.a......",
    ".......m........",
    ".......g........",
    ".......g........",
    "......ggg.......",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  chocolate: [
    "................",
    "................",
    "................",
    "...oooooooooo...",
    "...ommmmmmmmo...",
    "...omldddddmo...",
    "...ommmmmmmmo...",
    "...omldddddmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...oooooooooo...",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  drumstick: [
    "................",
    "................",
    ".....oooo.......",
    "....ommmmo......",
    "...ommmmmmo.....",
    "...ommmmmmo.....",
    "....ommmmo......",
    ".....ommo.......",
    "......omo.......",
    ".......oo.......",
    ".......g........",
    "......gggg......",
    ".....gggggg.....",
    "................",
    "................",
    "................",
  ],
  butter: [
    "................",
    "................",
    "................",
    "....oooooooo....",
    "...omllllllmo...",
    "...ommmmmmmmo...",
    "...ommmmmmmmo...",
    "...oooooooooo...",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
};

const INGREDIENT_CACHE = new Map<string, SpriteDef>();

export function getIngredientSprite(
  shape: IngredientShape,
  colors: [string, string, string, string],
): SpriteDef {
  const key = `${shape}:${colors.join(",")}`;
  const cached = INGREDIENT_CACHE.get(key);
  if (cached) return cached;
  const palette: Palette = {
    m: colors[0],
    l: colors[1],
    d: colors[2],
    a: colors[3],
    g: colors[3],
    w: "#fff8e7",
    o: "#1a1018",
  };
  const sprite: SpriteDef = {
    rows: INGREDIENT_SHAPES[shape] ?? INGREDIENT_SHAPES.crystal,
    palette,
    width: 16,
    height: 16,
  };
  INGREDIENT_CACHE.set(key, sprite);
  return sprite;
}

export const FLAVOR_INGREDIENT_ICONS: Record<
  FlavorKey,
  { shape: IngredientShape; colors: [string, string, string, string] }
> = {
  salty: { shape: "crystal", colors: ["#b9ddec", "#effbff", "#6e9cb3", "#e7f1f5"] },
  sweet: { shape: "crystal", colors: ["#ffb3cf", "#ffe2ee", "#c06d8b", "#fff0d0"] },
  sour: { shape: "citrus", colors: ["#f6d743", "#fff08a", "#a38b1d", "#8fbf4a"] },
  spicy: { shape: "chili", colors: ["#e4574f", "#ff8b7c", "#912b28", "#5f8a45"] },
  bitter: { shape: "leaf", colors: ["#6da160", "#b7d9a8", "#3f6b37", "#8fbf7f"] },
  umami: { shape: "mushroom", colors: ["#b07acc", "#e0c8ec", "#6b467f", "#f2e4cc"] },
};

const PLATE_SPRITE: string[] = [
  "................",
  "................",
  "................",
  "......oooo......",
  "....oommmmoo....",
  "...ommmmmmmmo...",
  "..owwwwwwwwwwo..",
  ".owwwwwwwwwwwwo.",
  ".owwwwwwwwwwwwo.",
  ".owwwwwwwwwwwwo.",
  "..owwwwwwwwwwo..",
  "...owwwwwwwwo...",
  "....oooooooo....",
  "................",
  "................",
  "................",
];

export function getDishSprite(dominant: FlavorKey): SpriteDef {
  const flavor = FLAVORS[dominant];
  const plateColor = "#e9dfc8";
  const palette: Palette = {
    o: "#1a1018",
    w: "#9a8f7c",
    m: flavor.color,
    l: flavor.dark,
    d: flavor.dark,
    a: "#8fbf7f",
    g: "#8fbf7f",
  };
  return {
    rows: PLATE_SPRITE.map((row) => row.replace(/w/g, "p").replace(/m/g, "f")),
    palette: { ...palette, p: plateColor, f: flavor.color },
    width: 16,
    height: 16,
  };
}

export interface PixelSpriteProps {
  sprite: SpriteDef;
  size?: number;
  className?: string;
  style?: CSSProperties;
  flip?: boolean;
  alt?: string;
  title?: string;
}

/** Render a pixel matrix as crisp SVG rectangles. */
export function PixelSprite({
  sprite,
  size = 48,
  className = "",
  style,
  flip = false,
  alt,
  title,
}: PixelSpriteProps) {
  const { rows, palette, width, height } = sprite;
  const rects: ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      if (!ch || ch === ".") continue;
      const color = palette[ch];
      if (!color) continue;
      rects.push(
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} />,
      );
    }
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={size}
      height={(size * height) / width}
      className={`sprite-pixel ${className}`}
      style={{
        ...style,
        transform: flip ? `${style?.transform ?? ""} scaleX(-1)` : style?.transform,
      }}
      role={alt ? "img" : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {rects}
    </svg>
  );
}

export function CustomerSprite({
  variant,
  size = 48,
  className,
  alt,
  flip,
  style,
}: {
  variant: CustomerSpriteKey;
  size?: number;
  className?: string;
  alt?: string;
  flip?: boolean;
  style?: CSSProperties;
}) {
  return (
    <PixelSprite
      sprite={CUSTOMER_SPRITES[variant] ?? CUSTOMER_SPRITES.grandma}
      size={size}
      className={className}
      alt={alt}
      flip={flip}
      style={style}
    />
  );
}