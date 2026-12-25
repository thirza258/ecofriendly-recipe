/**
 * Look of the dining room, split into ten parts that can be mixed freely.
 *
 * Everything is a flat color or a hard-edged gradient on the same pixel grid,
 * so any combination still reads as one drawing. The Cozy Cottage values are
 * the original room.
 */
import type { RulesetParams, ThemeId } from "../domain/configuration/paramRegistry";

export interface WallStyle {
  color: string;
  image: string;
  size: string;
  trim: string;
  ceiling: string;
}
export interface FloorStyle {
  color: string;
  image: string;
  size: string;
  position?: string;
}
export interface TableStyle {
  /** Seat tile behind a guest, normal and selected. */
  tile: string;
  tileActive: string;
  tileEmpty: string;
  top: string;
  strip: string;
  edge: string;
}
export interface ChairStyle {
  back: string;
  shade: string;
  icon: string;
}
export interface WindowStyle {
  frame: string;
  ground: string;
  bars: "cross" | "slats" | "single";
}
export interface PlantStyle {
  kind: "bush" | "palm" | "bonsai" | "herbs" | "vines";
  pot: string;
  leaf: string;
  light: string;
}
export interface LightStyle {
  kind: "bulbs" | "lanterns" | "tubes";
  color: string;
  glow: string;
}
export interface DecorStyle {
  frame: string;
  board: string;
  picture: string;
  /** Three objects on the shelf. */
  items: [string, string, string];
}
export interface KitchenStyle {
  background: string;
  border: string;
  text: string;
}
export interface CounterStyle {
  color: string;
  edge: string;
  highlight: string;
  base: string;
}

export interface RoomParts {
  walls: WallStyle;
  floors: FloorStyle;
  tables: TableStyle;
  chairs: ChairStyle;
  windows: WindowStyle;
  plants: PlantStyle;
  lighting: LightStyle;
  decorations: DecorStyle;
  kitchen: KitchenStyle;
  counter: CounterStyle;
}

const grid = (vertical: string, horizontal: string) =>
  `linear-gradient(90deg, ${vertical} 1px, transparent 1px), linear-gradient(0deg, ${horizontal} 1px, transparent 1px)`;
const checks = (color: string) =>
  `linear-gradient(45deg, ${color} 25%, transparent 25%, transparent 75%, ${color} 75%), linear-gradient(45deg, ${color} 25%, transparent 25%, transparent 75%, ${color} 75%)`;

