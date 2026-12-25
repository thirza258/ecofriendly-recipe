/**
 * Large portraits for the story scenes, 64×76 pixels each.
 *
 * Every portrait is drawn from a short description: face, hair, hat, clothes, and
 * something to hold. Moods move the brows, the eyes, and the mouth, so one
 * description gives a whole set of expressions.
 */
import type { StoryMood } from "../domain/types";
import { darker, lighter, mix } from "./shades";
import type { BeardStyle, HairStyle, Look } from "./stars";

export const PORTRAIT_WIDTH = 64;
export const PORTRAIT_HEIGHT = 76;

type Region = (x: number, y: number) => boolean;
type Point = [x: number, y: number];

const OUTLINE = "#1a1018";
const MIDDLE = 31.5;

const ellipse = (cx: number, cy: number, rx: number, ry: number, power = 2): Region => (x, y) =>
  Math.pow(Math.abs((x - cx) / rx), power) + Math.pow(Math.abs((y - cy) / ry), power) <= 1;
const box = (x0: number, y0: number, x1: number, y1: number): Region => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const any = (...regions: Region[]): Region => (x, y) => regions.some((region) => region(x, y));
const both = (...regions: Region[]): Region => (x, y) => regions.every((region) => region(x, y));
const not = (region: Region): Region => (x, y) => !region(x, y);
const mirror = (region: Region): Region => (x, y) => region(PORTRAIT_WIDTH - 1 - x, y);
const pair = (region: Region): Region => any(region, mirror(region));
const poly = (...points: Point[]): Region => (x, y) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** A stroke between two points. */
const line = ([x0, y0]: Point, [x1, y1]: Point, width = 1): Region => {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  return (x, y) => {
    const along = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (length * length)));
    return Math.hypot(x - (x0 + along * (x1 - x0)), y - (y0 + along * (y1 - y0))) <= width / 2 + 0.05;
  };
};

/** Pixels around the canvas that shapes look at for their shading. */
const MARGIN = 4;

/** Work out a region once. Shading asks for every pixel several times. */
function traced(region: Region): Region {
  const width = PORTRAIT_WIDTH + 2 * MARGIN;
  const pixels = new Uint8Array(width * (PORTRAIT_HEIGHT + 2 * MARGIN));
  for (let y = -MARGIN; y < PORTRAIT_HEIGHT + MARGIN; y++) {
    for (let x = -MARGIN; x < PORTRAIT_WIDTH + MARGIN; x++) {
      if (region(x, y)) pixels[(y + MARGIN) * width + x + MARGIN] = 1;
    }
  }
  return (x, y) => pixels[(y + MARGIN) * width + x + MARGIN] === 1;
}

class Canvas {
  readonly pixels: Array<string | null> = new Array(PORTRAIT_WIDTH * PORTRAIT_HEIGHT).fill(null);

  /** Color a region. With `on`, only pixels that already have one of these colors. */
  paint(region: Region, color: string, on?: readonly string[]): void {
    for (let y = 0; y < PORTRAIT_HEIGHT; y++) {
      for (let x = 0; x < PORTRAIT_WIDTH; x++) {
        const index = y * PORTRAIT_WIDTH + x;
        if (on && !on.includes(this.pixels[index] ?? "")) continue;
        if (region(x, y)) this.pixels[index] = color;
      }
    }
  }

  /** A filled shape with a shaded right side, a light left side, and a dark rim. */
  shape(outline: Region, color: string, { rim = 0.62, shift = 3 }: { rim?: number; shift?: number } = {}): void {
    const region = traced(outline);
    this.paint(region, color);
    this.paint(both(region, (x, y) => !region(x + shift, y + 1)), darker(color));
    this.paint(both(region, (x, y) => !region(x - 2, y - 2)), lighter(color, 0.2));
    if (rim > 0) this.paint(both(region, (x, y) => !region(x + 1, y) || !region(x - 1, y) || !region(x, y + 1) || !region(x, y - 1)), darker(color, rim));
  }

  outline(): void {
    const before = [...this.pixels];
    const filled = (x: number, y: number) =>
      x >= 0 && x < PORTRAIT_WIDTH && y >= 0 && y < PORTRAIT_HEIGHT && before[y * PORTRAIT_WIDTH + x] !== null;
    this.paint((x, y) => !filled(x, y) && (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1)), OUTLINE);
  }
}

// ---------------------------------------------------------------------------
// Hair
// ---------------------------------------------------------------------------

const SKULL = ellipse(MIDDLE, 28, 16, 17);
/** Where a face shows between two curtains of hair. */
const OPENING = ellipse(MIDDLE, 37, 12.6, 17.5);
const ring = (count: number, cx: number, cy: number, rx: number, ry: number, size: number, from = 0, to = 1): Region =>
  any(
    ...Array.from({ length: count }, (_, index) => {
      const angle = Math.PI * (1 + from + ((to - from) * index) / (count - 1));
      return ellipse(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry, size, size);
    }),
  );

