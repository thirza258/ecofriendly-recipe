/**
 * How the star guests look.
 *
 * One description feeds both drawings of a star: the large portrait of the story
 * scenes (portraits.ts) and the small character that sits at a table.
 */
import type { PixelSpriteData, StarKey } from "../domain/types";
import { person, type Colors, type Layer } from "./people";
import { darker } from "./shades";

export type HairStyle =
  | "none" | "crop" | "side" | "spikes" | "quiff" | "pompadour" | "slick" | "bowl" | "sides" | "curls" | "afro"
  | "bun" | "ponytail" | "bob" | "long" | "waves" | "bangs";
export type BeardStyle = "full" | "goatee" | "moustache" | "stubble" | "handlebar" | "grand";
type HatStyle = "toque" | "bandana" | "beret" | "cap" | "headband" | "cowboy" | "sunhat" | "flower" | "headphones" | "ribbon";
type OutfitStyle =
  | "chef" | "polo" | "suit" | "tee" | "hoodie" | "dress" | "apron" | "sequin" | "flannel" | "leather" | "wrap" | "batik" | "sweater";
type PropStyle =
  | "spatula" | "whisk" | "ladle" | "mic" | "wok" | "cake" | "herb" | "jar" | "notebook" | "cup" | "salt" | "pin" | "flame" | "chopsticks" | "cheese";
type Part<Style> = [style: Style, color: string, second?: string];

export interface Look {
  /** Base skin color. Light and shade follow from it. */
  skin: string;
  face?: "oval" | "round" | "long" | "square";
  /** Iris color. */
  eyes?: string;
  hair: Part<HairStyle>;
  /** Brow color, if it differs from the hair. */
  brows?: string;
  heavyBrows?: boolean;
  beard?: Part<BeardStyle>;
  lips?: string;
  lashes?: boolean;
  lines?: boolean;
  freckles?: boolean;
  glasses?: Part<"round" | "square" | "shades">;
  earrings?: string;
  hat?: Part<HatStyle>;
  outfit: Part<OutfitStyle>;
  prop?: Part<PropStyle>;
}

