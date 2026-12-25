import { memo, type ReactNode } from "react";

/**
 * The pixels of a drawing as SVG rectangles, neighbors of one color in one piece.
 *
 * The kitchen draws itself again with every tick of the clock, but its drawings
 * stay the same. As long as they do, React skips this part.
 */
export const Pixels = memo(function Pixels({
  rows,
  palette,
}: {
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
}) {
  const rects: ReactNode[] = [];
  rows.forEach((row, y) => {
    let end = 0;
    for (let x = 0; x < row.length; x = end) {
      end = x + 1;
      while (row[end] === row[x]) end++;
      const color = row[x] === "." ? undefined : palette[row[x]];
      if (color) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={color} />);
    }
  });
  return <>{rects}</>;
});
