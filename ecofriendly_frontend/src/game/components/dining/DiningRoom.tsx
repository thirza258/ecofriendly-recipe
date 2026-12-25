import { useMemo } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useGameStore } from "../../stores/gameStore";
import { formatCoins, timeOfDayLabel } from "../../domain/config";
import { seatCapacity } from "../../domain/upgrades";
import { hidesCraving } from "../../domain/service";
import { GRADE_COLORS, GRADE_LABELS } from "../../domain/flavorEngine";
import { targetFocusFlavors } from "../../domain/orders";
import type { CustomerVisit } from "../../domain/types";
import { CustomerSprite } from "../../sprites/sprites";
import { FlavorIcon } from "../../sprites/food";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { TargetFlavorChips } from "../ui/FlavorUI";
import { GuestWish } from "../ui/GuestWish";
import { currentWeather } from "../../domain/world";
import { roomParts, type RoomParts } from "../../sprites/roomThemes";
import { Falling, RoomBackdrop } from "./RoomBackdrop";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

function PatienceBar({ customer }: { customer: CustomerVisit }) {
  const ratio = Math.max(0, Math.min(1, customer.patience / customer.maxPatience));
  const color = ratio > 0.6 ? "#8fbf7f" : ratio > 0.3 ? "#ffc857" : "#e4574f";
  return (
    <div className="w-full" title={t("{seconds} seconds of patience left", { seconds: Math.ceil(customer.patience) })}>
      <div className="patience-track">
        <div
          className="patience-fill"
          style={{
            width: `${ratio * 100}%`,
            background: color,
            animation: ratio <= 0.3 ? "pulse-soft 1s ease-in-out infinite" : undefined,
          }}
        />
      </div>
    </div>
  );
}