export const ROOM_THEMES: Record<ThemeId, RoomParts> = {
  cozy_cottage: {
    walls: {
      color: "#3a2b42",
      image: `${grid("rgba(255,255,255,0.035)", "rgba(0,0,0,0.14)")}, radial-gradient(circle at 50% 30%, rgba(255,200,87,0.06), transparent 65%)`,
      size: "18px 18px, 18px 18px, 100% 100%",
      trim: "#24150f",
      ceiling: "#2a1a12",
    },
    floors: {
      color: "#6e4a35",
      image: `${grid("rgba(0,0,0,0.1)", "rgba(0,0,0,0.16)")}, linear-gradient(135deg, rgba(255,255,255,0.035) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.035) 75%)`,
      size: "28px 28px, 28px 28px, 56px 56px",
    },
    tables: {
      tile: "rgba(80,54,34,0.8)",
      tileActive: "#5c3e2a",
      tileEmpty: "rgba(77,52,35,0.45)",
      top: "linear-gradient(180deg,#7a5435,#593922)",
      strip: "rgba(106,71,46,0.7)",
      edge: "rgba(184,139,95,0.35)",
    },
    chairs: { back: "#372317", shade: "#2b1b12", icon: "#d8b98f" },
    windows: { frame: "#24150f", ground: "#3d5f3f", bars: "cross" },
    plants: { kind: "bush", pot: "#7c4a2a", leaf: "#4d7a40", light: "#5f8f4d" },
    lighting: { kind: "bulbs", color: "#ffd27d", glow: "#ffb347" },
    decorations: {
      frame: "#24150f",
      board: "#3b2a1b",
      picture: "linear-gradient(145deg, #b07acc 0%, #6cc7c3 55%, #f0a93b 100%)",
      items: ["#8a5b38", "#d9b878", "#6da160"],
    },
    kitchen: { background: "linear-gradient(180deg,#4c3320,#2d1d12)", border: "#26160f", text: "#c6a575" },
    counter: { color: "#253d38", edge: "#182a27", highlight: "rgba(109,138,107,0.35)", base: "#1a2a27" },
  },
  modern_bistro: {
    walls: {
      color: "#39424c",
      image: grid("rgba(255,255,255,0.05)", "rgba(0,0,0,0.12)"),
      size: "36px 100%, 100% 36px",
      trim: "#14181d",
      ceiling: "#1b2026",
    },
    floors: {
      color: "#5d6068",
      image: grid("rgba(0,0,0,0.16)", "rgba(0,0,0,0.16)"),
      size: "44px 44px, 44px 44px",
    },
    tables: {
      tile: "rgba(52,58,66,0.85)",
      tileActive: "#454e59",
      tileEmpty: "rgba(48,54,62,0.5)",
      top: "linear-gradient(180deg,#d9d6cd,#a9a59a)",
      strip: "rgba(196,192,181,0.65)",
      edge: "rgba(255,255,255,0.4)",
    },
    chairs: { back: "#1f252c", shade: "#15191e", icon: "#e0b064" },
    windows: { frame: "#14181d", ground: "#4a5a68", bars: "single" },
    plants: { kind: "herbs", pot: "#d9d6cd", leaf: "#4e8a5c", light: "#79b283" },
    lighting: { kind: "bulbs", color: "#ffe2a6", glow: "#f0b45e" },
    decorations: {
      frame: "#14181d",
      board: "#2a3038",
      picture: "linear-gradient(135deg, #e07a4f 0%, #e07a4f 40%, #f3e3c2 40%, #f3e3c2 70%, #2f7f80 70%)",
      items: ["#c9c5b8", "#e07a4f", "#2f7f80"],
    },
    kitchen: { background: "linear-gradient(180deg,#8d949c,#5b626b)", border: "#14181d", text: "#f4f1e8" },
    counter: { color: "#6a4a35", edge: "#14181d", highlight: "rgba(255,255,255,0.18)", base: "#2c1d14" },
  },
  japanese: {
    walls: {
      color: "#d9c9a3",
      image: grid("rgba(74,48,30,0.42)", "rgba(74,48,30,0.28)"),
      size: "34px 100%, 100% 26px",
      trim: "#3a2417",
      ceiling: "#4a2f1e",
    },
    floors: {
      color: "#a5a066",
      image: `${grid("rgba(62,66,30,0.55)", "rgba(62,66,30,0.55)")}, repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 3px)`,
      size: "64px 100%, 100% 40px, 100% 100%",
    },
    tables: {
      tile: "rgba(74,46,30,0.82)",
      tileActive: "#64402b",
      tileEmpty: "rgba(74,46,30,0.5)",
      top: "linear-gradient(180deg,#5b3522,#3d2215)",
      strip: "rgba(91,53,34,0.8)",
      edge: "rgba(214,164,107,0.4)",
    },
    chairs: { back: "#8f2f2b", shade: "#6b211e", icon: "#f0d3a7" },
    windows: { frame: "#3a2417", ground: "#6f8f63", bars: "slats" },
    plants: { kind: "bonsai", pot: "#3f5a68", leaf: "#3f7048", light: "#5d9560" },
    lighting: { kind: "lanterns", color: "#f3e2b8", glow: "#e4574f" },
    decorations: {
      frame: "#3a2417",
      board: "#efe3c4",
      picture: "radial-gradient(circle at 60% 40%, #c33e3b 0 28%, transparent 29%), linear-gradient(180deg, #f3e9cf 0 68%, #7f9d8a 68%)",
      items: ["#c33e3b", "#efe3c4", "#3f5a68"],
    },
    kitchen: { background: "linear-gradient(180deg,#a83a34,#6f2320)", border: "#3a2417", text: "#f6e7c8" },
    counter: { color: "#5b3a26", edge: "#3a2417", highlight: "rgba(240,211,167,0.3)", base: "#2c1a10" },
  },
  trattoria: {
    walls: {
      color: "#b9764a",
      image: `radial-gradient(circle at 20% 60%, rgba(255,226,170,0.16), transparent 35%), radial-gradient(circle at 75% 35%, rgba(90,40,20,0.2), transparent 40%), ${grid("rgba(0,0,0,0.04)", "rgba(0,0,0,0.05)")}`,
      size: "100% 100%, 100% 100%, 22px 22px, 22px 22px",
      trim: "#4a2415",
      ceiling: "#5e311d",
    },
    floors: {
      color: "#a35a3c",
      image: grid("rgba(60,24,12,0.42)", "rgba(60,24,12,0.42)"),
      size: "24px 24px, 24px 24px",
    },
    tables: {
      tile: "rgba(92,48,30,0.82)",
      tileActive: "#7a4229",
      tileEmpty: "rgba(92,48,30,0.5)",
      top: "repeating-linear-gradient(90deg,#c33e3b 0 5px,#f4ead4 5px 10px)",
      strip: "rgba(195,62,59,0.65)",
      edge: "rgba(244,234,212,0.55)",
    },
    chairs: { back: "#5e311d", shade: "#432012", icon: "#f4ddb0" },
    windows: { frame: "#4f6b3c", ground: "#8a9a4a", bars: "cross" },
    plants: { kind: "vines", pot: "#8a4628", leaf: "#5d7f3a", light: "#86a652" },
    lighting: { kind: "bulbs", color: "#ffdf9a", glow: "#f0a93b" },
    decorations: {
      frame: "#4a2415",
      board: "#6e3c22",
      picture: "linear-gradient(180deg, #8fc1d4 0 45%, #d9a45b 45% 62%, #6f8a43 62%)",
      items: ["#4f6b3c", "#7d2433", "#d9a45b"],
    },
    kitchen: { background: "linear-gradient(180deg,#5d7f3a,#3c5526)", border: "#4a2415", text: "#f4ead4" },
    counter: { color: "#7d3b26", edge: "#4a2415", highlight: "rgba(244,221,176,0.3)", base: "#4a2415" },
  },
  retro_diner: {
    walls: {
      color: "#5fb0ad",
      image: "linear-gradient(180deg, transparent 0 58%, #f4efe2 58% 63%, #d2443f 63% 72%, #f4efe2 72% 77%, transparent 77%)",
      size: "100% 100%",
      trim: "#2a2430",
      ceiling: "#3a3342",
    },
    floors: {
      color: "#efe8d6",
      image: checks("#2d2833"),
      size: "36px 36px, 36px 36px",
      position: "0 0, 18px 18px",
    },
    tables: {
      tile: "rgba(110,34,40,0.85)",
      tileActive: "#93323a",
      tileEmpty: "rgba(110,34,40,0.6)",
      top: "linear-gradient(180deg,#f4efe2 0 60%,#a7b3ba 60%)",
      strip: "rgba(230,226,214,0.75)",
      edge: "rgba(167,179,186,0.8)",
    },
    chairs: { back: "#d2443f", shade: "#8d2626", icon: "#ffe2a6" },
    windows: { frame: "#a7b3ba", ground: "#7d6a58", bars: "single" },
    plants: { kind: "herbs", pot: "#d2443f", leaf: "#4d8a5a", light: "#74b07a" },
    lighting: { kind: "tubes", color: "#ff9fc0", glow: "#ff5f93" },
    decorations: {
      frame: "#2a2430",
      board: "#2f7f80",
      picture: "radial-gradient(circle at 50% 50%, #1b1720 0 16%, #d2443f 17% 30%, #1b1720 31% 60%, #f0c857 61%)",
      items: ["#f0c857", "#ff9fc0", "#f4efe2"],
    },
    kitchen: { background: "linear-gradient(180deg,#c8d2d8,#8b979f)", border: "#2a2430", text: "#8d2626" },
    counter: { color: "#a7b3ba", edge: "#5d666d", highlight: "rgba(255,255,255,0.6)", base: "#2a2430" },
  },
  fantasy_tavern: {
    walls: {
      color: "#4a4754",
      image: `${grid("rgba(0,0,0,0.3)", "rgba(0,0,0,0.3)")}, linear-gradient(135deg, rgba(255,255,255,0.05) 25%, transparent 25% 75%, rgba(255,255,255,0.05) 75%)`,
      size: "30px 16px, 30px 16px, 60px 32px",
      trim: "#1d1510",
      ceiling: "#2e2016",
    },
    floors: {
      color: "#5a3d27",
      image: "repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0 2px, transparent 2px 22px), repeating-linear-gradient(0deg, rgba(0,0,0,0.1) 0 1px, transparent 1px 46px)",
      size: "100% 100%",
    },
    tables: {
      tile: "rgba(62,40,24,0.86)",
      tileActive: "#543621",
      tileEmpty: "rgba(62,40,24,0.55)",
      top: "linear-gradient(180deg,#8a5a30,#5e3a1c)",
      strip: "rgba(122,78,42,0.75)",
      edge: "rgba(214,160,88,0.45)",
    },
    chairs: { back: "#40291a", shade: "#2a1a10", icon: "#e6b765" },
    windows: { frame: "#1d1510", ground: "#2f4a3e", bars: "slats" },
    plants: { kind: "vines", pot: "#4a3423", leaf: "#3c6b4b", light: "#5f9a6a" },
    lighting: { kind: "lanterns", color: "#ffbf5e", glow: "#ff7a2e" },
    decorations: {
      frame: "#1d1510",
      board: "#33231a",
      picture: "linear-gradient(135deg, #5c3b7d 0 50%, #d9a93f 50%)",
      items: ["#7a2f5f", "#3f7d6a", "#d9a93f"],
    },
    kitchen: { background: "linear-gradient(180deg,#6a4526,#3b2413)", border: "#1d1510", text: "#f0c873" },
    counter: { color: "#3c2a1c", edge: "#1d1510", highlight: "rgba(214,160,88,0.32)", base: "#1d1510" },
  },
  tropical: {
    walls: {
      color: "#d8b06a",
      image: "repeating-linear-gradient(90deg, rgba(120,78,30,0.45) 0 2px, transparent 2px 12px), repeating-linear-gradient(0deg, transparent 0 34px, rgba(120,78,30,0.3) 34px 36px)",
      size: "100% 100%",
      trim: "#5c3a1c",
      ceiling: "#a5793c",
    },
    floors: {
      color: "#e2c896",
      image: `radial-gradient(rgba(140,96,48,0.32) 1px, transparent 1.4px), ${grid("rgba(255,255,255,0.05)", "rgba(140,96,48,0.12)")}`,
      size: "14px 14px, 40px 40px, 40px 40px",
    },
    tables: {
      tile: "rgba(43,92,92,0.85)",
      tileActive: "#35777a",
      tileEmpty: "rgba(43,92,92,0.55)",
      top: "linear-gradient(180deg,#c98f4d,#94612b)",
      strip: "rgba(186,130,66,0.75)",
      edge: "rgba(255,236,190,0.5)",
    },
    chairs: { back: "#e0764a", shade: "#a34d2a", icon: "#ffe9b8" },
    windows: { frame: "#5c3a1c", ground: "#3fa6a0", bars: "single" },
    plants: { kind: "palm", pot: "#9a6432", leaf: "#2f7d4f", light: "#53ab63" },
    lighting: { kind: "lanterns", color: "#ffd97a", glow: "#ff9f45" },
    decorations: {
      frame: "#5c3a1c",
      board: "#2f7f80",
      picture: "linear-gradient(180deg, #ff9f5e 0 40%, #ffd97a 40% 55%, #2f9aa0 55%)",
      items: ["#e0567a", "#f6d743", "#53ab63"],
    },
    kitchen: { background: "linear-gradient(180deg,#2f8f86,#1e5f5c)", border: "#5c3a1c", text: "#fff0c9" },
    counter: { color: "#a5713a", edge: "#5c3a1c", highlight: "rgba(255,236,190,0.35)", base: "#5c3a1c" },
  },
  minimalist: {
    walls: {
      color: "#cfcac0",
      image: "linear-gradient(180deg, rgba(255,255,255,0.25), transparent 60%)",
      size: "100% 100%",
      trim: "#4b4742",
      ceiling: "#8f8a80",
    },
    floors: {
      color: "#b3a68f",
      image: grid("rgba(75,71,66,0.16)", "rgba(75,71,66,0.08)"),
      size: "60px 100%, 100% 30px",
    },
    tables: {
      tile: "rgba(86,80,73,0.85)",
      tileActive: "#6b645b",
      tileEmpty: "rgba(86,80,73,0.5)",
      top: "linear-gradient(180deg,#f2efe8,#cbc6bb)",
      strip: "rgba(224,220,210,0.7)",
      edge: "rgba(255,255,255,0.5)",
    },
    chairs: { back: "#4b4742", shade: "#36332f", icon: "#f2efe8" },
    windows: { frame: "#4b4742", ground: "#92a18c", bars: "single" },
    plants: { kind: "bonsai", pot: "#f2efe8", leaf: "#5b7a58", light: "#829f7d" },
    lighting: { kind: "bulbs", color: "#fff6df", glow: "#e6d7ae" },
    decorations: {
      frame: "#4b4742",
      board: "#e6e1d6",
      picture: "linear-gradient(90deg, #e6e1d6 0 55%, #4b4742 55% 62%, #c98a5e 62%)",
      items: ["#4b4742", "#c98a5e", "#829f7d"],
    },
    kitchen: { background: "linear-gradient(180deg,#f2efe8,#cbc6bb)", border: "#4b4742", text: "#4b4742" },
    counter: { color: "#8f8a80", edge: "#4b4742", highlight: "rgba(255,255,255,0.35)", base: "#5f5a53" },
  },
};

/** Resolve the theme and its per-part exceptions into the parts to draw. */
export function roomParts(visuals: RulesetParams["visuals"]): RoomParts {
  const parts = {} as Record<keyof RoomParts, RoomParts[keyof RoomParts]>;
  for (const key of Object.keys(ROOM_THEMES.cozy_cottage) as Array<keyof RoomParts>) {
    const choice = visuals[key];
    parts[key] = ROOM_THEMES[choice === "theme" ? visuals.theme : choice][key];
  }
  return parts as unknown as RoomParts;
}
