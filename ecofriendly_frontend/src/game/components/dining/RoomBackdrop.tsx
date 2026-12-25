import type { CSSProperties } from "react";
import type { WeatherDefinition } from "../../domain/types";
import { PixelIcon } from "../../sprites/icons";
import type { PlantStyle, RoomParts, WindowStyle } from "../../sprites/roomThemes";
import { t } from "../../i18n";

export type DayPhase = "morning" | "afternoon" | "evening" | "night";
export type SceneEffect = WeatherDefinition["effect"];

const SKY: Record<DayPhase, string> = {
  morning: "linear-gradient(180deg, #8fb9cf 0%, #f4c788 85%)",
  afternoon: "linear-gradient(180deg, #7ec8d8 0%, #c9e0c0 80%)",
  evening: "linear-gradient(180deg, #6f527d 0%, #f09b68 85%)",
  night: "linear-gradient(180deg, #121329 0%, #31315a 80%)",
};

function Window({
  phase,
  style,
  weather,
}: {
  phase: DayPhase;
  style: WindowStyle;
  weather: WeatherDefinition | null;
}) {
  const bars =
    style.bars === "slats"
      ? `repeating-linear-gradient(90deg, ${style.frame} 0 2px, transparent 2px 25%), linear-gradient(0deg, transparent 49%, ${style.frame} 49% 51%, transparent 51%)`
      : undefined;
  const overcast = weather?.effect === "rain" || weather?.effect === "snow" || weather?.effect === "dim";
  return (
    <div
      className="absolute right-[5%] top-1.5 h-[64%] w-[22%] max-w-[7.5rem] min-w-[4rem] overflow-hidden border-2"
      style={{ background: SKY[phase], borderColor: style.frame, boxShadow: "inset 0 0 0 3px rgba(0,0,0,0.12)" }}
      aria-hidden
    >
      {phase === "night" ? (
        <>
          <span className="absolute left-[20%] top-[18%] h-[2px] w-[2px] bg-cream-100" />
          <span className="absolute left-[65%] top-[32%] h-[1px] w-[1px] bg-cream-100" />
          <span className="absolute left-[42%] top-[62%] h-[2px] w-[2px] bg-cream-100/80" />
          <span className="absolute right-[18%] top-[12%] h-2 w-2 rounded-full bg-[#f5eac0] shadow-[0_0_8px_#f5eac0]" />
        </>
      ) : (
        <span className="absolute left-[15%] top-[20%] h-[3px] w-[35%] bg-white/25" />
      )}
      <div
        className="absolute bottom-0 left-0 h-[30%] w-full opacity-55"
        style={{ background: style.ground }}
      />
      {weather && (
        <div
          className="absolute inset-0"
          style={{ background: overcast ? "rgba(70,78,96,0.42)" : `${weather.accent}22` }}
        >
          <Falling effect={weather.effect} count={8} />
        </div>
      )}
      {bars ? (
        <div className="absolute inset-0" style={{ background: bars }} />
      ) : (
        <>
          {style.bars === "cross" && (
            <div
              className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 opacity-80"
              style={{ background: style.frame }}
            />
          )}
          <div
            className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 opacity-80"
            style={{ background: style.frame }}
          />
        </>
      )}
    </div>
  );
}

/** Rain or snow. Purely decorative, and still under reduced motion. */
export function Falling({ effect, count }: { effect: SceneEffect; count: number }) {
  if (effect !== "rain" && effect !== "snow") return null;
  const snow = effect === "snow";
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={snow ? "absolute top-0 h-[2px] w-[2px] bg-white" : "absolute top-0 h-3 w-px bg-[#a5e6e0]"}
          style={{
            left: `${(index * 37) % 100}%`,
            animation: `rain ${(snow ? 3.4 : 0.8) + (index % 5) * (snow ? 0.6 : 0.18)}s linear ${index * 0.09}s infinite`,
          }}
        />
      ))}
    </>
  );
}