export const STAR_LOOKS: Record<StarKey, Look> = {
  // Television and restaurants
  gordo: { skin: "#f0c4a2", face: "long", eyes: "#4a86b8", hair: ["spikes", "#e6b85a"], lines: true, heavyBrows: true, outfit: ["chef", "#f4efe4", "#2f4a7a"], prop: ["spatula", "#c8cedb"] },
  rojak: { skin: "#e3b080", face: "round", hair: ["bowl", "#241c22"], outfit: ["polo", "#f08a2c", "#fff7e0"], prop: ["wok", "#f0dfa0", "#6fa84a"] },
  jimmy: { skin: "#f0c8a8", eyes: "#5a8a5a", hair: ["quiff", "#b98a4a"], freckles: true, outfit: ["flannel", "#4a7fb8", "#fff7e0"], prop: ["herb", "#6fae52"] },
  nella: { skin: "#f2cfb4", hair: ["waves", "#3a2026"], lashes: true, lips: "#b8324a", earrings: "#ffd97a", outfit: ["dress", "#8c2440", "#ffd97a"], prop: ["cake", "#5a3424", "#f4c4d0"] },
  buddy: { skin: "#eab48a", face: "square", hair: ["spikes", "#f6efc8"], brows: "#8a6a3a", beard: ["goatee", "#f0e2b0"], glasses: ["shades", "#2a2430"], outfit: ["tee", "#d23a2f", "#ffc857"], prop: ["flame", "#f0762c", "#ffe07a"] },
  julienne: { skin: "#f3cfb6", face: "long", hair: ["curls", "#8a5a3a"], lines: true, lips: "#c24a56", earrings: "#fff7e0", outfit: ["apron", "#6c8fc4", "#fff3dc"], prop: ["whisk", "#c9474a"] },
  beau: { skin: "#d79e74", face: "square", hair: ["slick", "#1e181c"], beard: ["full", "#2a2024"], glasses: ["shades", "#1c1a22"], outfit: ["tee", "#f4f1ea", "#f4f1ea"], prop: ["salt", "#ffffff"] },
  noir: { skin: "#ecc0a0", face: "long", hair: ["long", "#4a3a34"], beard: ["stubble", "#4a3a34"], lines: true, heavyBrows: true, outfit: ["leather", "#3f3846", "#e8dcc0"], prop: ["ladle", "#b8602c"] },
  wolfie: { skin: "#efc3a0", face: "round", hair: ["side", "#8a6a4a"], outfit: ["chef", "#fbf7ee", "#c43f4a"], hat: ["toque", "#fbf7ee", "#e9e2d4"], prop: ["pin", "#d9a868"] },
  saul: { skin: "#ecbb96", face: "square", eyes: "#3f8fd0", hair: ["quiff", "#c9c9cf"], beard: ["goatee", "#dcdce2"], outfit: ["polo", "#3f4f72", "#fff7e0"], prop: ["pin", "#d9a868"] },
  merry: { skin: "#f4d4be", eyes: "#4f86b0", hair: ["bob", "#ecd9a8"], lashes: true, lips: "#d0626a", outfit: ["sweater", "#e58aa0", "#fff3e0"], prop: ["cake", "#e8c27a", "#d2455a"] },
  maximo: { skin: "#e6b28a", hair: ["curls", "#8a8580"], beard: ["full", "#97928c"], glasses: ["round", "#2a2630"], outfit: ["chef", "#3a3640", "#e8dcc0"], prop: ["cheese", "#f0c85a"] },
  foama: { skin: "#eab991", face: "round", hair: ["curls", "#4a3a34"], outfit: ["chef", "#eaf2f7", "#5fb0c8"], glasses: ["square", "#5fb0c8"], prop: ["jar", "#cfe8f0", "#ffffff"] },
  rune: { skin: "#f0cbb0", eyes: "#5a7a4a", hair: ["side", "#6a4a30"], beard: ["stubble", "#6a4a30"], outfit: ["sweater", "#6a7f5a", "#d9c7a0"], prop: ["herb", "#8fb05a"] },
  nobi: { skin: "#e8bd92", face: "round", hair: ["crop", "#5a5558"], lines: true, hat: ["headband", "#f4efe4", "#d2443f"], outfit: ["wrap", "#2f3a5c", "#e8dcc0"], prop: ["chopsticks", "#a8623a"] },
  jiroku: { skin: "#e6b98e", face: "long", hair: ["none", "#d0ccc4"], brows: "#b8b2a8", lines: true, glasses: ["square", "#4a4450"], outfit: ["wrap", "#e9e3d4", "#b8c4d0"], prop: ["cup", "#5f7a6a", "#a8c46a"] },
  dash: { skin: "#e6b688", face: "round", hair: ["crop", "#1f1a1e"], beard: ["stubble", "#2a2226"], hat: ["cap", "#d2443f", "#fff7e0"], outfit: ["tee", "#3f4656", "#f2a33a"], prop: ["cup", "#f2e6c8", "#e8943a"] },
  marta: { skin: "#f3d2b8", hair: ["bob", "#e6c98a"], lips: "#c86a70", eyes: "#6a5a40", outfit: ["flannel", "#7fa8a0", "#fff7e0"], prop: ["notebook", "#5f8f7a", "#fff7e0"] },
  raya: { skin: "#f0c6a0", face: "round", hair: ["waves", "#7a4a2c"], lashes: true, lips: "#d0525a", hat: ["ribbon", "#e4574f", "#ffd97a"], outfit: ["tee", "#f28b50", "#ffd97a"], prop: ["spatula", "#c8cedb"] },
  gardenia: { skin: "#f3cfb2", face: "round", hair: ["bob", "#5a3a2a"], lips: "#c25a62", hat: ["sunhat", "#ecd9a0", "#c9657a"], outfit: ["polo", "#5f86b8", "#fff7e0"], prop: ["cup", "#fff7e0", "#8a4a2c"] },
  emerald: { skin: "#e8b48a", face: "round", hair: ["crop", "#2a2024"], heavyBrows: true, outfit: ["chef", "#f4efe4", "#3fa06a"], prop: ["jar", "#3fa06a", "#fff7e0"] },
  // Books, videos, and big ideas
  browning: { skin: "#f0c5a2", face: "long", hair: ["spikes", "#c98a4a"], beard: ["goatee", "#c98a4a"], glasses: ["round", "#3a3440"], outfit: ["suit", "#7a5a8a", "#f2c14e"], prop: ["whisk", "#f2c14e"] },
  papa: { skin: "#efc6a4", hair: ["bun", "#3a2a22"], beard: ["full", "#3a2a22"], glasses: ["round", "#c9a05a"], outfit: ["apron", "#3a3640", "#c9a06a"], prop: ["pin", "#d9a868"] },
  basil: { skin: "#ecbf9c", face: "square", hair: ["none", "#5a3a28"], brows: "#5a3a28", beard: ["full", "#6a4430"], outfit: ["hoodie", "#4a6a8a", "#ffc857"], prop: ["notebook", "#2a2a34", "#ffc857"] },
  joselito: { skin: "#e6b087", face: "round", hair: ["side", "#8a8078"], beard: ["full", "#a59c92"], outfit: ["leather", "#8a7650", "#f4efe4"], prop: ["ladle", "#e8703a"] },
  banchan: { skin: "#f0c8a0", hair: ["afro", "#2a1a1e"], lashes: true, lips: "#e0405a", earrings: "#6cc7c3", hat: ["flower", "#ff7f9a", "#ffd97a"], outfit: ["dress", "#e85a8a", "#ffd97a"], prop: ["jar", "#e8503a", "#ffd0b0"] },
  sanjit: { skin: "#b87a4c", face: "round", hair: ["side", "#2a2026"], beard: ["moustache", "#2a2026"], hat: ["toque", "#fbf7ee", "#f0c890"], outfit: ["chef", "#fbf7ee", "#e8943a"], prop: ["jar", "#e8a03a", "#b8402c"] },
  merlin: { skin: "#eabf94", face: "round", hair: ["crop", "#2a2428"], glasses: ["square", "#2a2430"], outfit: ["chef", "#d2443f", "#ffd97a"], prop: ["spatula", "#c8cedb"] },
  juno: { skin: "#c98a5c", face: "square", hair: ["slick", "#1a1518"], beard: ["goatee", "#1a1518"], heavyBrows: true, outfit: ["chef", "#35303c", "#c43f4a"], prop: ["flame", "#f0762c", "#ffe07a"] },
  renjana: { skin: "#e0ac80", hair: ["long", "#2a1a1c"], lashes: true, lips: "#c84a5c", earrings: "#ffd97a", outfit: ["chef", "#f7f2ea", "#e08a9c"], prop: ["whisk", "#e08a9c"] },
  sasti: { skin: "#c68a5a", face: "round", hair: ["bun", "#4a3a3c"], lashes: true, lines: true, lips: "#b83a48", glasses: ["round", "#c9a05a"], earrings: "#ffd97a", hat: ["flower", "#fff3f0", "#ffc857"], outfit: ["batik", "#7a4a2c", "#e8b85a"], prop: ["ladle", "#e8703a"] },
  // Stage and screen
  elvin: { skin: "#e8b690", face: "square", eyes: "#3f6fa0", hair: ["pompadour", "#1c1620"], outfit: ["sequin", "#f4f1ea", "#ffc857"], prop: ["mic", "#c8cedb"] },
  tayla: { skin: "#f4d2b8", eyes: "#4a8ac0", hair: ["bangs", "#ecd08a"], lashes: true, lips: "#d23a48", outfit: ["sequin", "#7fb8e0", "#ffe0f0"], prop: ["mic", "#ffb3cf"] },
  kiano: { skin: "#e6b890", face: "long", hair: ["long", "#2a2022"], beard: ["goatee", "#2a2022"], outfit: ["suit", "#2c2932", "#4a4452"], prop: ["cup", "#e8e2d4", "#8aa85a"] },
  gouda: { skin: "#f4d6c0", hair: ["bob", "#f4ecc4"], brows: "#8a6a4a", lashes: true, lips: "#d2334a", hat: ["ribbon", "#f2b53a", "#fff0b0"], outfit: ["dress", "#f2c14e", "#e4574f"], prop: ["cheese", "#f6cf5a"] },
  wok: { skin: "#b5794c", face: "square", hair: ["none", "#2a1f1a"], brows: "#2a1f1a", heavyBrows: true, beard: ["stubble", "#4a3020"], outfit: ["tee", "#2f6a78", "#f2c14e"], prop: ["wok", "#f0dfa0", "#c9503a"] },
};

