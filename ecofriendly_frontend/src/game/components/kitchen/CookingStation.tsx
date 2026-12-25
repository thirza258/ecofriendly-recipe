import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { cookingSeconds, hidesCraving } from "../../domain/service";
import { dishWorld } from "../../domain/world";
import {
  computeDish,
  flavorDeltaLabel,
  scoreFlavorAgainstTarget,
} from "../../domain/flavorEngine";
import { targetFocusFlavors } from "../../domain/orders";
import { notebookLevel, stationCount } from "../../domain/upgrades";
import type { CookingSlot, CustomerVisit } from "../../domain/types";
import { CustomerSprite } from "../../sprites/sprites";
import { DishIcon, IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import {
  FlavorRows,
  MatchBadge,
  TargetFlavorChips,
} from "../ui/FlavorUI";
import { GuestWish } from "../ui/GuestWish";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

function StatusPill({ slot }: { slot: CookingSlot }) {
  if (!slot.visitId) {
    return (
      <span className="border border-white/10 bg-black/20 px-1.5 py-0.5 text-[0.52rem] uppercase tracking-wide text-cream-300/40">
        {t("Open")}
      </span>
    );
  }
  const map = {
    assembling: { label: t("Prepping"), color: "#ddc597", bg: "rgba(221,197,151,0.1)" },
    cooking: { label: t("Cooking"), color: "#ffc857", bg: "rgba(255,200,87,0.12)" },
    ready: { label: t("Ready"), color: "#8fbf7f", bg: "rgba(143,191,127,0.15)" },
  }[slot.phase];
  return (
    <span
      className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[0.52rem] font-bold uppercase tracking-wide ${
        slot.phase === "ready" ? "anim-pulse-soft" : ""
      }`}
      style={{ color: map.color, borderColor: `${map.color}44`, background: map.bg }}
    >
      {slot.phase === "cooking" ? (
        <span className="anim-spin-slow inline-block h-1.5 w-1.5 border border-current border-t-transparent" />
      ) : (
        <PixelIcon
          name={slot.phase === "ready" ? "bell" : "pot"}
          size={7}
        />
      )}
      {map.label}
    </span>
  );
}

function WaitingGuestButton({
  customer,
  slotId,
}: {
  customer: CustomerVisit;
  slotId: string;
}) {
  const takeOrder = useGameStore((state) => state.takeOrder);
  const archetype = useRules().customerById[customer.archetypeId];
  if (!archetype) return null;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        takeOrder(customer.id, slotId);
      }}
      className="group flex min-w-0 items-center gap-1 border border-white/10 bg-white/[0.035] px-1.5 py-1 text-left transition hover:border-ember-400/40 hover:bg-ember-400/10"
      title={t("Take {name}'s order: {riddle}", { name: archetype.name, riddle: customer.riddle.text })}
    >
      <CustomerSprite variant={archetype.sprite} outfit={archetype.outfit} drawing={archetype.drawing} size={18} alt={archetype.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.64rem] font-bold leading-tight text-cream-100/90">
          {archetype.name}
        </span>
        <span className="block truncate text-[0.5rem] leading-tight text-cream-300/45">
          {t("{seconds}s left", { seconds: Math.ceil(customer.patience) })}
        </span>
      </span>
      <PixelIcon
        name="plus"
        size={8}
        className="flex-none text-cream-300/30 group-hover:text-ember-400"
      />
    </button>
  );
}

function EmptyStation({
  slot,
  waiting,
}: {
  slot: CookingSlot;
  waiting: CustomerVisit[];
}) {
  const selectSlot = useGameStore((state) => state.selectSlot);
  return (
    <div
      className="flex h-full min-h-[13rem] cursor-pointer flex-col p-2"
      onClick={() => selectSlot(slot.id)}
      role="presentation"
    >
      <div className="flex items-center gap-1.5">
        <span className="border border-white/10 bg-black/20 px-1 py-0.5 font-arcade text-[0.43rem] text-cream-300/45">
          {t("ST")} {slot.index + 1}
        </span>
        <StatusPill slot={slot} />
        <span className="ml-auto text-[0.58rem] text-cream-300/30">
          <PixelIcon name="station" size={9} className="inline" />
        </span>
      </div>
      <div className="my-2 flex flex-1 flex-col items-center justify-center border-2 border-dashed border-white/10 bg-black/10 px-2 py-3 text-center">
        <PixelIcon name="pot" size={22} className="text-cream-300/20" />
        <div className="mt-1 text-[0.7rem] font-bold text-cream-200/50">
          {t("Empty station")}
        </div>
        <div className="mt-0.5 max-w-[12rem] text-[0.57rem] leading-snug text-cream-300/35">
          {waiting.length > 0
            ? t("Pick a waiting guest to start a dish.")
            : t("Guests will appear here when they are ready to order.")}
        </div>
      </div>
      {waiting.length > 0 ? (
        <div className="space-y-1">
          <div className="micro-label text-cream-300/40">{t("Take an order")}</div>
          <div className="grid grid-cols-2 gap-1">
            {waiting.slice(0, 4).map((customer) => (
              <WaitingGuestButton
                key={customer.id}
                customer={customer}
                slotId={slot.id}
              />
            ))}
          </div>
          {waiting.length > 4 && (
            <div className="text-right text-[0.52rem] text-cream-300/35">
              {t("+{count} more in the dining room", { count: waiting.length - 4 })}
            </div>
          )}
        </div>
      ) : (
        <div className="text-center text-[0.55rem] text-cream-300/30">
          {t("Nothing on the pass yet.")}
        </div>
      )}
    </div>
  );
}

export function CookingSlotCard({ slot }: { slot: CookingSlot }) {
  const progress = useGameStore((state) => state.progress);
  const addIngredient = useGameStore((state) => state.addIngredient);
  const increase = useGameStore((state) => state.increaseIngredient);
  const decrease = useGameStore((state) => state.decreaseIngredient);
  const remove = useGameStore((state) => state.removeIngredient);
  const discard = useGameStore((state) => state.discardSlot);
  const startCooking = useGameStore((state) => state.startCooking);
  const serve = useGameStore((state) => state.serveDish);
  const selectSlot = useGameStore((state) => state.selectSlot);
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const [dragOver, setDragOver] = useState(false);
  const rules = useRules();

  const waiting = useMemo(
    () => progress?.customers.filter((customer) => customer.state === "waiting") ?? [],
    [progress?.customers],
  );
  const customer = progress?.customers.find((entry) => entry.id === slot.visitId);
  const archetype = customer ? rules.customerById[customer.archetypeId] : null;
  // Undefined in the official game, where nothing outside the pot matters.
  const world = progress ? dishWorld(progress, rules) : undefined;
  const calculation = useMemo(
    () =>
      computeDish(
        slot.ingredients.map((item) => ({
          ingredientId: item.ingredientId,
          quantity: item.quantity,
          freshness: item.freshness,
        })),
        rules,
        world,
      ),
    [slot.ingredients, rules, world],
  );
  const match = customer
    ? scoreFlavorAgainstTarget(calculation.flavors, customer.target, rules, archetype?.weights).score
    : 0;
  const secret = Boolean(archetype && hidesCraving(archetype, rules));
  const selected = progress?.selectedSlotId === slot.id;
  const hint =
    progress && customer && calculation.ingredientCount > 0
      ? flavorDeltaLabel(calculation, customer.target, notebookLevel(progress), rules)
      : null;
  const focus = customer ? targetFocusFlavors(customer.target, 0.8) : [];
  const quality =
    slot.phase === "ready" ? slot.quality : calculation.isValid ? calculation.quality : null;
  const progressPercent =
    slot.cookDuration > 0
      ? Math.min(100, Math.round((slot.cookElapsed / slot.cookDuration) * 100))
      : 0;

  if (!progress) return null;
  if (!slot.visitId) {
    return (
      <div className="pixel-panel-soft relative min-h-[15rem]">
        <EmptyStation slot={slot} waiting={waiting} />
      </div>
    );
  }

  const canEdit = slot.phase === "assembling";
  const cooked = slot.phase === "cooking" || slot.phase === "ready";
  const durationEstimate = cookingSeconds(progress, slot.ingredients, rules, slot.id);
  const timeLeft =
    slot.phase === "cooking"
      ? Math.max(0, Math.ceil(slot.cookDuration - slot.cookElapsed))
      : 0;

  return (
    <div
      className={`pixel-panel-soft relative flex min-h-[15rem] flex-col p-2 transition-colors ${
        selected ? "border-ember-400/60" : ""
      } ${dragOver ? "bg-ember-400/10" : ""}`}
      style={{
        boxShadow: selected
          ? "inset 0 1px 0 rgba(255,255,255,0.05), 0 0 0 1px rgba(255,200,87,0.25)"
          : undefined,
      }}
      onDragOver={(event) => {
        if (!canEdit) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        if (!canEdit) return;
        event.preventDefault();
        setDragOver(false);
        const id =
          event.dataTransfer.getData("application/x-dinnerbits-ingredient") ||
          event.dataTransfer.getData("text/plain");
        if (id) addIngredient(slot.id, id);
      }}
      onClick={() => selectSlot(slot.id)}
      role="group"
      aria-label={
        archetype
          ? t("Cooking station {number} for {name}", {
              number: slot.index + 1,
              name: archetype.name,
            })
          : t("Cooking station {number}", { number: slot.index + 1 })
      }
    >
      <div className="flex items-start gap-1.5">
        <span className="mt-0.5 border border-white/10 bg-black/20 px-1 py-0.5 font-arcade text-[0.43rem] text-cream-300/45">
          {t("ST")} {slot.index + 1}
        </span>
        {archetype && (
          <>
            <span className="mt-0 flex-none">
              <CustomerSprite variant={archetype.sprite} outfit={archetype.outfit} drawing={archetype.drawing} size={20} alt={archetype.name} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[0.7rem] font-bold leading-tight text-cream-100">
                {archetype.name}
              </div>
              <div className="truncate text-[0.5rem] text-cream-300/40">
                {archetype.title}
              </div>
            </div>
          </>
        )}
        <div className="ml-auto flex flex-none items-center gap-1">
          <StatusPill slot={slot} />
          {canEdit && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                discard(slot.id);
              }}
              className="text-cream-300/35 hover:text-tomato-400"
              title={t("Clear this station")}
              aria-label={t("Clear this station")}
            >
              <PixelIcon name="close" size={9} />
            </button>
          )}
        </div>
      </div>

      {customer && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {secret ? (
            <span className="text-[0.52rem] italic text-plum-300">{t("Craving hidden")}</span>
          ) : (
            <TargetFlavorChips target={customer.target} limit={3} size={8} />
          )}
          <GuestWish customer={customer} used={slot.ingredients.map((item) => item.ingredientId)} />
          <span className="text-[0.5rem] text-cream-300/35">
            {t("{seconds}s", { seconds: Math.ceil(customer.patience) })}
          </span>
        </div>
      )}

      <div
        className="relative mt-1.5 flex min-h-[4.2rem] items-center justify-center overflow-hidden border border-black/40 bg-[#160f1f]/55"
        style={{ borderRadius: 2 }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_80%,rgba(255,169,59,0.08),transparent_65%)]" />
        {slot.phase === "ready" ? (
          <div className="relative flex items-center gap-2 py-1.5">
            <div className="anim-bob relative">
              <DishIcon
                flavor={calculation.dominantFlavor}
                size={40}
                className="drop-shadow-[0_3px_0_rgba(0,0,0,0.4)]"
              />
              <span className="anim-float absolute -top-2 left-1/2 h-2 w-1 -translate-x-1/2 bg-white/25" />
              <span
                className="anim-float absolute -top-3 left-1/3 h-1.5 w-1 bg-white/20"
                style={{ animationDelay: "0.5s" }}
              />
            </div>
            <div>
              <div className="font-arcade text-[0.52rem] text-sage-300">{t("READY TO SERVE")}</div>
              <div className="text-[0.62rem] text-cream-200/65">
                {t("Quality")} {Math.round((quality ?? 0) * 100)}%
              </div>
            </div>
          </div>
        ) : slot.phase === "cooking" ? (
          <div className="relative w-full px-2 py-2">
            <div className="relative flex items-center justify-center">
              <PixelIcon name="pot" size={32} className="text-ember-500 anim-simmer" />
              <span className="anim-float absolute left-1/2 top-0 h-3 w-1 -translate-x-1/2 bg-white/20" />
              <span
                className="anim-float absolute left-1/3 top-1 h-2 w-0.5 bg-white/15"
                style={{ animationDelay: ".6s" }}
              />
              <span
                className="anim-float absolute left-2/3 top-2 h-2 w-0.5 bg-white/15"
                style={{ animationDelay: "1.1s" }}
              />
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <div className="pixel-progress flex-1">
                <div
                  className="pixel-progress-fill"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-[0.52rem] tabular-nums text-cream-300/50">
                {progressPercent}%
              </span>
            </div>
            <div className="mt-0.5 text-center text-[0.52rem] text-cream-300/40">
              {t("{seconds}s on the flame", { seconds: timeLeft })}
            </div>
          </div>
        ) : slot.ingredients.length === 0 ? (
          <div className="py-2 text-center">
            <PixelIcon name="pot" size={25} className="mx-auto text-cream-300/20" />
            <div className="mt-1 text-[0.6rem] text-cream-300/35">
              {t("Drag ingredients into this station")}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-1 px-1 py-1">
            {slot.ingredients.map((item) => {
              const ingredient = rules.ingredientById[item.ingredientId];
              if (!ingredient) return null;
              return (
                <span key={item.ingredientId} title={ingredient.name} className="relative">
                  <IngredientIcon ingredient={ingredient} size={20} />
                  {item.quantity > 1 && (
                    <span className="absolute -bottom-1 -right-1 border border-black/50 bg-[#2a1c36] px-0.5 text-[0.45rem] font-bold text-cream-100">
                      ×{item.quantity}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-1.5 min-h-0 flex-1">
        {slot.ingredients.length > 0 && (
          <>
            {canEdit && (
              <div className="mb-1.5 space-y-1">
                {slot.ingredients.map((item) => {
                  const ingredient = rules.ingredientById[item.ingredientId];
                  if (!ingredient) return null;
                  return (
                    <div
                      key={item.ingredientId}
                      className="flex items-center gap-1 border-b border-white/5 pb-0.5 last:border-0"
                    >
                      <IngredientIcon ingredient={ingredient} size={14} />
                      <span className="min-w-0 flex-1 truncate text-[0.6rem] text-cream-200/75">
                        {ingredient.name}
                      </span>
                      <div className="flex flex-none items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            decrease(slot.id, ingredient.id);
                          }}
                          className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70 hover:border-ember-400/40 hover:text-ember-300"
                          aria-label={t("Use less {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="minus" size={7} />
                        </button>
                        <span className="w-3 text-center text-[0.6rem] font-bold tabular-nums text-cream-100">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            increase(slot.id, ingredient.id);
                          }}
                          className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70 hover:border-ember-400/40 hover:text-ember-300"
                          aria-label={t("Use more {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="plus" size={7} />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            remove(slot.id, ingredient.id);
                          }}
                          className="ml-0.5 text-cream-300/30 hover:text-tomato-400"
                          aria-label={t("Remove {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="close" size={7} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <FlavorRows
              flavors={calculation.flavors}
              target={secret ? undefined : customer?.target}
              showNumbers={showNumbers}
              compact
              className="grid-cols-2"
            />
            <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-white/5 pt-1">
              {!secret && <MatchBadge score={match} />}
              {quality !== null && (
                <span className="text-[0.5rem] text-cream-300/40">
                  {t("quality")} {Math.round(quality * 100)}%
                </span>
              )}
            </div>
            {hint && !secret && (
              <div className="mt-1 border border-plum-400/20 bg-plum-400/8 px-1.5 py-1 text-[0.55rem] leading-snug text-plum-300">
                {hint}
              </div>
            )}
            {calculation.conflicts.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {calculation.conflicts.map((conflict) => (
                  <span
                    key={conflict.id}
                    className="border border-tomato-400/25 bg-tomato-500/10 px-1 py-0.5 text-[0.5rem] text-tomato-400"
                    title={conflict.description}
                  >
                    {conflict.label}
                  </span>
                ))}
              </div>
            )}
            {calculation.synergies.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {calculation.synergies.map((synergy) => (
                  <span
                    key={synergy.id}
                    className="border border-sage-400/20 bg-sage-400/8 px-1 py-0.5 text-[0.5rem] text-sage-300"
                    title={synergy.description}
                  >
                    {synergy.label}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-1.5 flex flex-none items-center gap-1 border-t border-white/5 pt-1.5">
        {slot.phase === "assembling" && (
          <>
            <button
              type="button"
              disabled={slot.ingredients.length === 0}
              onClick={(event) => {
                event.stopPropagation();
                startCooking(slot.id);
              }}
              className="pixel-btn pixel-btn-primary pixel-btn-sm flex-1"
              title={
                slot.ingredients.length === 0
                  ? t("Add ingredients first")
                  : t("Estimated {seconds}s", { seconds: durationEstimate.toFixed(0) })
              }
            >
              <PixelIcon name="flame" size={9} />
              {t("Cook")}
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                discard(slot.id);
              }}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-2"
              title={t("Clear ingredients")}
            >
              {t("Clear")}
            </button>
          </>
        )}
        {slot.phase === "cooking" && (
          <button
            type="button"
            disabled
            className="pixel-btn pixel-btn-sm flex-1"
            title={t("Wait for the dish to finish")}
          >
            <PixelIcon name="flame" size={9} />
            {t("Cooking…")} {progressPercent}%
          </button>
        )}
        {slot.phase === "ready" && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              serve(slot.id);
            }}
            className="pixel-btn pixel-btn-success pixel-btn-sm flex-1"
          >
            <PixelIcon name="bell" size={9} />
            {t("Serve to {name}", { name: archetype?.name ?? t("guest") })}
          </button>
        )}
      </div>

      {focus.length > 0 && canEdit && !secret && (
        <div className="mt-0.5 text-[0.46rem] text-cream-300/25">
          {t("Target bands are drawn on the flavor meters.")}
        </div>
      )}
      {cooked && slot.ingredients.length === 0 && (
        <div className="mt-1 text-[0.55rem] text-cream-300/35">
          {t("This station is waiting for a dish.")}
        </div>
      )}
    </div>
  );
}

export function CookingStation() {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  if (!progress) return null;
  const active = progress.slots.filter((slot) => slot.visitId !== null).length;
  const ready = progress.slots.filter((slot) => slot.phase === "ready").length;

  return (
    <section className="pane h-full" aria-label={t("Cooking station")}>
      <header className="pane-header">
        <span className="text-ember-400">
          <PixelIcon name="station" size={13} />
        </span>
        <h2 className="pane-title">{t("Cooking Station")}</h2>
        <span className="ml-auto flex items-center gap-2 text-[0.58rem] text-cream-300/50">
          <span>{t("{active}/{total} stations", { active, total: stationCount(progress, rules) })}</span>
          {ready > 0 && (
            <span className="anim-pulse-soft inline-flex items-center gap-1 text-sage-300">
              <PixelIcon name="bell" size={8} />
              {t("{count} ready", { count: ready })}
            </span>
          )}
        </span>
      </header>
      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-1.5">
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(14rem, 100%), 1fr))" }}
        >
          {progress.slots.map((slot) => (
            <CookingSlotCard key={slot.id} slot={slot} />
          ))}
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-1 text-[0.52rem] text-cream-300/30">
          <PixelIcon name="eye" size={8} />
          {t("Drag ingredients from the pantry, or tap + to add them to the active station.")}
        </div>
      </div>
    </section>
  );
}
