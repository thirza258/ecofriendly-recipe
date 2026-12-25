import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PixelSpriteData } from "../../domain/types";
import { SPRITE_FORMATS, type SpriteFormat } from "../../domain/configuration/contentSchema";
import { PixelIcon } from "../../sprites/icons";
import { PixelSprite, customSprite } from "../../sprites/sprites";
import { t } from "../../i18n";
import { ColorControl } from "./controls";

const EMPTY = ".";
const NEW_COLOR = "#8fbf7f";
const PAINT_NAMES: Record<SpriteFormat, Record<string, string>> = {
  icon: { m: "Main", l: "Light", d: "Dark", a: "Accent", g: "Detail", w: "White", o: "Outline" },
  person: {
    s: "Skin",
    S: "Skin, shaded",
    h: "Hair",
    H: "Hair, shaded",
    c: "Clothes",
    C: "Clothes, shaded",
    a: "Accent",
    g: "Detail",
    m: "Mouth",
    k: "Eyes",
    w: "White",
    d: "Dark",
    o: "Outline",
  },
};
const WORDS: Record<SpriteFormat, { startOver: string; remove: string }> = {
  icon: { startOver: "Start over from the icon shape", remove: "Use the icon shape instead" },
  person: { startOver: "Start over from the character", remove: "Use the character instead" },
};

const paint = (rows: readonly string[], x: number, y: number, key: string) =>
  rows.map((row, index) => (index === y ? row.slice(0, x) + key + row.slice(x + 1) : row));

/** A small drawing board. Works with a mouse, a finger, or the arrow keys. */
export function SpriteEditor({
  value,
  format,
  start,
  onChange,
}: {
  value: PixelSpriteData | undefined;
  format: SpriteFormat;
  /** The picture shown without a drawing, ready to be drawn over. */
  start: () => PixelSpriteData;
  onChange: (value: PixelSpriteData | undefined) => void;
}) {
  const { width, height, keys } = SPRITE_FORMATS[format];
  const names = PAINT_NAMES[format];
  const [brush, setBrush] = useState<string>(keys[0]);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [focused, setFocused] = useState(false);
  const drawing = useRef(false);
  const cells = useMemo(() => {
    if (!value) return null;
    return value.rows.flatMap((row, y) =>
      [...row].map((key, x) =>
        key === EMPTY ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={value.palette[key]} />,
      ),
    );
  }, [value]);

  if (!value) {
    return (
      <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => onChange(start())}>
        <PixelIcon name="sparkle" size={9} />
        {t("Draw a custom sprite")}
      </button>
    );
  }

  const draw = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height || value.rows[y][x] === brush) return;
    const palette = brush === EMPTY || value.palette[brush] ? value.palette : { ...value.palette, [brush]: NEW_COLOR };
    onChange({ rows: paint(value.rows, x, y, brush), palette });
  };

  const cellAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.floor(((event.clientX - box.left) / box.width) * width),
      y: Math.floor(((event.clientY - box.top) / box.height) * height),
    };
  };
  const onBoard = (x: number, y: number) => ({
    x: Math.max(0, Math.min(width - 1, x)),
    y: Math.max(0, Math.min(height - 1, y)),
  });

  const onKey = (event: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = step[event.key];
    if (move) {
      event.preventDefault();
      setCursor(onBoard(cursor.x + move[0], cursor.y + move[1]));
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      draw(cursor.x, cursor.y);
    }
  };

  const here = value.rows[cursor.y][cursor.x];
  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-start gap-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="focus-ring w-52 flex-none cursor-crosshair touch-none border-2 border-black/60 bg-[#1b1326]"
          style={{ aspectRatio: `${width} / ${height}` }}
          shapeRendering="crispEdges"
          tabIndex={0}
          role="application"
          aria-label={t("Drawing board. Move with the arrow keys and paint with the space bar.")}
          onKeyDown={onKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPointerDown={(event) => {
            drawing.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            const cell = cellAt(event);
            setCursor(onBoard(cell.x, cell.y));
            draw(cell.x, cell.y);
          }}
          onPointerMove={(event) => {
            if (!drawing.current) return;
            const cell = cellAt(event);
            draw(cell.x, cell.y);
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        >
          {cells}
          {Array.from({ length: Math.max(width, height) - 1 }, (_, index) => (
            <path
              key={index}
              d={`M${index + 1} 0V${height}M0 ${index + 1}H${width}`}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={0.04}
            />
          ))}
          {focused && (
            <rect x={cursor.x} y={cursor.y} width={1} height={1} fill="none" stroke="#ffc857" strokeWidth={0.16} />
          )}
        </svg>
        <div className="space-y-2">
          <div className="flex items-end gap-2">
            {[16, 32, 48].map((size) => (
              <PixelSprite key={size} sprite={customSprite(value)} size={size} />
            ))}
          </div>
          <div className="flex max-w-[17rem] flex-wrap gap-1" role="radiogroup" aria-label={t("Paint")}>
            {[...keys, EMPTY].map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={brush === key}
                className={`pixel-chip ${brush === key ? "pixel-chip-active" : ""}`}
                onClick={() => setBrush(key)}
              >
                <span
                  className="inline-block h-3 w-3 border border-black/50"
                  style={{ background: value.palette[key] ?? "transparent" }}
                />
                {t(names[key] ?? "Eraser")}
              </button>
            ))}
          </div>
          {brush !== EMPTY && (
            <ColorControl
              value={value.palette[brush] ?? NEW_COLOR}
              label={t("Color of {name}", { name: t(names[brush]) })}
              onChange={(color) => onChange({ ...value, palette: { ...value.palette, [brush]: color } })}
            />
          )}
          <p className="text-[0.66rem] text-cream-300/60" aria-live="polite">
            {focused
              ? t("Row {row}, column {column}: {name}", {
                  row: cursor.y + 1,
                  column: cursor.x + 1,
                  name: here === EMPTY ? t("empty") : t(names[here]),
                })
              : t("{width}×{height} pixels, up to {count} colors.", { width, height, count: keys.length })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => onChange(start())}>
          {t(WORDS[format].startOver)}
        </button>
        <button
          type="button"
          className="pixel-btn pixel-btn-sm"
          onClick={() => onChange({ ...value, rows: value.rows.map(() => EMPTY.repeat(width)) })}
        >
          {t("Clear")}
        </button>
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => onChange(undefined)}>
          {t(WORDS[format].remove)}
        </button>
      </div>
    </div>
  );
}