// ---------------------------------------------------------------------------
// Small characters
// ---------------------------------------------------------------------------

// Letters of the small palette: a and d color the hat, g the detail of the clothes, k the glasses.
const SMALL_HAIR: Record<HairStyle, Layer | null> = {
  none: null, crop: "crop", side: "side", spikes: "spiky", quiff: "quiff", pompadour: "quiff", slick: "slick", bowl: "side",
  sides: "tufts", curls: "curls", afro: "volume", bun: "bun", ponytail: "ponytail", bob: "bob", long: "long", waves: "long", bangs: "bob",
};
const SMALL_BEARD: Record<BeardStyle, Layer> = {
  full: "beard", grand: "beard", goatee: "goatee", moustache: "moustache", handlebar: "moustache", stubble: ["stubble", "S", "S"],
};
const SMALL_HAT: Record<HatStyle, Layer> = {
  toque: ["toque", "d"], bandana: ["bandana", "a", "d"], beret: ["beret", "a", "a"], cap: ["peaked", "a", "a"], headband: ["headband", "a"],
  cowboy: ["fedora", "a", "d"], sunhat: ["strawhat", "a", "d"], flower: ["flowers", "a", "d"], headphones: ["headphones", "d", "a"], ribbon: ["bow", "a", "d"],
};
const SMALL_OUTFIT: Record<OutfitStyle, Layer[]> = {
  chef: [["buttons", "g", "g"]],
  polo: [["collar", "C"]],
  suit: [["suit", "g", "C"]],
  tee: [["necklace", "g"]],
  hoodie: [["hoodie", "C", "C"]],
  dress: ["neckline", ["necklace", "g"]],
  apron: [["apron", "g", "C"]],
  sequin: [["collar", "C"], ["stars", "g"]],
  flannel: [["stripes", "C"], ["collar", "C"]],
  leather: [["jacket", "C", "C"]],
  wrap: [["robe", "g", "g"]],
  batik: [["spots", "g"], ["collar", "C"]],
  sweater: [["stripes", "g"], ["scarf", "C", "C"]],
};