export function Seat({
  seatIndex,
  customer,
  selected,
  slotStatus,
  parts,
  onSelect,
}: {
  seatIndex: number;
  customer: CustomerVisit | null;
  selected: boolean;
  slotStatus: "assembling" | "cooking" | "ready" | null;
  parts: RoomParts;
  onSelect: (id: string) => void;
}) {
  const rules = useRules();
  const { tables, chairs } = parts;
  if (!customer) {
    return (
      <div
        className="group relative flex min-h-[3.8rem] flex-col items-center justify-center overflow-hidden border border-black/35 text-center shadow-[inset_0_-8px_0_rgba(0,0,0,0.14)]"
        style={{ borderRadius: 2, background: tables.tileEmpty }}
        aria-label={t("Empty seat {number}", { number: seatIndex + 1 })}
      >
        <div
          className="absolute inset-x-1.5 top-1 h-2 border border-black/30 opacity-60"
          style={{ background: chairs.back }}
        />
        <div className="absolute inset-x-3 top-2 h-1 opacity-50" style={{ background: chairs.shade }} />
        <span
          className="relative z-10 mb-4 mt-1 opacity-35 transition group-hover:opacity-65"
          style={{ color: chairs.icon }}
        >
          <PixelIcon name="seat" size={22} />
        </span>
        <span className="absolute bottom-[1.45rem] text-[0.5rem] uppercase tracking-[0.14em] text-cream-200/35">
          {t("open seat")}
        </span>
        <div
          className="absolute inset-x-1 bottom-1 h-4 border border-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_0_rgba(0,0,0,0.25)]"
          style={{ background: tables.top }}
        />
        <span className="absolute bottom-[0.7rem] left-[38%] h-1.5 w-4 -translate-x-1/2 rounded-full border border-[#b6a383]/50 bg-[#e8dcc0]/70 shadow-[inset_0_-1px_0_rgba(0,0,0,0.2)]" />
        <span className="absolute bottom-[0.62rem] left-[38%] h-0.5 w-3 -translate-x-1/2 bg-[#cbb894]/40" />
        <span className="absolute bottom-[0.55rem] right-[18%] h-2 w-[2px] bg-[#e8d4ae]/45" />
        <span className="absolute bottom-[0.98rem] right-[18%] h-1 w-1 bg-ember-300/90 shadow-[0_0_7px_#ffb347]" />
        <span className="absolute right-1 top-1 font-arcade text-[0.32rem] text-cream-200/25">
          {String(seatIndex + 1).padStart(2, "0")}
        </span>
      </div>
    );
  }

  const archetype = rules.customerById[customer.archetypeId];
  if (!archetype) return null;
  const waiting = customer.state === "waiting";
  const lowPatience = waiting && customer.patience / customer.maxPatience <= 0.3;
  const focus = hidesCraving(archetype, rules)
    ? []
    : targetFocusFlavors(customer.target, 0.8)
        .filter((flavor) => rules.visibleFlavors.includes(flavor))
        .slice(0, 2);
  const reactionColor =
    customer.reactionGrade && customer.reactionGrade !== "terrible"
      ? GRADE_COLORS[customer.reactionGrade]
      : "#e4574f";

  return (
    <button
      type="button"
      onClick={() => onSelect(customer.id)}
      title={waiting ? customer.riddle.text : customer.reaction ?? customer.riddle.text}
      aria-label={t("{name}, {title}. {message}", {
        name: archetype.name,
        title: archetype.title,
        message: waiting ? customer.riddle.text : customer.reaction ?? t("Eating."),
      })}
      aria-pressed={selected}
      className={`group relative flex min-h-[3.8rem] flex-col items-stretch overflow-hidden border p-1 text-left outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ember-400 ${
        selected
          ? "z-10 -translate-y-0.5 border-ember-400 shadow-[0_0_0_1px_#ffc85755,0_6px_0_rgba(0,0,0,0.35)]"
          : "border-black/45 hover:-translate-y-0.5 hover:border-white/25"
      }`}
      style={{ borderRadius: 2, background: selected ? tables.tileActive : tables.tile }}
      data-seat={seatIndex}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.06), transparent 35%), linear-gradient(0deg, rgba(0,0,0,0.24), transparent 45%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-1 top-1 h-1.5 opacity-50"
        style={{ background: chairs.back }}
      />
      <div
        className="pointer-events-none absolute inset-x-1.5 bottom-1.5 h-3 border-t shadow-[inset_0_-2px_0_rgba(0,0,0,0.15)]"
        style={{ background: tables.strip, borderColor: tables.edge }}
      />

      <div className="relative z-10 flex min-w-0 items-start gap-1">
        <div
          className={`min-w-0 flex-1 overflow-hidden border px-1 py-0.5 ${
            waiting
              ? lowPatience
                ? "border-tomato-400/50 bg-[#5d2421]/90 text-[#ffd7d2]"
                : "border-black/40 bg-[#f6e7c8]/95 text-[#2a1a1d]"
              : "border-black/40 bg-[#291d32]/95 text-cream-100"
          }`}
          style={{ borderRadius: 2, boxShadow: "0 2px 0 rgba(0,0,0,0.25)" }}
        >
          {waiting ? (
            <>
              <div className="flex items-center gap-1">
                {lowPatience ? (
                  <span className="flex items-center gap-0.5 text-[0.52rem] font-bold uppercase">
                    <PixelIcon name="clock" size={7} />
                    {t("Hurry")}
                  </span>
                ) : (
                  focus.map((flavor) => (
                    <span
                      key={flavor}
                      className="flex min-w-0 items-center gap-0.5 text-[0.53rem] font-bold uppercase leading-none"
                      style={{ color: rules.flavors[flavor].dark }}
                    >
                      <FlavorIcon flavor={flavor} size={7} />
                      <span className="truncate">{rules.flavors[flavor].label}</span>
                    </span>
                  ))
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[0.46rem] leading-none text-[#2a1a1d]/55">
                <PixelIcon name="right" size={5} />
                <span className="truncate font-semibold">{t("hear the craving")}</span>
              </div>
            </>
          ) : (
            <div className="line-clamp-2 text-[0.48rem] leading-tight">
              {customer.reaction ?? "…"}
            </div>
          )}
        </div>
        <div className="flex flex-none flex-col items-center gap-0.5">
          {customer.returning && (
            <span title={t("Returning customer")} className="text-tomato-400">
              <PixelIcon name="heart" size={7} />
            </span>
          )}
          {archetype.special && (
            <span title={archetype.title} className="text-ember-400">
              <PixelIcon name="star" size={7} />
            </span>
          )}
          {slotStatus === "ready" && (
            <span title={t("Dish ready to serve")} className="text-sage-300 anim-pulse-soft">
              <PixelIcon name="bell" size={8} />
            </span>
          )}
          {slotStatus === "cooking" && (
            <span title={t("Cooking")} className="text-ember-400">
              <PixelIcon name="pot" size={8} />
            </span>
          )}
          {slotStatus === "assembling" && (
            <span title={t("Order in progress")} className="text-cream-300/60">
              <PixelIcon name="station" size={8} />
            </span>
          )}
        </div>
      </div>

      <div className="relative z-10 flex flex-1 items-end justify-center">
        <div
          className="absolute bottom-3 h-4 w-12 border-2 border-black/50 opacity-35"
          style={{ background: chairs.shade }}
        />
        <div className="anim-walk-in relative" key={customer.id}>
          <CustomerSprite
            variant={archetype.sprite}
            outfit={archetype.outfit}
            drawing={archetype.drawing}
            size={38}
            alt={`${archetype.name}, ${archetype.title}`}
            className={`drop-shadow-[0_3px_0_rgba(0,0,0,0.4)] ${
              waiting ? "anim-bob" : "anim-bob-slow"
            } ${customer.mood === "sad" ? "opacity-90" : ""}`}
            style={{ animationDelay: `${(seatIndex % 4) * 0.17}s` }}
          />
        </div>
      </div>

      <div className="relative z-10 mt-auto flex items-center gap-1 border-t border-white/5 pt-0.5">
        <span className="min-w-0 flex-1 truncate text-[0.62rem] font-bold leading-tight text-cream-100">
          {archetype.name}
        </span>
        {!waiting && customer.reactionGrade ? (
          <span
            className="truncate text-[0.5rem] font-bold uppercase"
            style={{ color: reactionColor }}
          >
            {GRADE_LABELS[customer.reactionGrade]}
          </span>
        ) : (
          <span className="flex-none text-[0.5rem] tabular-nums text-cream-200/60">
            {t("{seconds}s", { seconds: Math.ceil(customer.patience) })}
          </span>
        )}
      </div>
      {waiting && <PatienceBar customer={customer} />}
      {selected && (
        <span className="pointer-events-none absolute inset-0 border border-ember-400/30" />
      )}
    </button>
  );
}

export function DiningRoom() {
  const progress = useGameStore((state) => state.progress);
  const selectCustomer = useGameStore((state) => state.selectCustomer);
  const selectSlot = useGameStore((state) => state.selectSlot);
  const takeOrder = useGameStore((state) => state.takeOrder);
  const rules = useRules();

  const capacity = progress ? seatCapacity(progress, rules) : 8;
  const seats = useMemo(() => Array.from({ length: capacity }, (_, index) => index), [capacity]);
  const parts = useMemo(() => roomParts(rules.params.visuals), [rules]);
  const narrow = useMediaQuery("(max-width: 639px)");
  if (!progress) return null;
  const phase = timeOfDayLabel(progress.timeMinute).phase;
  const selected = progress.customers.find(
    (customer) => customer.id === progress.selectedCustomerId,
  );
  const selectedArchetype = selected ? rules.customerById[selected.archetypeId] : null;
  const selectedSlot = selected
    ? progress.slots.find((slot) => slot.visitId === selected.id)
    : null;
  const occupancy = progress.customers.length;
  const columns = narrow
    ? capacity <= 8
      ? 2
      : 3
    : capacity <= 8
      ? 4
      : capacity <= 10
        ? 5
        : capacity <= 18
          ? 6
          : 8;
  const rows = Math.ceil(capacity / columns);
  const freeStations = progress.slots.filter((slot) => slot.visitId === null).length;

  const selectedWaiting = selected?.state === "waiting";
  const canTakeOrder = selectedWaiting && !selectedSlot && freeStations > 0;
  const noStation = selectedWaiting && !selectedSlot && freeStations === 0;
  const weather = rules.params.weather.visible ? currentWeather(progress, rules) : null;
  const raining = progress.event?.icon === "rain" || progress.event?.effect === "rain";

  return (
    <section className="pane dining-pane h-full" aria-label={t("Dining room")}>
      <header className="pane-header">
        <span className="text-ember-400">
          <PixelIcon name="people" size={13} />
        </span>
        <h2 className="pane-title">{t("Dining Room")}</h2>
        <span className="ml-auto flex items-center gap-2 text-[0.6rem] text-cream-300/55">
          <span className="inline-flex items-center gap-1">
            <PixelIcon name="seat" size={9} />
            {occupancy}/{capacity}
          </span>
          <span className="inline-flex items-center gap-1">
            <PixelIcon
              name={phase === "night" || phase === "evening" ? "moon" : "sun"}
              size={9}
              className={
                phase === "night" || phase === "evening"
                  ? "text-tide-300"
                  : "text-ember-400"
              }
            />
            {timeOfDayLabel(progress.timeMinute).label}
          </span>
          {progress.event && (
            <span
              className="hidden items-center gap-1 sm:inline-flex"
              style={{ color: progress.event.accent }}
              title={`${rules.text(progress.event.title)}: ${rules.text(progress.event.hint)}`}
            >
              <PixelIcon name={progress.event.icon} size={9} />
              <span className="max-w-[7rem] truncate">{rules.text(progress.event.title)}</span>
            </span>
          )}
        </span>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-[9.5rem] flex-1 overflow-hidden">
          <RoomBackdrop
            phase={phase}
            parts={parts}
            weather={weather}
            effect={progress.event?.effect}
          />
          {(raining || progress.event?.effect === "snow") && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-45">
              <Falling effect={raining ? "rain" : "snow"} count={18} />
            </div>
          )}

          <div className="custom-scroll absolute inset-x-0 bottom-0 top-[29%] z-10 overflow-y-auto p-1.5">
            <div
              className="grid h-full w-full gap-1"
              style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              }}
            >
              {seats.map((seatIndex) => {
                const customer =
                  progress.customers.find((entry) => entry.seatIndex === seatIndex) ?? null;
                const slot = customer
                  ? progress.slots.find((entry) => entry.visitId === customer.id)
                  : null;
                return (
                  <Seat
                    key={seatIndex}
                    seatIndex={seatIndex}
                    customer={customer}
                    selected={customer?.id === selected?.id}
                    slotStatus={slot?.phase ?? null}
                    parts={parts}
                    onSelect={selectCustomer}
                  />
                );
              })}
            </div>
          </div>

          {occupancy === 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="anim-pop max-w-[15rem] border border-black/50 bg-[#1d1428]/88 px-3 py-2 text-center shadow-[0_3px_0_rgba(0,0,0,0.35)] backdrop-blur-sm">
                <div className="text-cream-100/85">{t("The dining room is quiet.")}</div>
                <div className="mt-1 text-[0.65rem] leading-snug text-cream-300/55">
                  {t("Set out your ingredients and wait for the first craving to walk through the door.")}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="relative flex-none border-t-2 border-black/60 bg-[#1d1428]/95 px-2 py-1.5">
          {selected && selectedArchetype ? (
            <div className="anim-slide-up">
              <div className="flex items-start gap-2">
                <div className="relative mt-0.5 flex h-10 w-10 flex-none items-center justify-center border border-black/50 bg-black/25">
                  <CustomerSprite
                    variant={selectedArchetype.sprite}
                    outfit={selectedArchetype.outfit}
                    drawing={selectedArchetype.drawing}
                    size={29}
                    alt={selectedArchetype.name}
                  />
                  {selected.returning && (
                    <span className="absolute -right-1 -top-1 text-tomato-400">
                      <PixelIcon name="heart" size={8} />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[0.82rem] font-bold leading-tight text-cream-100">
                      {selectedArchetype.name}
                    </span>
                    <span className="text-[0.58rem] uppercase tracking-wide text-cream-300/45">
                      {selectedArchetype.title}
                    </span>
                    {selected.returning && (
                      <span className="pixel-chip py-0 text-[0.52rem] text-tomato-400">
                        {t("Regular")}
                      </span>
                    )}
                    {selectedArchetype.special && (
                      <span className="pixel-chip py-0 text-[0.52rem] text-ember-400">
                        {t("Special")}
                      </span>
                    )}
                  </div>
                  {selectedWaiting ? (
                    <>
                      <p className="mt-0.5 line-clamp-2 text-[0.72rem] leading-snug text-cream-200/85">
                        “{selected.riddle.text}”
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {hidesCraving(selectedArchetype, rules) ? (
                          <span className="text-[0.58rem] italic text-plum-300">
                            {t("Craving hidden")}
                          </span>
                        ) : (
                          <TargetFlavorChips target={selected.target} limit={3} size={9} />
                        )}
                        <GuestWish customer={selected} />
                        <span className="inline-flex items-center gap-1 text-[0.58rem] text-cream-300/50">
                          <PixelIcon name="clock" size={8} />
                          {t("{seconds}s patience", { seconds: Math.ceil(selected.patience) })}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="mt-0.5">
                      <p className="line-clamp-2 text-[0.72rem] leading-snug text-cream-200/85">
                        “{selected.reaction ?? "…"}”
                      </p>
                      {selected.reactionGrade && (
                        <span
                          className="mt-0.5 inline-block text-[0.58rem] font-bold uppercase"
                          style={{ color: GRADE_COLORS[selected.reactionGrade] }}
                        >
                          {GRADE_LABELS[selected.reactionGrade]}
                        </span>
                      )}
                    </div>
                  )}
                  {selected.relationshipNote && selectedWaiting && (
                    <p className="mt-0.5 truncate text-[0.58rem] italic text-cream-300/40">
                      {selected.relationshipNote}
                    </p>
                  )}
                </div>
                <div className="flex flex-none flex-col items-stretch gap-1">
                  {selectedWaiting && (
                    selectedSlot ? (
                      <button
                        type="button"
                        onClick={() => selectSlot(selectedSlot.id)}
                        className="pixel-btn pixel-btn-tide pixel-btn-sm"
                      >
                        <PixelIcon name="station" size={10} />
                        {selectedSlot.phase === "ready"
                          ? t("Serve now")
                          : selectedSlot.phase === "cooking"
                            ? t("Cooking…")
                            : t("Go to pot")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canTakeOrder}
                        onClick={() => takeOrder(selected.id)}
                        className="pixel-btn pixel-btn-primary pixel-btn-sm"
                        title={noStation ? t("All cooking stations are busy") : undefined}
                      >
                        <PixelIcon name="pot" size={10} />
                        {t("Cook order")}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => selectCustomer(null)}
                    className="pixel-btn pixel-btn-ghost pixel-btn-xs"
                  >
                    {t("Dismiss")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[3.4rem] items-center gap-2">
              <div className="flex h-9 w-9 flex-none items-center justify-center border border-black/40 bg-black/20 text-ember-400">
                <PixelIcon name="user" size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-[0.76rem] font-bold text-cream-100/85">
                  {t("Listen to the craving")}
                </p>
                <p className="text-[0.63rem] leading-snug text-cream-300/50">
                  {t("Click a guest to read their full flavor riddle, then craft the dish that answers it.")}
                </p>
              </div>
              <div className="ml-auto hidden flex-none items-center gap-2 text-right text-[0.58rem] text-cream-300/40 sm:flex">
                <div>
                  <div className="text-cream-300/55">
                    {t("{coins} coins", { coins: formatCoins(progress.coins) })}
                  </div>
                  <StarRating stars={progress.stars} size={8} />
                </div>
                {progress.event && (
                  <span
                    className="max-w-[7.5rem] truncate border px-1.5 py-1"
                    style={{
                      borderColor: `${progress.event.accent}33`,
                      color: progress.event.accent,
                    }}
                    title={`${rules.text(progress.event.title)}: ${rules.text(progress.event.hint)}`}
                  >
                    {rules.text(progress.event.title)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