/** Hair behind the shoulders. */
const HAIR_BACK: Partial<Record<HairStyle, Region>> = {
  long: any(ellipse(MIDDLE, 30, 19.5, 22), box(12.5, 30, 50.5, 66)),
  waves: (x, y) => ellipse(MIDDLE, 30, 21, 23)(x, y) || (y >= 28 && y <= 68 && Math.abs(x - MIDDLE) <= 20 + Math.sin(y / 2.6) * 2.2),
  bangs: any(ellipse(MIDDLE, 30, 19, 22), box(13, 30, 50, 60)),
  bob: any(ellipse(MIDDLE, 30, 19.5, 21), pair(ellipse(17, 40, 7.4, 11))),
  afro: any(ellipse(MIDDLE, 23, 24, 22), ring(13, MIDDLE, 24, 22, 20, 4.5, -0.15, 1.15)),
  bun: any(ellipse(MIDDLE, 7.5, 7.5, 6.5), SKULL),
  ponytail: any(SKULL, ellipse(51, 34, 5.5, 14), ellipse(48, 21, 5, 5)),
};

const HAIR_FRONT: Record<HairStyle, Region | null> = {
  none: null,
  crop: any(both(SKULL, (x, y) => y < 19 + Math.abs(x - MIDDLE) * 0.12), both(pair(box(15, 18, 18, 31)), SKULL)),
  slick: any(both(ellipse(MIDDLE, 26, 16, 16.5), (x, y) => y < 17 + Math.abs(x - MIDDLE) * 0.25), both(pair(box(15, 18, 18, 30)), SKULL)),
  side: any(
    both(ellipse(MIDDLE, 25, 17, 18), (x, y) => y < 25 - (x - 16) * 0.32 || (x > 44 && y < 29)),
    both(pair(box(15, 18, 18, 30)), SKULL),
  ),
  spikes: any(
    both(SKULL, (x, y) => y < 17.4 + Math.abs(((x + 2) % 9) - 4) * 1.3),
    // Tufts of different sizes that all lean the same way
    ...([[15, 16, 7, 13], [19, 12, 8, 14], [25, 9, 9, 15], [31, 7, 9, 15], [38, 8, 8, 14], [44, 13, 6, 12]] as const).map(
      ([x, y, wide, tall]) => poly([x - wide / 2, y + tall], [x - 1, y], [x + wide * 0.62, y - 4.5], [x + wide * 0.8, y + tall]),
    ),
    ellipse(MIDDLE, 17, 15, 8),
    both(pair(box(15, 18, 17.5, 29)), SKULL),
  ),
  quiff: any(
    both(SKULL, (x, y) => y < 17 + Math.abs(x - MIDDLE) * 0.12),
    ellipse(33, 11, 13.5, 7.5),
    ellipse(24, 14, 8, 6),
    both(pair(box(15, 18, 17.5, 29)), SKULL),
  ),
  pompadour: any(
    both(SKULL, (_x, y) => y < 19),
    ellipse(32, 11, 16, 8.5),
    ellipse(39, 13, 10, 7),
    both(pair(box(15.5, 18, 20, 41)), any(SKULL, box(17, 30, 20, 41))),
  ),
  bowl: both(ellipse(MIDDLE, 26, 17.5, 17.5), (x, y) => y < 25.5 || (Math.abs(x - MIDDLE) > 13.5 && y < 32)),
  sides: both(pair(any(ellipse(16.5, 27, 3.6, 6), ellipse(17.5, 21, 3, 4))), (_x, y) => y < 34),
  curls: any(ring(9, MIDDLE, 24, 15, 14, 5.2, -0.06, 1.06), ring(6, MIDDLE, 20, 9, 7, 5)),
  afro: ring(11, MIDDLE, 26, 14.5, 12, 4.6, -0.08, 1.08),
  bun: both(ellipse(MIDDLE, 26, 16.5, 16.5), (x, y) => y < 18 + Math.pow(Math.abs(x - MIDDLE) / 6, 2)),
  ponytail: both(ellipse(MIDDLE, 26, 16.5, 16.5), (x, y) => y < 22 - (x - 20) * 0.2 || (Math.abs(x - MIDDLE) > 14 && y < 31)),
  bob: both(ellipse(MIDDLE, 29, 19, 20), not(ellipse(33.5, 38, 13.5, 18)), (_x, y) => y < 48),
  long: both(ellipse(MIDDLE, 29, 18.5, 20), not(OPENING), (_x, y) => y < 52),
  waves: both(ellipse(MIDDLE, 29, 20, 21), not(ellipse(34, 38, 13.4, 18.5)), (_x, y) => y < 54),
  bangs: both(ellipse(MIDDLE, 28, 18, 19), (x, y) => y < 25.5 + (Math.floor(x / 4) % 2) || (Math.abs(x - MIDDLE) > 13 && y < 52)),
};

function strands(canvas: Canvas, region: Region, color: string, style: HairStyle): void {
  canvas.shape(region, color);
  const on = [color, darker(color), lighter(color, 0.2)];
  const curly = style === "curls" || style === "afro";
  canvas.paint(
    both(region, curly ? (x, y) => (x * 3 + y * 5) % 11 === 0 || (x * 5 - y * 2) % 13 === 0 : (x, y) => (x + Math.floor(y / 5)) % 7 === 0 && y % 11 !== 0),
    darker(color, 0.34),
    on,
  );
  if (!curly) canvas.paint(both(region, ellipse(24, 14, 7, 2.2)), lighter(color, 0.42), on);
}

