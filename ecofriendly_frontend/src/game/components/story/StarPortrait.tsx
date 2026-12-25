import { useEffect, useState } from "react";
import type { StarKey, StoryMood } from "../../domain/types";
import { PORTRAIT_HEIGHT, PORTRAIT_WIDTH, portraitPaths } from "../../sprites/portraits";
import { STAR_LOOKS } from "../../sprites/stars";

/** A star guest from the waist up. Blinks now and then, unless the player wants less motion. */
export function StarPortrait({
  star,
  mood,
  talking,
  still,
  mirrored = false,
  alt,
}: {
  star: StarKey;
  mood: StoryMood;
  /** The mouth is open. */
  talking: boolean;
  still: boolean;
  /** Looks the other way, for the guest on the right. */
  mirrored?: boolean;
  alt: string;
}) {
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (still) return;
    const timer = window.setTimeout(() => setBlink(!blink), blink ? 130 : 2600);
    return () => window.clearTimeout(timer);
  }, [blink, still]);

  return (
    <svg
      viewBox={`0 0 ${PORTRAIT_WIDTH} ${PORTRAIT_HEIGHT}`}
      className="block h-full max-h-full min-h-0 w-auto max-w-full"
      preserveAspectRatio="xMidYMax meet"
      style={mirrored ? { transform: "scaleX(-1)" } : undefined}
      shapeRendering="crispEdges"
      role="img"
      aria-label={alt}
    >
      {portraitPaths(star, STAR_LOOKS[star], mood, talking, blink && !still).map(({ color, path }) => (
        <path key={color} d={path} fill={color} />
      ))}
    </svg>
  );
}