function Plant({ style }: { style: PlantStyle }) {
  const block = (className: string, background: string, key: number) => (
    <div key={key} className={`absolute ${className}`} style={{ background }} />
  );
  const { pot, leaf, light } = style;
  const leaves: Record<PlantStyle["kind"], Array<[string, string]>> = {
    bush: [
      ["bottom-2 left-1/2 h-4 w-4 -translate-x-1/2", leaf],
      ["bottom-2 left-0 h-3 w-3", light],
      ["bottom-2 right-0 h-3 w-3", light],
    ],
    palm: [
      ["bottom-2 left-1/2 h-4 w-[3px] -translate-x-1/2", "#8a5b38"],
      ["bottom-5 left-0 h-[3px] w-3", light],
      ["bottom-5 right-0 h-[3px] w-3", light],
      ["bottom-[1.4rem] left-1 h-[3px] w-4", leaf],
      ["bottom-3.5 -left-0.5 h-1.5 w-[3px]", leaf],
      ["bottom-3.5 -right-0.5 h-1.5 w-[3px]", leaf],
    ],
    bonsai: [
      ["bottom-2 left-[45%] h-3 w-[3px]", "#5e3f29"],
      ["bottom-4 left-0.5 h-1.5 w-3.5", leaf],
      ["bottom-[1.35rem] left-2 h-1.5 w-3", light],
      ["bottom-3 right-0 h-1 w-2", light],
    ],
    herbs: [
      ["bottom-2 left-1 h-2.5 w-[3px]", leaf],
      ["bottom-2 left-2 h-4 w-[3px]", light],
      ["bottom-2 left-3 h-3 w-[3px]", leaf],
      ["bottom-2 left-4 h-3.5 w-[3px]", light],
    ],
    vines: [
      ["bottom-2 left-0.5 h-2 w-5", leaf],
      ["bottom-3.5 left-1.5 h-2 w-3", light],
      ["bottom-0.5 left-0 h-2.5 w-[3px]", light],
      ["bottom-0 right-0 h-3 w-[3px]", leaf],
    ],
  };
  return (
    <div className="absolute bottom-[3%] left-[2%] h-6 w-6 opacity-80">
      <div
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 ${style.kind === "bonsai" ? "h-2 w-4" : "h-3 w-3"}`}
        style={{ background: pot }}
      />
      {leaves[style.kind].map(([className, background], index) => block(className, background, index))}
    </div>
  );
}

function Lamps({ style }: { style: RoomParts["lighting"] }) {
  if (style.kind === "tubes") {
    return (
      <>
        {[12, 44, 76].map((left) => (
          <span
            key={left}
            className="absolute top-[9%] h-[3px] w-[14%]"
            style={{ left: `${left}%`, background: style.color, boxShadow: `0 0 12px 2px ${style.glow}` }}
          />
        ))}
      </>
    );
  }
  const lantern = style.kind === "lanterns";
  return (
    <>
      {[16, 52, 90].map((left, index) => (
        <span
          key={left}
          className={`absolute top-[18%] ${lantern ? "h-3 w-2.5 border border-black/40" : "h-2 w-2 rounded-full"}`}
          style={{
            left: `${left}%`,
            background: style.color,
            boxShadow: `0 0 16px 6px ${style.glow}24`,
            animationDelay: `${index * 0.5}s`,
          }}
        />
      ))}
      {[8, 34, 64, 88].map((left, index) => (
        <span
          key={left}
          className="anim-flicker absolute top-0 h-1 w-1 rounded-full opacity-85"
          style={{
            left: `${left}%`,
            background: style.color,
            boxShadow: `0 0 7px ${style.glow}`,
            animationDelay: `${index * 0.37}s`,
          }}
        />
      ))}
    </>
  );
}

const MOOD: Record<DayPhase, string> = {
  morning: "linear-gradient(180deg, rgba(255,225,170,0.04), transparent 60%)",
  afternoon: "linear-gradient(180deg, rgba(255,225,170,0.04), transparent 60%)",
  evening: "linear-gradient(180deg, rgba(255,150,80,0.08), transparent 60%)",
  night: "linear-gradient(180deg, rgba(32,30,90,0.17), transparent 65%)",
};

const EFFECT_TINT: Partial<Record<SceneEffect, string>> = {
  glow: "radial-gradient(ellipse at 70% 0%, rgba(255,214,120,0.2), transparent 60%)",
  dim: "linear-gradient(180deg, rgba(20,18,38,0.3), rgba(20,18,38,0.12))",
};

/** Walls, floor, window, and furniture behind the seats. */
export function RoomBackdrop({
  phase,
  parts,
  weather = null,
  effect,
}: {
  phase: DayPhase;
  parts: RoomParts;
  /** Drawn in the window. Null when weather is off or hidden. */
  weather?: WeatherDefinition | null;
  /** Atmosphere of the running event. */
  effect?: SceneEffect;
}) {
  const { walls, floors, decorations, kitchen, counter } = parts;
  const wall: CSSProperties = {
    backgroundColor: walls.color,
    backgroundImage: walls.image,
    backgroundSize: walls.size,
    borderColor: walls.trim,
  };
  const tint = EFFECT_TINT[effect ?? "none"] ?? (weather ? EFFECT_TINT[weather.effect] : undefined);
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[34%] border-b-4" style={wall}>
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ background: walls.ceiling, boxShadow: "0 2px 0 rgba(0,0,0,0.25)" }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[30%] border-t-2"
          style={{
            borderColor: counter.edge,
            background: `repeating-linear-gradient(90deg,rgba(255,255,255,0.035) 0px,rgba(255,255,255,0.035) 1px,transparent 1px,transparent 22px), ${counter.color}`,
          }}
        >
          <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: counter.highlight }} />
          <div className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: counter.base }} />
        </div>
        <div
          className="absolute left-[3%] top-[16%] flex h-[54%] w-[10%] min-w-[2.3rem] flex-col items-center justify-center border-2 shadow-[inset_0_0_0_2px_rgba(0,0,0,0.18)]"
          style={{ background: kitchen.background, borderColor: kitchen.border, color: kitchen.text }}
        >
          <PixelIcon name="pot" size={11} />
          <span className="mt-0.5 font-arcade text-[0.28rem] opacity-75">{t("KITCHEN")}</span>
          <span
            className="absolute -top-1 right-1 h-1 w-1 opacity-80"
            style={{ background: parts.lighting.color, boxShadow: `0 0 7px ${parts.lighting.glow}` }}
          />
        </div>
        <Window phase={phase} style={parts.windows} weather={weather} />
        <div
          className="absolute left-[25%] top-[17%] h-[40%] w-[11%] min-w-[2.2rem] border-2 bg-[#2f2030] shadow-[inset_0_0_0_2px_rgba(0,0,0,0.2)]"
          style={{ borderColor: decorations.frame }}
        >
          <div className="absolute inset-1 opacity-60" style={{ background: decorations.picture }} />
          <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_3px,rgba(0,0,0,0.22)_3px,rgba(0,0,0,0.22)_5px)]" />
        </div>
        <div
          className="absolute left-[43%] top-[19%] h-[37%] w-[9%] min-w-[2rem] border-2 shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)]"
          style={{ borderColor: decorations.frame, background: decorations.board }}
        >
          <div className="absolute bottom-0 left-[15%] h-[55%] w-[12%]" style={{ background: decorations.items[0] }} />
          <div className="absolute bottom-0 left-[40%] h-[70%] w-[16%]" style={{ background: decorations.items[1] }} />
          <div className="absolute bottom-0 right-[10%] h-[45%] w-[14%]" style={{ background: decorations.items[2] }} />
          <div
            className="absolute left-0 top-1/2 h-[2px] w-full opacity-60"
            style={{ background: decorations.frame }}
          />
        </div>
        <Lamps style={parts.lighting} />
        <div className="absolute inset-x-0 top-0 h-[1px] bg-[#3a2a1b]/70" />
      </div>

      <div
        className="absolute inset-x-0 bottom-0 top-[34%]"
        style={{
          backgroundColor: floors.color,
          backgroundImage: floors.image,
          backgroundSize: floors.size,
          backgroundPosition: floors.position,
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-[31%] z-[1] h-2 opacity-40"
        style={{ background: walls.trim }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_15%,transparent_25%,rgba(0,0,0,0.32)_100%)]" />
      <div className="pointer-events-none absolute inset-0" style={{ background: MOOD[phase] }} />
      {tint && <div className="pointer-events-none absolute inset-0" style={{ background: tint }} />}
      <Plant style={parts.plants} />
    </>
  );
}