// ---------------------------------------------------------------------------
// Faces
// ---------------------------------------------------------------------------

const JAWS: Record<NonNullable<Look["face"]>, Region> = {
  oval: ellipse(MIDDLE, 35, 12.9, 16),
  round: ellipse(MIDDLE, 35, 14.8, 14.8),
  long: ellipse(MIDDLE, 36.5, 12.4, 17.6),
  square: ellipse(MIDDLE, 34.5, 13.8, 16.2, 3.1),
};

function drawEyes(canvas: Canvas, look: Look, mood: StoryMood, blink: boolean): void {
  const lid = darker(look.skin, 0.74);
  const iris = look.eyes ?? "#5a3a28";
  if (blink || mood === "happy") {
    const arch = mood === "happy" ? 2.4 : -0.6;
    canvas.paint(pair((x, y) => x >= 20.5 && x <= 28.5 && Math.abs(y - (33 - arch * (1 - Math.pow((x - 24.5) / 4, 2)))) <= 0.6), lid);
    return;
  }
  const wide = mood === "shock" || mood === "awe";
  const slant = mood === "angry" ? 0.42 : mood === "sad" ? -0.32 : 0;
  // The lid is higher on the outer side when angry and lower when sad.
  const lidAt = (x: number) => (wide ? 28.2 : mood === "smug" ? 31.4 : 29.6) + (Math.min(x, PORTRAIT_WIDTH - 1 - x) - 24.5) * slant;
  const eye = pair(ellipse(24.5, 32.2, wide ? 4.4 : 4, wide ? 4 : 3.1));
  const open: Region = (x, y) => eye(x, y) && y > lidAt(x);
  canvas.paint(open, "#fffaf0");
  canvas.paint(both(open, (_x, y) => y <= (wide ? 29.4 : 30.4)), "#d9cfd6");
  const size = mood === "shock" ? 1.5 : mood === "awe" ? 3 : 2.3;
  canvas.paint(both(open, pair(ellipse(24.9, 32.4, size, size + 0.4))), iris);
  canvas.paint(both(open, pair(ellipse(24.9, 32.4, size * 0.52, size * 0.6))), "#140c12");
  // Both highlights sit on the same side, because the light comes from one lamp.
  canvas.paint(both(open, any(box(23.5, 30.5, 24.5, 31.5), box(37.5, 30.5, 38.5, 31.5))), "#ffffff");
  if (mood === "awe") canvas.paint(both(open, any(box(25.6, 33.6, 26.4, 34.4), box(39.6, 33.6, 40.4, 34.4))), "#ffffff");
  canvas.paint(both(pair(ellipse(24.5, 32, 5, 5)), (x, y) => Math.abs(y - lidAt(x)) <= 0.7), lid);
  if (look.lashes) canvas.paint(pair(any(line([19.4, 29], [20.6, 30.4], 1), line([20.2, 27.8], [21.6, 29.2], 1))), lid);
  canvas.paint(both(pair(ellipse(24.5, 32.6, 4.6, 4)), (_x, y) => Math.abs(y - (wide ? 36.4 : 35.6)) <= 0.5), darker(look.skin, 0.3), [look.skin, darker(look.skin)]);
}

function drawBrows(canvas: Canvas, look: Look, mood: StoryMood): void {
  const color = darker(look.brows ?? (look.hair[0] === "none" ? "#4a3428" : look.hair[1]), 0.3);
  const width = look.heavyBrows ? 2.8 : look.lashes ? 1.4 : 2;
  const [outer, inner] = {
    calm: [26, 25.6], smile: [25.2, 24.8], happy: [24.2, 23.6], angry: [23.6, 28], sad: [27, 23.8], shock: [22.4, 22], smug: [26.4, 26.8], awe: [23.4, 22.6],
  }[mood];
  const stroke = (up: number) => line([20, outer - up], [28, inner - up], width);
  canvas.paint(stroke(0), color);
  // A smug face lifts one brow.
  canvas.paint(mirror(stroke(mood === "smug" ? 3.2 : 0)), color);
}

