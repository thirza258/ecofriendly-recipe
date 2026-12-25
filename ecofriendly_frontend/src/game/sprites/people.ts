/**
 * Small characters of 16×20 pixels, put together from parts.
 *
 * A part is drawn with the placeholders 1 and 2. The character says which of its
 * palette letters they stand for, so one hat can be red on one head and blue on
 * the next. Characters only use the letters that own drawings of people may use
 * (see SPRITE_FORMATS), which lets the drawing editor start from any of them.
 */
import type { PixelSpriteData } from "../domain/types";

const WIDTH = 16;
const HEIGHT = 20;

const BODY = [
  "",
  "",
  ".....oooooo",
  "....osssssso",
  "....osssssso",
  "....osssssso",
  "....osksskso",
  "....osssssso",
  "....ossmmsso",
  ".....osssso",
  "......oSSo",
  "....occcccco",
  "...occcccccco",
  "..occcccccccco",
  "..occcccccccco",
  "..osscccccssso",
  "...occcccccco",
  "....occcccco",
  "....oooooooo",
];

const PARTS = {
  // Hair
  crop: ["", ".....111111", "....11111111", "....11111111", "....12....21", "....1......1"],
  side: ["", ".....1111111", "....111111111", "....111111111", "....111112.11", "....11......1"],
  long: ["", ".....111111", "....11111111", "...1111111111", "...112....211", "...11......11", "...11......11", "...11......11", "...11......11", "...112....211", "...112....211", "...11......11", "...11......11"],
  bob: ["", ".....111111", "....11111111", "...1111111111", "...111....111", "..111......111", "..11........11", "..11........11", "..111......111", "...11......11"],
  curls: ["....11.11.11", "...1111111111", "..112111121111", "..111111111211", "..1121....1111", "..111......121", "..121......111", "..11........11", "...1........1"],
  bun: ["......1111", ".....112211", "....11111111", "....11111111", "....12....21", "....1......1"],
  ponytail: ["", ".....111111", "....111111111", "....1111111111", "....12....1111", "....1......111", "...........121", "...........111", "............11", "............1"],
  pigtails: ["", ".....111111", "....11111111", ".11.11111111.11", "111.12....21.111", "12111......11121", "111..........111", ".11..........11", ".1............1"],
  spiky: ["....1..1..1", "...1111111111", "....11111111", "...1111111111", "....112.1211", "....1......1"],
  slick: ["", ".....111111", "....11211211", "....11111111", "....1......1", "....1......1"],
  tufts: ["", "", "", "...11......11", "..112......211", "..11........11", "..11........11", "...1........1"],
  volume: ["....11111111", "...1111111111", "..112111111211", "..111111111111", "..11112..21111", "..112......211", "..111......111", "..111......111", "..1121....1211", "..1111....1111", "...111....111", "...11......11"],
  quiff: [".....1111111", "....111111111", "....112111211", "....11111111", "....12....21", "....1......1", "....1......1"],

  // Beards and faces
  beard: ["", "", "", "", "", "", "", "....1......1", "....111mm111", ".....111111", "......1111"],
  goatee: ["", "", "", "", "", "", "", "......1..1", ".......mm", "......1111", ".......11"],
  moustache: ["", "", "", "", "", "", "", ".....111111", "......1mm1"],
  stubble: ["", "", "", "", "", "", "", ".....2....2", ".....22mm22", "......2222"],
  glasses: ["", "", "", "", "", ".....11..11", "....1wk11kw1", ".....11..11"],
  shades: ["", "", "", "", "", "....11111111", "....111..111"],
  monocle: ["", "", "", "", "", "........111", "........1k1", "........111", "..........1", "..........1", "..........1"],
  lips: ["", "", "", "", "", "", "", "", "......1111"],
  blush: ["", "", "", "", "", "", "", ".....1....1"],
  earrings: ["", "", "", "", "", "", "", "", "...1........1", "...1........1"],

  // Hats
  knitcap: ["......1111", ".....111111", "....11111111", "....22222222"],
  peaked: [".....111111", "....11111111", "....111w1111", "....222222222", "..........222"],
  strawhat: [".....111111", ".....111111", ".....222222", "..111111111111", ".11111111111111"],
  nursecap: ["", ".....wwwwww", ".....ww11ww", "....wwwwwwww"],
  helmet: [".....111111", "....11211211", "...1112112111", "...1111111111", "...2222222222", "....2......2", "", "", "", ".....2....2"],
  headscarf: ["", ".....111111", "....11111111", "...1111111111", "...112....211", "...11......11", "...11......11", "...11......11", "...11......11", "...112....211", "...1111111111", "...1121111211", "....11222211", ".....111111"],
  beret: ["......11111", "....111111111", "...11111111111", "....22222222"],
  headband: ["", "", "", "", "....11111111", "...11"],
  headphones: [".....222222", "....2......2", "...2........2", "...2........2", "..11........11", "..11........11", "..11........11", "..11........11"],
  fedora: [".....111111", ".....111111", ".....222222", "..111111111111"],
  aviator: ["", ".....111111", "....11111111", "...12ww22ww21", "...1122112211", "...11......11", "...11......11", "...11......11", "....1......1"],
  tophat: [".....111111", ".....111111", ".....222222", "...1111111111"],
  witchhat: [".......111", "......1111", ".....111111", "....22222222", "..111111111111"],
  crown: ["....1..11..1", "....11111111", "....12111121"],
  tiara: ["", ".......11", ".....112211"],
  toque: [".....wwwwww", "....wwwwwwww", "....wwwwwwww", ".....wwwwww", "....11111111"],
  bandana: ["", ".....111111", "....11w11111", "....11111w11", "....22222222.1", "............11"],
  flowers: ["", "....1.12.1", "....12111211", ".....1...1"],
  bow: ["", "..........11.1", "..........1211", "..........11.1"],
  hood: ["", ".....111111", "....11111111", "...1111111111", "...112....211", "..111......111", "..11........11", "..11........11", "..111......111", "...112....211", "....11111111"],

  // Clothes
  suit: ["", "", "", "", "", "", "", "", "", "", "", ".....2wwww2", "....2.w11w.2", ".....2.11.2", "......211.2", ".......11"],
  bowtie: ["", "", "", "", "", "", "", "", "", "", "", ".....w1221w", "......1ww1", ".......ww", ".......ww", ".......ww"],
  apron: ["", "", "", "", "", "", "", "", "", "", "", ".....1....1", ".....1....1", ".....111111", ".....111111", ".....112211", "....11111111", ".....111111"],
  jacket: ["", "", "", "", "", "", "", "", "", "", "", "......2ww2", "......2ww2", "......2ww2", "......2ww2", "......2ww2", "......2ww2", "......2ww2"],
  buttons: ["", "", "", "", "", "", "", "", "", "", "", "......1111", "", "......2..2", "", "......2..2", "", ""],
  stripes: ["", "", "", "", "", "", "", "", "", "", "", "", "....11111111", "", "...1111111111", "", "....11111111"],
  hoodie: ["", "", "", "", "", "", "", "", "", "", "....2222222", "....22.ww.22", "......w..w", "", "", ".....222222", "....22222222"],
  scarf: ["", "", "", "", "", "", "", "", "", "", ".....111111", "....11111111", ".........12", ".........11", ".........12"],
  collar: ["", "", "", "", "", "", "", "", "", "", "", ".....11..11", "......1111"],
  neckline: ["", "", "", "", "", "", "", "", "", "", "", "......ssss", ".......ss"],
  necklace: ["", "", "", "", "", "", "", "", "", "", "", "......1..1", ".......11", ".......11"],
  uniform: ["", "", "", "", "", "", "", "", "", "", "", ".....1....1", ".......1", ".......1", ".......1", ".......1", ".......1"],
  robe: ["", "", "", "", "", "", "", "", "", "", "", "......2ss2", ".......22", "........22", ".........2", "....11111111", "....1"],
  cape: ["", "", "", "", "", "", "", "", "", "", "...111..111", "..11......11", ".11........11", ".1..........1", ".1..........1", ".1..........1", ".11........11", "..11......11"],
  stars: ["", "", "", "", "", "", "", "", "", "", "", "", "....1....1", "", ".......1", "...1......1", "", "......1"],
  spots: ["", "", "", "", "", "", "", "", "", "", "", "", ".....1...1", "...1...1", "......1...1", "....1...1", ".......1"],
  cross: ["", "", "", "", "", "", "", "", "", "", "", "", "", "........1", ".......111", "........1"],
} as const satisfies Record<string, readonly string[]>;