function smallCharacter(look: Look): PixelSpriteData {
  const beard = look.beard?.[1] ?? look.hair[1];
  const colors: Colors = {
    s: look.skin,
    S: darker(look.skin),
    h: look.hair[1],
    H: darker(look.hair[1], 0.4),
    c: look.outfit[1],
    C: darker(look.outfit[1], 0.32),
    g: look.outfit[2] ?? "#fff7e0",
    a: look.hat?.[1] ?? beard,
    d: look.hat?.[2] ?? look.hat?.[1] ?? "#3a2b32",
    ...(look.lips ? { m: look.lips } : {}),
  };
  const layers: Array<Layer | null | undefined | false> = [
    SMALL_HAIR[look.hair[0]],
    look.beard && SMALL_BEARD[look.beard[0]],
    look.lips !== undefined && "lips",
    ...SMALL_OUTFIT[look.outfit[0]],
    look.earrings !== undefined && ["earrings", "g"],
    look.glasses && [look.glasses[0] === "shades" ? "shades" : "glasses", "k"],
    look.hat && SMALL_HAT[look.hat[0]],
  ];
  return person(colors, layers.filter((layer): layer is Layer => Boolean(layer)));
}

export const STAR_SPRITES = Object.fromEntries(
  Object.entries(STAR_LOOKS).map(([key, look]) => [key, smallCharacter(look)]),
) as Record<StarKey, PixelSpriteData>;