function drawMouth(canvas: Canvas, look: Look, mood: StoryMood, talking: boolean): void {
  const lip = look.lips ?? darker(look.skin, 0.5);
  const inside = "#5a1a22";
  const curve = (depth: number, width: number, thick: number): Region => (x, y) =>
    Math.abs(x - MIDDLE) <= width && Math.abs(y - (44.5 + depth * (1 - Math.pow((x - MIDDLE) / width, 2)) - depth / 2)) <= thick;
  const opened = (region: Region, teeth: number) => {
    canvas.paint(region, inside);
    canvas.paint(both(region, (_x, y) => y <= teeth), "#fffaf0");
    canvas.paint(both(region, ellipse(MIDDLE, 50, 4.5, 2.6)), "#c4525a");
    canvas.paint(both(region, (x, y) => !region(x + 1, y) || !region(x - 1, y) || !region(x, y + 1) || !region(x, y - 1)), look.lips ?? darker(look.skin, 0.66));
  };
  if (mood === "happy" || mood === "awe") {
    opened(both(ellipse(MIDDLE, 42.4, 7.4, talking ? 7.4 : 6), (_x, y) => y >= 42.4), 44);
  } else if (mood === "shock") {
    opened(ellipse(MIDDLE, 45.6, talking ? 3.8 : 3, talking ? 4.4 : 3.2), 0);
  } else if (mood === "angry") {
    if (talking) opened(ellipse(MIDDLE, 45, 6.6, 4.2, 3), 43);
    else {
      canvas.paint(ellipse(MIDDLE, 45, 6.4, 2.4, 3), darker(look.skin, 0.7));
      canvas.paint(both(ellipse(MIDDLE, 45, 5.6, 1.6, 3), (x) => x % 3 !== 0), "#fffaf0");
    }
  } else if (talking) {
    opened(ellipse(MIDDLE, 45, mood === "sad" ? 3.4 : 4.6, 2.9), mood === "sad" ? 0 : 43.5);
  } else if (mood === "smug") {
    canvas.paint(line([27, 45.4], [36, 43.6], look.lips ? 1.8 : 1.2), lip);
    canvas.paint(box(36.5, 42, 37.5, 43), lip);
  } else {
    const depth = mood === "sad" ? -3 : mood === "smile" ? 3.4 : 1;
    canvas.paint(curve(depth, mood === "smile" ? 6.4 : 5, look.lips ? 1.2 : 0.7), lip);
  }
  if (!talking && mood !== "happy" && mood !== "awe") canvas.paint(box(29, 48, 34, 48), darker(look.skin, 0.2), [look.skin]);
}

function drawBeard(canvas: Canvas, look: Look, jaw: Region): void {
  if (!look.beard) return;
  const [style, color] = look.beard;
  const lips = ellipse(MIDDLE, 45, 7.6, 3.8);
  const upper: Region = both(ellipse(MIDDLE, 42, 8.6, 3), (_x, y) => y >= 39.6 && y <= 43);
  const regions: Record<BeardStyle, Region> = {
    full: any(both(jaw, (x, y) => y > 38 + (1 - Math.abs(x - MIDDLE) / 13) * 2.4, not(lips)), both(ellipse(MIDDLE, 47, 12, 8), not(lips), (_x, y) => y > 46), upper),
    grand: any(both(jaw, (_x, y) => y > 38, not(lips)), both(ellipse(MIDDLE, 51, 13, 14), not(lips), (_x, y) => y > 45), upper),
    goatee: any(both(ellipse(MIDDLE, 49, 6, 5.6), (_x, y) => y > 47), both(ellipse(MIDDLE, 45, 8, 7), not(lips), (_x, y) => y > 40)),
    moustache: any(upper, pair(ellipse(24.6, 43, 3, 1.8))),
    handlebar: any(upper, pair(line([22, 43], [18.6, 39.4], 2.2)), pair(ellipse(24, 42.8, 3, 1.8))),
    stubble: both(jaw, (x, y) => y > 39 && (x * 2 + y * 3) % 4 === 0, not(lips)),
  };
  if (style === "stubble") canvas.paint(regions.stubble, mix(look.skin, color, 0.45));
  else {
    canvas.paint(regions[style], color);
    canvas.paint(both(regions[style], (x, y) => (x + Math.floor(y / 4)) % 5 === 0 && y % 4 !== 0), darker(color, 0.2));
    canvas.paint(both(regions[style], (x, y) => !regions[style](x + 2, y + 2)), darker(color));
  }
}

function drawGlasses(canvas: Canvas, look: Look): void {
  if (!look.glasses) return;
  const [style, color] = look.glasses;
  const lens = pair(style === "round" ? ellipse(24.5, 32.4, 6.2, 5.8) : ellipse(24.5, 32.4, 6.6, style === "shades" ? 4.8 : 5, 4));
  const rim = both(lens, (x, y) => !lens(x + 1, y) || !lens(x - 1, y) || !lens(x, y + 1) || !lens(x, y - 1));
  if (style === "shades") {
    canvas.paint(lens, color);
    canvas.paint(both(lens, any(line([20, 35], [25, 29], 1.6), line([34, 35], [39, 29], 1.6))), lighter(color, 0.3));
  } else {
    canvas.paint(both(lens, any(line([20, 35], [24, 29], 1), line([34, 35], [38, 29], 1))), "#ffffff");
  }
  canvas.paint(rim, darker(color, style === "shades" ? 0.5 : 0));
  canvas.paint(any(box(30.6, 31, 32.4, 32), pair(box(16, 31, 18, 32))), color);
}

// ---------------------------------------------------------------------------
// Clothes, hats, and things to hold
// ---------------------------------------------------------------------------

const BODY = any(both(ellipse(MIDDLE, 80, 30, 22), (_x, y) => y >= 57), poly([24, 53], [39.5, 53], [53, 63], [10.5, 63]));
const NECK_HOLE = ellipse(MIDDLE, 54, 8.5, 6);