type PartName = keyof typeof PARTS;
export type Layer = PartName | [part: PartName, one: string, two?: string];

/** Palette letters: skin, hair, clothes, two accents, mouth, eyes, white, dark detail, outline. */
export type Colors = Partial<Record<"s" | "S" | "h" | "H" | "c" | "C" | "a" | "g" | "m" | "k" | "w" | "d" | "o", string>>;

const SHARED: Colors = { m: "#b8544b", k: "#1b1119", w: "#fff7e0", d: "#3a2b32", o: "#181018" };

const HAIR_AND_BEARDS = new Set<PartName>([
  "crop", "side", "long", "bob", "curls", "bun", "ponytail", "pigtails", "spiky", "slick", "tufts", "volume", "quiff",
  "beard", "goatee", "moustache",
]);

/** Layers go from back to front. Hair and beards use the hair colors unless told otherwise. */
export function person(colors: Colors, layers: readonly Layer[], body: readonly string[] = BODY): PixelSpriteData {
  const grid = Array.from({ length: HEIGHT }, (_, y) => (body[y] ?? "").padEnd(WIDTH, ".").split(""));
  for (const layer of layers) {
    const [part, one, two] = typeof layer === "string" ? [layer] : layer;
    const letters: Record<string, string> = HAIR_AND_BEARDS.has(part)
      ? { "1": one ?? "h", "2": two ?? "H" }
      : { "1": one ?? "a", "2": two ?? "d" };
    PARTS[part].forEach((row, y) => {
      [...row].forEach((mark, x) => {
        if (mark !== "." && mark !== " ") grid[y][x] = letters[mark] ?? mark;
      });
    });
  }
  return { rows: grid.map((row) => row.join("")), palette: { ...SHARED, ...colors } as Record<string, string> };
}

