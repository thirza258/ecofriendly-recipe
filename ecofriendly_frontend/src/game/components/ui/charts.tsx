/** The game's chart pieces. Text always uses the normal text colors, never a series color. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { t } from "../../i18n";
import { SERIES_COLORS, niceTicks } from "./chartScale";

const SURFACE = "#251a32";
const GRID = "rgba(248,237,207,0.12)";
const INK = "rgba(248,237,207,0.72)";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(180, Math.round(element.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export interface LineSeries {
  label: string;
  color: string;
  values: readonly number[];
}

/** One or two lines over days, with a crosshair, keyboard reading, and a table. */
export function LineChart({
  title,
  series,
  labels,
  format,
  height = 150,
}: {
  title: string;
  series: readonly LineSeries[];
  /** Name of each position, such as "Day 3". */
  labels: readonly string[];
  format: (value: number) => string;
  height?: number;
}) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const count = labels.length;
  if (count === 0) return null;
  const all = series.flatMap((line) => line.values);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(1, ...all));
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const box = { left: 46, right: 12, top: 8, bottom: 20 };
  const plotWidth = width - box.left - box.right;
  const plotHeight = height - box.top - box.bottom;
  const x = (index: number) => box.left + (count === 1 ? plotWidth / 2 : (index / (count - 1)) * plotWidth);
  const y = (value: number) => box.top + (1 - (value - low) / (high - low)) * plotHeight;
  const shown = active === null ? null : Math.min(active, count - 1);

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const place = ((event.clientX - bounds.left - box.left) / plotWidth) * (count - 1);
    setActive(Math.max(0, Math.min(count - 1, Math.round(place))));
  };
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(count - 1, (shown ?? count - 1) + step)));
  };

  return (
    <figure className="m-0">
      <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[0.72rem] font-bold text-cream-100/90">
        <span id={titleId}>{title}</span>
        {series.length > 1 && (
          <span className="flex gap-3 font-normal text-cream-200/75">
            {series.map((line) => (
              <span key={line.label} className="inline-flex items-center gap-1.5 text-[0.66rem]">
                <span className="inline-block h-[2px] w-4" style={{ background: line.color }} />
                {line.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={height}
          className="focus-ring block touch-pan-y"
          tabIndex={0}
          role="img"
          aria-labelledby={titleId}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((place) => place ?? count - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={box.left} x2={width - box.right} y1={y(tick)} y2={y(tick)} stroke={GRID} />
              <text x={box.left - 6} y={y(tick) + 3} textAnchor="end" fontSize={10} fill={INK} className="tabular-nums">
                {format(tick)}
              </text>
            </g>
          ))}
          {[0, count - 1].filter((place, index, list) => list.indexOf(place) === index).map((place) => (
            <text key={place} x={x(place)} y={height - 5} textAnchor={place === 0 ? "start" : "end"} fontSize={10} fill={INK}>
              {labels[place]}
            </text>
          ))}
          {shown !== null && <line x1={x(shown)} x2={x(shown)} y1={box.top} y2={box.top + plotHeight} stroke="rgba(248,237,207,0.4)" />}
          {series.map((line) => (
            <g key={line.label}>
              <polyline
                points={line.values.map((value, index) => `${x(index)},${y(value)}`).join(" ")}
                fill="none"
                stroke={line.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {line.values.length > 0 && (
                <circle
                  cx={x(shown !== null && shown < line.values.length ? shown : line.values.length - 1)}
                  cy={y(line.values[shown !== null && shown < line.values.length ? shown : line.values.length - 1])}
                  r={4}
                  fill={line.color}
                  stroke={SURFACE}
                  strokeWidth={2}
                />
              )}
            </g>
          ))}
        </svg>
        {shown !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 whitespace-nowrap border border-white/15 bg-[#1a1224] px-2 py-1 text-[0.66rem] text-cream-300/80 shadow-pixel"
            style={x(shown) > width / 2 ? { right: width - x(shown) + 8 } : { left: x(shown) + 8 }}
          >
            <div>{labels[shown]}</div>
            {series.map((line) => (
              <div key={line.label} className="flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-3" style={{ background: line.color }} />
                <strong className="text-cream-100">{line.values[shown] === undefined ? "–" : format(line.values[shown])}</strong>
                {series.length > 1 && line.label}
              </div>
            ))}
          </div>
        )}
      </div>
      <details className="mt-1 text-[0.66rem] text-cream-300/70">
        <summary className="focus-ring cursor-pointer">{t("Show as a table")}</summary>
        <div className="custom-scroll max-h-40 overflow-y-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-left">
                <th className="py-0.5 font-normal">{t("Day")}</th>
                {series.map((line) => (
                  <th key={line.label} className="py-0.5 text-right font-normal">
                    {series.length > 1 ? line.label : title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((label, index) => (
                <tr key={label} className="border-t border-white/5">
                  <td className="py-0.5">{label}</td>
                  {series.map((line) => (
                    <td key={line.label} className="py-0.5 text-right">
                      {line.values[index] === undefined ? "–" : format(line.values[index])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export interface BarItem {
  id: string;
  label: string;
  value: number;
  /** Longer explanation, read out and shown on hover. */
  detail?: string;
}

/** Ranked horizontal bars in one color. Negative values grow to the left of a shared zero line. */
export function BarList({
  items,
  format,
  label,
}: {
  items: readonly BarItem[];
  format: (value: number) => string;
  label: string;
}) {
  const low = Math.min(0, ...items.map((item) => item.value));
  const high = Math.max(0, ...items.map((item) => item.value));
  const span = high - low || 1;
  const zero = (-low / span) * 100;
  return (
    <ul className="space-y-1" aria-label={label}>
      {items.map((item) => {
        const size = (Math.abs(item.value) / span) * 100;
        const negative = item.value < 0;
        return (
          <li
            key={item.id}
            className="group grid grid-cols-[minmax(5rem,34%)_1fr_3.4rem] items-center gap-2 text-[0.68rem]"
            title={item.detail ?? `${item.label}: ${format(item.value)}`}
          >
            <span className="truncate text-cream-200/85">{item.label}</span>
            <span className="relative h-3">
              <span className="absolute inset-y-0 w-px bg-cream-100/25" style={{ left: `${zero}%` }} />
              <span
                className={`absolute inset-y-0.5 group-hover:brightness-125 ${negative ? "rounded-l" : "rounded-r"}`}
                style={{
                  background: negative ? SERIES_COLORS.second : SERIES_COLORS.first,
                  width: `${size}%`,
                  left: negative ? `${zero - size}%` : `${zero}%`,
                }}
              />
            </span>
            <span className="text-right tabular-nums text-cream-100/90">{format(item.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export interface RadarAxis {
  key: string;
  label: string;
}

/** Up to two shapes on the same axes, each from 0 to `max`. Values are listed beside it by the caller. */
export function Radar({
  axes,
  max,
  shapes,
  size = 220,
  label,
}: {
  axes: readonly RadarAxis[];
  max: number;
  /** A wanted band is drawn from `low` to `values`, a result as a line. */
  shapes: ReadonlyArray<{ id: string; color: string; values: Record<string, number>; low?: Record<string, number> }>;
  size?: number;
  label: string;
}) {
  const center = size / 2;
  const radius = size / 2 - 30;
  if (axes.length < 3) return null;
  const point = (index: number, value: number) => {
    const angle = (index / axes.length) * Math.PI * 2 - Math.PI / 2;
    const distance = (Math.max(0, Math.min(max, value)) / max) * radius;
    return [center + Math.cos(angle) * distance, center + Math.sin(angle) * distance] as const;
  };
  const outline = (values: Record<string, number>) =>
    axes.map((axis, index) => point(index, values[axis.key] ?? 0).map((place) => place.toFixed(1)).join(",")).join(" ");
  const ring = (value: number) => axes.map((_, index) => point(index, value).map((place) => place.toFixed(1)).join(",")).join(" ");
  return (
    <svg
      // The names left and right of the web need more room than those above and below.
      viewBox={`-16 0 ${size + 32} ${size}`}
      className="mx-auto block w-full max-w-[19rem] overflow-visible"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: max }, (_, index) => (
        <polygon key={index} points={ring(index + 1)} fill="none" stroke={GRID} />
      ))}
      {axes.map((axis, index) => {
        const [x, y] = point(index, max);
        return <line key={axis.key} x1={center} y1={center} x2={x} y2={y} stroke={GRID} />;
      })}
      {shapes.map((shape) =>
        shape.low ? (
          <path
            key={shape.id}
            fillRule="evenodd"
            d={`M${outline(shape.values).replace(/ /g, "L")}Z M${outline(shape.low).replace(/ /g, "L")}Z`}
            fill={shape.color}
            fillOpacity={0.28}
          />
        ) : (
          <g key={shape.id}>
            <polygon points={outline(shape.values)} fill={shape.color} fillOpacity={0.1} stroke={shape.color} strokeWidth={2} strokeLinejoin="round" />
            {axes.map((axis, index) => {
              const [x, y] = point(index, shape.values[axis.key] ?? 0);
              return <circle key={axis.key} cx={x} cy={y} r={4} fill={shape.color} stroke={SURFACE} strokeWidth={2} />;
            })}
          </g>
        ),
      )}
      {axes.map((axis, index) => {
        const angle = (index / axes.length) * Math.PI * 2 - Math.PI / 2;
        const x = center + Math.cos(angle) * (radius + 12);
        const y = center + Math.sin(angle) * (radius + 14);
        return (
          <text
            key={axis.key}
            x={x}
            y={y + 3}
            fontSize={10}
            fill={INK}
            textAnchor={Math.cos(angle) > 0.3 ? "start" : Math.cos(angle) < -0.3 ? "end" : "middle"}
          >
            {axis.label}
          </text>
        );
      })}
    </svg>
  );
}