function drawOutfit(canvas: Canvas, [style, color, second = "#fff7e0"]: Look["outfit"], skin: string): void {
  canvas.shape(BODY, color);
  const cloth = [color, darker(color), lighter(color, 0.2)];
  const seam = darker(color, 0.45);
  const skinHere = (region: Region) => {
    canvas.paint(region, skin);
    canvas.paint(both(region, ellipse(MIDDLE, 50, 9, 8)), darker(skin));
  };
  // Sleeves
  canvas.paint(pair(line([13, 76], [15.5, 68], 1)), seam, cloth);
  switch (style) {
    case "chef":
      canvas.paint(poly([25, 54], [31.5, 60], [36, 76], [44, 76], [43, 60], [38.5, 54]), lighter(color, 0.4), cloth);
      canvas.paint(line([32, 60], [35.5, 76], 1), seam);
      canvas.paint(any(...[65, 71].flatMap((y) => [ellipse(29, y, 1.3, 1.3), ellipse(41, y, 1.3, 1.3)])), darker(second, 0.2));
      canvas.shape(pair(poly([24, 53], [31, 59], [27, 62], [21, 56])), second, { rim: 0.4 });
      break;
    case "polo":
      skinHere(both(NECK_HOLE, (_x, y) => y > 54));
      canvas.shape(pair(poly([23, 53], [31, 60], [26, 65], [19, 57])), lighter(color, 0.24), { rim: 0.45 });
      canvas.paint(box(31, 60, 32, 72), seam);
      canvas.paint(any(ellipse(34, 64, 1, 1), ellipse(34, 69, 1, 1)), second);
      break;
    case "suit":
      canvas.paint(poly([24, 53], [39.5, 53], [32, 76]), "#fbf6ea");
      canvas.shape(poly([30, 56], [34, 56], [35.5, 70], [32, 76], [28.5, 70]), second, { rim: 0.4 });
      canvas.shape(pair(poly([22, 53], [26, 55], [31, 76], [20, 76], [15, 62])), color);
      canvas.paint(pair(line([24, 57], [29.6, 73], 1)), seam);
      break;
    case "tee":
      skinHere(both(NECK_HOLE, (_x, y) => y > 53));
      canvas.paint(both(ellipse(MIDDLE, 54, 10, 7.6), not(NECK_HOLE), (_x, y) => y > 55), seam);
      canvas.paint(any(ellipse(MIDDLE, 69, 5.5, 4.5), pair(ellipse(25, 67, 2.4, 2.4))), second, cloth);
      break;
    case "hoodie":
      canvas.shape(both(ellipse(MIDDLE, 57, 16, 9), not(ellipse(MIDDLE, 53, 9, 7)), (_x, y) => y > 51), darker(color, 0.16));
      canvas.paint(pair(line([27.5, 62], [27, 71], 1.4)), second);
      break;
    case "dress":
      skinHere(both(ellipse(MIDDLE, 56, 15, 9), BODY));
      canvas.paint(both(ellipse(MIDDLE, 57, 16.5, 10.4), not(ellipse(MIDDLE, 56, 15, 9)), BODY, (_x, y) => y > 58), lighter(color, 0.34));
      canvas.paint((x, y) => Math.abs(x - MIDDLE) <= 9 && Math.abs(y - (57 + 4.6 * (1 - Math.pow((x - MIDDLE) / 9, 2)))) <= 0.8, second);
      break;
    case "apron":
      skinHere(both(NECK_HOLE, (_x, y) => y > 53));
      canvas.shape(any(box(20, 64, 43, 76), pair(poly([22, 56], [25, 56], [24.5, 65], [21, 65]))), second);
      canvas.paint(box(27, 70, 36, 70), darker(second, 0.4));
      break;
    case "sequin":
      skinHere(poly([25, 53], [38, 53], [MIDDLE, 70]));
      canvas.shape(pair(poly([17, 58], [24, 49], [27, 56], [30, 68], [23, 64])), lighter(color, 0.3), { rim: 0.4 });
      canvas.paint((x, y) => y > 60 && (x * 3 + y * 7) % 13 === 0, second, cloth);
      break;
    case "flannel":
      canvas.paint((x) => x % 8 < 2, darker(color, 0.4), cloth);
      canvas.paint((_x, y) => y % 7 < 2, mix(color, second, 0.45), cloth);
      skinHere(both(NECK_HOLE, (_x, y) => y > 53));
      canvas.shape(pair(poly([23, 53], [31, 60], [26, 65], [19, 57])), color, { rim: 0.5 });
      canvas.paint(box(31, 60, 32, 76), darker(color, 0.5));
      break;
    case "leather":
      canvas.paint(poly([23, 53], [40, 53], [39, 76], [26, 76]), second);
      skinHere(both(NECK_HOLE, (_x, y) => y > 53));
      canvas.shape(pair(poly([20, 54], [25, 56], [29, 64], [24, 76], [14, 76], [12, 62])), color);
      canvas.paint(pair(line([18, 60], [22, 62], 1.4)), "#b9bcc8");
      break;
    case "wrap":
      skinHere(poly([26, 53], [37.5, 53], [32, 64]));
      canvas.shape(poly([20, 54], [26, 52], [41, 76], [33, 76]), second, { rim: 0.4 });
      canvas.shape(poly([43, 54], [37, 52], [24, 76], [31, 76]), lighter(second, 0.12), { rim: 0.4 });
      break;
    case "batik":
      canvas.paint((x, y) => ((x % 9) - 4) ** 2 + ((y % 9) - 4) ** 2 <= 9, second, cloth);
      canvas.paint((x, y) => ((x % 9) - 4) ** 2 + ((y % 9) - 4) ** 2 <= 2, darker(color, 0.35), [second]);
      skinHere(both(NECK_HOLE, (_x, y) => y > 53));
      canvas.shape(pair(poly([23, 53], [31, 59], [26, 63], [20, 57])), color, { rim: 0.5 });
      break;
    case "sweater":
      canvas.shape(box(22.5, 50, 40.5, 59), lighter(color, 0.12));
      canvas.paint((x, y) => y > 60 && (x + y) % 4 === 0, darker(color, 0.16), cloth);
      canvas.paint((x, y) => y >= 66 && y <= 69 && (x + y) % 3 !== 0, second, [...cloth, darker(color, 0.16)]);
      break;
  }
}