const ROBOT = [
  ".......aa",
  ".......dd",
  "....oooooooo",
  "...occcccccco",
  "...ocCCCCCCco",
  "...ocCgCCgCco",
  "...ocCgCCgCco",
  "...ocCCCCCCco",
  "...ocCwwwwCco",
  "...occcccccco",
  "....oooddooo",
  "...occcccccco",
  "..occcddddccco",
  ".oco.cdagdc.oco",
  ".oco.cdgadc.oco",
  ".ooo.cddddc.ooo",
  "....occcccco",
  "....odd..ddo",
  "....ooo..ooo",
];

const SKIN = {
  fair: { s: "#f1cdb2", S: "#d3a084" },
  peach: { s: "#e8b995", S: "#c68f69" },
  tan: { s: "#d9a273", S: "#b47b4f" },
  olive: { s: "#cf9a68", S: "#a87345" },
  brown: { s: "#a86b43", S: "#824c2a" },
  dark: { s: "#7c4a30", S: "#5b321e" },
} as const;

/** Characters that joined the original ten. */
export const PEOPLE = {
  fisher: person({ ...SKIN.tan, h: "#e8e2d6", H: "#bdb5a6", c: "#e8b84a", C: "#b5862a", a: "#3f6f96", d: "#28506f" }, ["beard", ["jacket", "C", "C"], "knitcap"]),
  nurse: person({ ...SKIN.brown, h: "#2a1c1a", H: "#150d0c", c: "#8fd0d8", C: "#5b9aa6", a: "#d2443f" }, ["bun", "neckline", ["cross", "a"], "nursecap"]),
  postal: person({ ...SKIN.fair, h: "#c9793a", H: "#8f4f1e", c: "#5f8fc4", C: "#3d638f", a: "#3f6fa8", d: "#24466f", g: "#f0c857" }, ["crop", "moustache", ["uniform", "g"], "peaked"]),
  kid: person({ ...SKIN.peach, h: "#5a3220", H: "#3a1e12", c: "#f2c14e", C: "#bd8a22", a: "#e4574f", g: "#ff9fb8" }, ["pigtails", ["blush", "g"], ["stripes", "a"]]),
  farmer: person({ ...SKIN.tan, h: "#a8683a", H: "#744220", c: "#c4524a", C: "#8c302b", a: "#e6c66e", d: "#a8553a", g: "#4a6f9c" }, ["beard", ["apron", "g", "w"], ["strawhat", "a", "d"]]),
  dancer: person({ ...SKIN.olive, h: "#241619", H: "#120a0c", c: "#d2333a", C: "#8f1d28", a: "#ff6f7a", g: "#ffd34d", m: "#c22f3a" }, ["bun", "lips", "neckline", ["earrings", "g"], ["bow", "a", "g"], ["spots", "w"]]),
  professor: person({ ...SKIN.fair, h: "#efece4", H: "#c4beb0", c: "#8a6a48", C: "#5f4630", a: "#7a3b3b", g: "#4b3b2b" }, ["tufts", "moustache", ["glasses", "g"], ["bowtie", "a", "a"]]),
  surfer: person({ ...SKIN.tan, h: "#f0d070", H: "#c49a35", c: "#33a3a0", C: "#1f7472", a: "#ffd98a", g: "#f4efe2" }, ["long", ["spots", "a"], ["necklace", "g"]]),
  librarian: person({ ...SKIN.brown, h: "#3a2420", H: "#1f1210", c: "#a78bc7", C: "#74589a", a: "#f0dfc0", g: "#d9b45a" }, ["bun", ["glasses", "g"], ["collar", "a"], ["jacket", "C"]]),
  courier: person({ ...SKIN.peach, h: "#2f2622", H: "#181210", c: "#3b3f4c", C: "#23262f", a: "#8fc45a", d: "#4f7a2a", g: "#f2c14e" }, ["crop", ["stripes", "g"], ["helmet", "a", "d"]]),
  auntie: person({ ...SKIN.olive, c: "#b8475a", C: "#7f2a3a", a: "#e88f4a", d: "#b8602a", g: "#ffd97a" }, [["spots", "g"], ["headscarf", "a", "d"]]),
  painter: person({ ...SKIN.fair, h: "#c9584a", H: "#8f342a", c: "#e9e2d4", C: "#b8ad98", a: "#4a7fb8", d: "#2f5580", g: "#6fa8d8" }, ["bob", ["spots", "g"], ["blush", "g"], ["beret", "a", "d"]]),
  coach: person({ ...SKIN.dark, h: "#1b1210", H: "#0f0907", c: "#5a6270", C: "#3b414c", a: "#f28b50" }, ["beard", ["headband", "a"], ["necklace", "a"]]),
  gamer: person({ ...SKIN.fair, h: "#e77fc0", H: "#a8508a", c: "#4a3f6b", C: "#2f2748", a: "#6cf0d0", d: "#2b2438" }, ["bob", ["hoodie", "C", "C"], ["headphones", "a", "d"]]),
  monk: person({ ...SKIN.peach, c: "#a8683a", C: "#744220", a: "#d9b878", d: "#6b3f20" }, [["robe", "a", "C"]]),
  astronomer: person({ ...SKIN.brown, h: "#d9dcea", H: "#9a9fb8", c: "#2f3a70", C: "#1c2448", a: "#ffd97a", g: "#4a5a9c" }, ["long", ["cape", "g"], ["stars", "a"]]),
  rocker: person({ ...SKIN.fair, h: "#1f181c", H: "#0f0b0d", c: "#2a2730", C: "#16141a", a: "#e05a7a", d: "#17131a", g: "#c9ccd6" }, ["long", ["shades", "d"], ["jacket", "g"], ["necklace", "g"]]),
  florist: person({ ...SKIN.fair, h: "#2b2024", H: "#150f12", c: "#f6e6ea", C: "#cdb0ba", a: "#6fa864", d: "#4a7a42", g: "#ff9fc0" }, ["bob", ["apron", "a", "d"], ["flowers", "g", "w"]]),
  detective: person({ ...SKIN.peach, h: "#8a8378", H: "#5f594f", c: "#b39a6e", C: "#7f6a45", a: "#8a7550", d: "#4a3b26", g: "#5b3a3a" }, ["moustache", ["suit", "g", "C"], ["fedora", "a", "d"]]),
  pilot: person({ ...SKIN.tan, h: "#b8602f", H: "#7f3c18", c: "#7a5336", C: "#503420", a: "#6b4428", d: "#c9a05a", g: "#f4efe2" }, ["bob", ["scarf", "g", "w"], ["aviator", "a", "d"]]),
  banker: person({ ...SKIN.fair, h: "#9aa3ad", H: "#6b737d", c: "#3a4252", C: "#232935", a: "#262b36", d: "#8fa3b8", g: "#e0b84a" }, ["moustache", ["suit", "d", "C"], ["monocle", "g"], ["tophat", "a", "d"]]),
  diva: person({ ...SKIN.olive, h: "#5a2a3a", H: "#3a1824", c: "#8a4fa8", C: "#5c2f75", a: "#ffd34d", g: "#f4a7c3", m: "#c22f4a" }, ["volume", "lips", "neckline", ["necklace", "a"], ["earrings", "a"], ["tiara", "a", "g"]]),
  witch: person({ ...SKIN.fair, h: "#d9803a", H: "#9a4f1c", c: "#4f6b3a", C: "#334823", a: "#3b3350", d: "#8fbf4a", g: "#7fae5a" }, ["long", ["necklace", "d"], ["witchhat", "a", "d"]]),
  sommelier: person({ ...SKIN.peach, h: "#2b2120", H: "#4d3c38", c: "#2f2a33", C: "#1b181f", a: "#b8475a", g: "#d9b45a" }, ["slick", "moustache", ["bowtie", "a", "a"]]),
  robot: person({ c: "#a9bcc6", C: "#4d6470", a: "#ff7a5e", g: "#8ff0e4", d: "#5f737d" }, [], ROBOT),
  royal: person({ ...SKIN.fair, h: "#c98f45", H: "#8f5f22", c: "#4a5fae", C: "#2f3f7c", a: "#ffd34d", d: "#c98a1f", g: "#c43f4a" }, ["bob", ["cape", "g"], ["collar", "w"], ["uniform", "a"], ["crown", "a", "g"]]),
} as const satisfies Record<string, PixelSpriteData>;

export type PersonKey = keyof typeof PEOPLE;
