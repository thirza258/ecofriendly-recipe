/** A pair checked for color blindness and for contrast on the dark panels. */
export const SERIES_COLORS = { first: "#d68a27", second: "#1f9d9a" } as const;

/** Three to five round numbers that cover the data. */
export function niceTicks(low: number, high: number): number[] {
  if (!(high > low)) return [low, low + 1];
  const rough = (high - low) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough) ?? rough;
  const ticks: number[] = [];
  for (let tick = Math.floor(low / step) * step; tick < high + step; tick += step) {
    ticks.push(Number(tick.toFixed(6)));
    if (tick >= high) break;
  }
  return ticks;
}