function drawHat(canvas: Canvas, [style, color, second = "#fff7e0"]: NonNullable<Look["hat"]>): void {
  switch (style) {
    case "toque":
      canvas.shape(any(ellipse(20, 8, 9, 7.6), ellipse(MIDDLE, 5, 11, 7.6), ellipse(43, 8, 9, 7.6), box(17, 8, 46, 15)), color);
      canvas.paint(pair(any(line([24, 9], [24.6, 14], 1), line([29.6, 7], [29.8, 14], 1))), darker(color, 0.3));
      canvas.shape(both(ellipse(MIDDLE, 26, 17.5, 14), box(13, 14, 50, 19.4)), second, { rim: 0.45 });
      break;
    case "bandana":
      canvas.shape(any(ellipse(49, 20, 4, 2.6), poly([48, 20], [57, 24], [52, 29], [47, 22])), darker(color, 0.12));
      canvas.shape(both(ellipse(MIDDLE, 25, 17, 18), (x, y) => y < 21.5 - Math.abs(x - MIDDLE) * 0.06), color);
      canvas.paint((x, y) => y < 21 && (x + Math.floor(y / 5) * 3) % 7 < 2 && y % 5 < 2, second, [color, lighter(color, 0.2), darker(color)]);
      break;
    case "beret":
      canvas.shape(any(ellipse(28, 11.5, 19, 7.4), box(28, 2, 30, 6)), color);
      canvas.shape(both(ellipse(MIDDLE, 26, 17, 14), box(14, 15, 49, 18.6)), darker(color, 0.3));
      break;
    case "cap":
      canvas.shape(both(ellipse(MIDDLE, 22, 17, 17), (_x, y) => y < 20), color);
      canvas.paint(ellipse(MIDDLE, 12.5, 5, 4), second, [color, lighter(color, 0.2), darker(color)]);
      canvas.shape(both(ellipse(MIDDLE, 20.6, 19.5, 4.2), (_x, y) => y > 17.4), darker(color, 0.2));
      break;
    case "headband":
      canvas.shape(both(ellipse(MIDDLE, 27, 17, 17), box(12, 17, 51, 21.4)), color);
      canvas.paint(both(ellipse(MIDDLE, 27, 16, 16), box(12, 18.6, 51, 19.6)), second);
      break;
    case "cowboy":
      canvas.shape(any(both(ellipse(MIDDLE, 9, 13, 9.6, 3), not(ellipse(MIDDLE, -2, 5, 4))), box(18.5, 8, 44.5, 16)), color);
      canvas.paint(box(18.5, 12.6, 44.5, 15.2), second);
      canvas.shape(both(ellipse(MIDDLE, 14, 31, 7), not(ellipse(MIDDLE, 10.4, 26, 5.4))), color);
      break;
    case "sunhat":
      canvas.shape(both(ellipse(MIDDLE, 15, 15.5, 13), (_x, y) => y < 17), color);
      canvas.paint(box(16.5, 12.4, 46.5, 15.4), second);
      canvas.shape(ellipse(MIDDLE, 18, 29.5, 4.2), color);
      break;
    case "flower":
      canvas.shape(any(...[0, 1, 2, 3, 4].map((petal) => ellipse(46 + Math.cos(petal * 1.257) * 3.4, 17 + Math.sin(petal * 1.257) * 3.4, 2.7, 2.7))), color, { rim: 0.35 });
      canvas.paint(ellipse(46, 17, 1.8, 1.8), second);
      break;
    case "headphones":
      canvas.shape(both(ellipse(MIDDLE, 28, 20, 21), not(ellipse(MIDDLE, 28, 17.4, 18.6)), (_x, y) => y < 30), color);
      canvas.shape(pair(ellipse(13.4, 33, 4, 6.4)), second);
      break;
    case "ribbon":
      canvas.shape(any(ellipse(25, 8, 6.5, 4.6), ellipse(38, 8, 6.5, 4.6)), color);
      canvas.shape(ellipse(MIDDLE, 9, 3, 3), second, { rim: 0.4 });
      break;
  }
}

