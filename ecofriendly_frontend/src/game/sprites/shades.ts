/** Darker and lighter variants of one color, so a drawing only has to name the base. */

const channels = (hex: string) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

export function mix(hex: string, other: string, share: number): string {
  const [from, to] = [channels(hex), channels(other)];
  return `#${from.map((value, index) => Math.round(value + (to[index] - value) * share).toString(16).padStart(2, "0")).join("")}`;
}

/** Shadows lean toward violet, like the evening light of the dining room. */
export const darker = (hex: string, share = 0.24) => mix(hex, "#1c1030", share);
/** Highlights lean toward warm lamp light. */
export const lighter = (hex: string, share = 0.24) => mix(hex, "#fff3d8", share);
