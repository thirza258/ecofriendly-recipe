import { useMemo } from "react";
import { withOverrides, defaultParams, type ThemeId } from "../../domain/configuration/paramRegistry";
import type { ScenarioDefinition } from "../../domain/configuration/configTypes";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { roomParts } from "../../sprites/roomThemes";
import { RoomBackdrop } from "../dining/RoomBackdrop";

const roomOf = (theme: ThemeId) => roomParts(withOverrides(defaultParams(), { visuals: { theme } }).visuals);

/** A small picture of the scenario's room with its badge. Decorative. */
export function ScenarioThumbnail({ thumbnail, className = "h-24" }: { thumbnail: ScenarioDefinition["thumbnail"]; className?: string }) {
  const parts = useMemo(() => roomOf(thumbnail.theme), [thumbnail.theme]);
  return (
    <div className={`relative overflow-hidden border-2 border-black/60 ${className}`} aria-hidden="true">
      <div className="absolute left-0 top-0 h-[200%] w-[200%] origin-top-left scale-50">
        <RoomBackdrop phase="evening" parts={parts} />
      </div>
      <span
        className="absolute bottom-1.5 left-1.5 flex h-9 w-9 items-center justify-center border-2 border-black/70 bg-[#1b1226]"
        style={{ color: thumbnail.accent }}
      >
        <PixelIcon name={thumbnail.icon as IconName} size={18} />
      </span>
      <span className="absolute inset-x-0 bottom-0 h-1" style={{ background: thumbnail.accent }} />
    </div>
  );
}