function drawProp(canvas: Canvas, [style, color, second = "#fff7e0"]: NonNullable<Look["prop"]>, look: Look): void {
  const metal = "#c8cedb";
  const wood = "#a8703f";
  const handle = (region: Region, tone = wood) => canvas.shape(region, tone, { rim: 0.5 });
  switch (style) {
    case "spatula":
      handle(line([53, 70], [53, 48], 3));
      canvas.shape(box(48.5, 32, 57.5, 47), metal);
      canvas.paint(any(box(51, 35, 51.8, 44), box(54, 35, 54.8, 44)), darker(metal, 0.5));
      break;
    case "whisk":
      handle(line([53, 70], [53, 52], 3.4), color);
      canvas.paint(any(...[2, 4.4, 6.4].map((width) => both(ellipse(53, 41, width, 11), not(ellipse(53, 41, width - 1, 10))))), metal);
      canvas.paint(box(52.6, 30, 53.4, 51), metal);
      break;
    case "ladle":
      handle(line([54, 70], [54, 42], 2.6), metal);
      canvas.shape(both(ellipse(51, 38, 7.4, 6.4), (_x, y) => y > 36), metal);
      canvas.paint(both(ellipse(51, 37, 6.4, 1.6), (_x, y) => y > 35), color);
      break;
    case "mic":
      handle(poly([50.5, 72], [55.5, 72], [57, 51], [50, 51]), "#3a3644");
      canvas.shape(ellipse(53.5, 45, 6, 6.6), color);
      canvas.paint(both(ellipse(53.5, 45, 5, 5.6), (x, y) => (x + y) % 3 === 0), darker(color, 0.4));
      break;
    case "wok":
      handle(line([60, 70], [55, 60], 3));
      canvas.shape(both(ellipse(47, 52, 16, 11), (_x, y) => y > 51), "#4a4652");
      canvas.shape(both(ellipse(47, 51, 13, 6), (_x, y) => y < 52.4), color);
      canvas.paint(both(ellipse(47, 50, 12, 5), (x, y) => y < 52 && (x * 5 + y * 3) % 7 === 0), second);
      break;
    case "cake":
      canvas.shape(both(ellipse(50, 66, 13, 3), (_x, y) => y > 63), metal);
      canvas.shape(box(41, 54, 59, 64), color);
      canvas.paint(box(41.5, 58.4, 58.5, 60), second);
      canvas.shape(any(ellipse(50, 53.6, 9.6, 2.6), ellipse(44, 56, 2, 3), ellipse(55, 56.4, 2, 3.4)), "#fff7e8", { rim: 0.3 });
      canvas.shape(ellipse(50, 49.6, 2.4, 2.4), "#e0454f", { rim: 0.4 });
      break;
    case "herb":
      canvas.paint(line([53, 70], [52, 40], 1.4), darker(color, 0.4));
      canvas.shape(any(...[42, 48, 54].flatMap((y) => [ellipse(48, y + 1, 4.4, 2.5), ellipse(57, y - 1, 4.2, 2.5)]), ellipse(52, 37, 3, 4)), color, { rim: 0.45 });
      break;
    case "jar":
      canvas.shape(box(46.5, 46, 60, 65), color);
      canvas.paint(box(49, 53, 57.6, 60), second);
      canvas.shape(box(45.5, 42, 61, 46.6), "#c9474a");
      break;
    case "notebook":
      canvas.shape(poly([44, 48], [59, 45], [61.6, 65], [46.6, 68]), color);
      canvas.paint(any(line([48.6, 53], [57, 51.4], 1), line([49.2, 57], [57.6, 55.4], 1), line([49.8, 61], [55, 60], 1)), second);
      break;
    case "cup":
      canvas.shape(both(ellipse(61, 57, 4, 4.4), not(ellipse(61, 57, 2, 2.4))), color);
      canvas.shape(both(box(45, 50, 59, 66), ellipse(52, 52, 8, 14)), color);
      canvas.paint(both(ellipse(52, 51.4, 6, 1.4), (_x, y) => y > 50), second);
      canvas.paint(any(line([50, 47], [51, 41], 1), line([54, 46], [53, 39], 1)), "#e9e2ee");
      break;
    case "pin":
      handle(line([46, 70], [60, 40], 7.6), color);
      handle(any(line([43.4, 75], [45, 71.4], 3), line([61, 38], [62.6, 34.4], 3)), darker(color, 0.3));
      break;
    case "flame":
      handle(line([54, 72], [54, 58], 3.6), "#4a4652");
      canvas.shape(any(ellipse(54, 49, 6.6, 8), poly([48, 46], [54, 30], [60.4, 46])), color, { rim: 0.3 });
      canvas.paint(any(ellipse(54, 51, 3.4, 5), poly([51.6, 49], [54, 40], [57, 49])), second);
      break;
    case "chopsticks":
      handle(any(line([49, 72], [57, 40], 1.8), line([54, 73], [61, 42], 1.8)), color);
      break;
    case "cheese":
      canvas.shape(poly([43, 62], [60, 50], [61.4, 66], [43, 66]), color);
      canvas.paint(any(ellipse(56, 58, 1.8, 1.8), ellipse(50, 63, 1.5, 1.5), ellipse(58.6, 63.4, 1.2, 1.2)), darker(color, 0.3));
      break;
    case "salt": {
      canvas.shape(line([57, 60], [54.6, 47], 6.4), look.skin);
      canvas.shape(line([59, 78], [57.4, 62], 10), look.outfit[1]);
      canvas.shape(any(ellipse(53.4, 42.6, 4.6, 4.4), line([51, 42], [47.6, 46.4], 3)), look.skin);
      canvas.paint((x, y) => y > 49 && y < 72 && Math.abs(x - 46.6) < 1.2 + (y - 48) * 0.14 && (x * 5 + y * 3) % 7 === 0, color);
      return;
    }
  }
  // The hand that holds it
  const hand = style === "wok" || style === "cake" ? ellipse(52, 69, 5.4, 3.6) : ellipse(53.4, 66.6, 5, 4.2);
  canvas.shape(both(ellipse(56, 78, 8, 11), (_x, y) => y > 68), look.outfit[1]);
  canvas.shape(hand, look.skin);
  canvas.paint(both(hand, (x, y) => y % 2 === 0 && x < 51), darker(look.skin, 0.3));
}

// ---------------------------------------------------------------------------
// The whole picture
// ---------------------------------------------------------------------------

/** Pixel colors, row by row. Null is transparent. */
export function drawPortrait(look: Look, mood: StoryMood, talking = false, blink = false): ReadonlyArray<string | null> {
  const canvas = new Canvas();
  const { skin } = look;
  const shade = darker(skin);
  const [hairStyle, hairColor] = look.hair;
  const jaw = JAWS[look.face ?? "oval"];
  const head = any(ellipse(MIDDLE, 29, 14.6, 15.6), jaw);

  const back = HAIR_BACK[hairStyle];
  if (back) canvas.shape(back, darker(hairColor, 0.2));

  drawOutfit(canvas, look.outfit, skin);
  if (look.outfit[0] !== "sweater") canvas.paint(both(box(25.5, 44, 37.5, 57), any(box(25.5, 44, 37.5, 54), NECK_HOLE)), darker(skin, 0.3));

  canvas.shape(pair(ellipse(16.8, 33.5, 2.8, 4.4)), skin);
  canvas.paint(pair(ellipse(16.8, 33.8, 1.2, 2.2)), darker(skin, 0.34));
  canvas.paint(head, skin);
  canvas.paint(both(head, not(ellipse(29.4, 30, 14, 20))), shade);
  canvas.paint(both(head, ellipse(25.5, 23, 5.4, 3)), lighter(skin, 0.2));
  canvas.paint(both(head, (x, y) => !head(x + 1, y) || !head(x - 1, y) || !head(x, y + 1)), darker(skin, 0.55));

  if (mood === "awe" || mood === "happy") canvas.paint(pair(ellipse(20.5, 39, 2.8, 1.7)), mix(skin, "#e4574f", 0.38), [skin, shade]);
  if (look.freckles) canvas.paint(pair((x, y) => y >= 37 && y <= 40 && x >= 19 && x <= 27 && (x * 3 + y * 5) % 8 === 0), darker(skin, 0.3), [skin]);
  if (look.lines) {
    canvas.paint(both(any(box(25, 21, 38, 21), box(27, 23.6, 36, 23.6), pair(line([24, 40], [22.6, 44], 1))), head), shade, [skin, lighter(skin, 0.2)]);
  }
  canvas.paint(any(box(33, 34, 33.5, 38), box(30, 39, 33.5, 39.4)), darker(skin, 0.34));
  canvas.paint(box(30.6, 37, 31.4, 38), lighter(skin, 0.3), [skin]);

  drawBeard(canvas, look, jaw);
  drawMouth(canvas, look, mood, talking);
  drawEyes(canvas, look, mood, blink);
  drawBrows(canvas, look, mood);

  const front = HAIR_FRONT[hairStyle];
  if (front) strands(canvas, front, hairColor, hairStyle);
  drawGlasses(canvas, look);
  if (look.earrings) canvas.paint(pair(ellipse(15.6, 40, 1.5, 2)), look.earrings);
  if (look.hat) drawHat(canvas, look.hat);
  if (look.prop) drawProp(canvas, look.prop, look);
  canvas.outline();
  return canvas.pixels;
}

export interface PortraitPath {
  color: string;
  path: string;
}

const drawn = new Map<string, PortraitPath[]>();

/** The portrait as one path for each color. Drawn once and then reused. */
export function portraitPaths(key: string, look: Look, mood: StoryMood, talking = false, blink = false): PortraitPath[] {
  const name = `${key}:${mood}:${talking ? 1 : 0}${blink ? 1 : 0}`;
  const known = drawn.get(name);
  if (known) return known;
  const pixels = drawPortrait(look, mood, talking, blink);
  const paths = new Map<string, string>();
  for (let y = 0; y < PORTRAIT_HEIGHT; y++) {
    for (let x = 0; x < PORTRAIT_WIDTH; ) {
      const color = pixels[y * PORTRAIT_WIDTH + x];
      let end = x + 1;
      while (end < PORTRAIT_WIDTH && pixels[y * PORTRAIT_WIDTH + end] === color) end++;
      if (color) paths.set(color, `${paths.get(color) ?? ""}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  }
  const result = [...paths].map(([color, path]) => ({ color, path }));
  drawn.set(name, result);
  return result;
}
