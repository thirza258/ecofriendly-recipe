import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { freshnessLabel, ingredientUnlocked, primaryFlavor } from "../../domain/ingredients";
import { FLAVOR_ORDER } from "../../domain/flavors";
import { targetFocusFlavors } from "../../domain/orders";
import { hidesCraving } from "../../domain/service";
import { reservedQuantity } from "../../domain/simulation";
import type { IngredientCategory } from "../../domain/types";
import { CategoryIcon, IngredientIcon, FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { CustomerSprite } from "../../sprites/sprites";
import { MarketModal } from "./MarketModal";
import { IngredientDetailModal } from "./IngredientDetailModal";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

type SortMode = "default" | "name" | "flavor" | "stock" | "price" | "freshness";

const SORT_LABELS: Record<SortMode, string> = {
  default: "Kitchen order",
  name: "Name A–Z",
  flavor: "Flavor",
  stock: "Most stock",
  price: "Most expensive",
  freshness: "Freshest first",
};

const FLAVOR_INDEX = new Map(FLAVOR_ORDER.map((flavor, index) => [flavor, index]));

export function Pantry() {
  const progress = useGameStore((state) => state.progress);
  const addToActive = useGameStore((state) => state.addIngredientToActiveSlot);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<IngredientCategory | "all">("all");
  const [sort, setSort] = useState<SortMode>("default");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const rules = useRules();
  const { flavors: dimensions, visibleFlavors } = rules;

  const activeSlot = progress?.slots.find(
    (slot) =>
      slot.id === progress.selectedSlotId &&
      slot.phase === "assembling" &&
      slot.visitId,
  ) ?? progress?.slots.find((slot) => slot.phase === "assembling" && slot.visitId);
  const activeCustomer = activeSlot
    ? progress?.customers.find((customer) => customer.id === activeSlot.visitId)
    : null;
  const activeArchetype = activeCustomer
    ? rules.customerById[activeCustomer.archetypeId]
    : null;
  const focus =
    activeCustomer && activeArchetype && !hidesCraving(activeArchetype, rules)
      ? targetFocusFlavors(activeCustomer.target, 0.8).filter((flavor) =>
          visibleFlavors.includes(flavor),
        )
      : [];

  const items = useMemo(() => {
    if (!progress) return [];
    const query = search.trim().toLowerCase();
    const categoryOrder = new Map(rules.categories.map((entry, index) => [entry.key, index]));
    // Retired ingredients stay visible while some of their stock is left.
    const retired = Object.keys(progress.inventory)
      .map((id) => rules.ingredientById[id])
      .filter((entry) => entry?.enabled === false && progress.inventory[entry.id].quantity > 0);
    const filtered = [...rules.ingredients, ...retired]
      .filter((ingredient) => ingredientUnlocked(ingredient, progress, rules))
      .filter((ingredient) => {
        if (category !== "all" && ingredient.category !== category) return false;
        if (!query) return true;
        return (
          ingredient.name.toLowerCase().includes(query) ||
          rules.categoryByKey[ingredient.category]?.label.toLowerCase().includes(query) ||
          ingredient.tags?.some((tag) => tag.toLowerCase().includes(query)) ||
          visibleFlavors.some(
            (flavor) =>
              ingredient.flavors[flavor] >= 2 &&
              dimensions[flavor].label.toLowerCase().includes(query),
          )
        );
      });

    const stockOf = (id: string) => progress.inventory[id]?.quantity ?? 0;
    const freshOf = (id: string) => progress.inventory[id]?.freshness ?? 0;
    return filtered.sort((a, b) => {
      switch (sort) {
        case "name":
          return a.name.localeCompare(b.name);
        case "flavor": {
          const pa = primaryFlavor(a.id, rules);
          const pb = primaryFlavor(b.id, rules);
          const indexDiff = (FLAVOR_INDEX.get(pa) ?? 0) - (FLAVOR_INDEX.get(pb) ?? 0);
          return indexDiff || a.name.localeCompare(b.name);
        }
        case "stock":
          return stockOf(b.id) - stockOf(a.id) || a.name.localeCompare(b.name);
        case "price":
          return b.cost - a.cost || a.name.localeCompare(b.name);
        case "freshness":
          return freshOf(b.id) - freshOf(a.id) || a.name.localeCompare(b.name);
        default:
          return (
            (categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0) ||
            a.name.localeCompare(b.name)
          );
      }
    });
  }, [progress, rules, dimensions, visibleFlavors, search, category, sort]);

  if (!progress) return null;
  const seasonalPercent = Math.round((rules.params.economy.seasonalPay - 1) * 100);
  const stocked = Object.values(progress.inventory).filter(
    (stock) => stock.quantity > 0,
  ).length;

  return (
    <section className="pane h-full" aria-label={t("Pantry")}>
      <header className="pane-header">
        <span className="text-sage-400">
          <PixelIcon name="pantry" size={13} />
        </span>
        <h2 className="pane-title">{t("Pantry")}</h2>
        <span className="ml-auto flex items-center gap-2 text-[0.58rem] text-cream-300/50">
          <span>
            {t("{stocked} stocked · {shown} shown", {
              stocked,
              shown: items.length,
            })}
          </span>
          <button
            type="button"
            onClick={() => setMarketOpen(true)}
            className="pixel-btn pixel-btn-ghost pixel-btn-xs"
            title={t("Buy ingredients at the morning market")}
          >
            <PixelIcon name="cart" size={9} />
            {t("Market")}
          </button>
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <div
          className={`flex flex-none items-center gap-1.5 border-b border-black/30 px-1.5 py-1 ${
            activeCustomer ? "bg-sage-400/[0.055]" : "bg-black/10"
          }`}
        >
          {activeCustomer && activeArchetype ? (
            <>
              <CustomerSprite
                variant={activeArchetype.sprite}
                outfit={activeArchetype.outfit}
                drawing={activeArchetype.drawing}
                size={20}
                alt={activeArchetype.name}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[0.62rem] font-bold text-cream-100">
                  {t("Adding to {name}'s pot", { name: activeArchetype.name })}
                  <span className="ml-1 font-normal text-cream-300/40">
                    {t("· station")} {(activeSlot?.index ?? 0) + 1}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {focus.map((flavor) => (
                    <span
                      key={flavor}
                      className="inline-flex items-center gap-0.5 text-[0.48rem]"
                      style={{ color: dimensions[flavor].color }}
                    >
                      <FlavorIcon flavor={flavor} size={6} />
                      {dimensions[flavor].label}
                    </span>
                  ))}
                </div>
              </div>
              <span className="hidden text-[0.5rem] text-cream-300/35 sm:inline">
                {t("tap + to add")}
              </span>
            </>
          ) : (
            <>
              <span className="text-cream-300/30">
                <PixelIcon name="pot" size={12} />
              </span>
              <span className="text-[0.58rem] leading-tight text-cream-300/45">
                {t("Select a waiting guest and take their order to open a pot.")}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-none items-center gap-1.5 px-1.5 pt-1.5">
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-cream-300/30">
              <PixelIcon name="eye" size={10} />
            </span>
            <input
              className="pixel-input h-7 min-h-0 pl-6 text-[0.7rem]"
              placeholder={t("Search ingredients or flavors…")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t("Search pantry")}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-cream-300/35 hover:text-cream-100"
                aria-label={t("Clear search")}
              >
                <PixelIcon name="close" size={8} />
              </button>
            )}
          </div>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortMode)}
            className="pixel-select h-7 min-h-0 max-w-[7.5rem] text-[0.64rem]"
            aria-label={t("Sort pantry")}
          >
            {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {t(SORT_LABELS[mode])}
              </option>
            ))}
          </select>
        </div>

        <div className="hide-scrollbar flex flex-none gap-1 overflow-x-auto px-1.5 py-1">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`pixel-chip shrink-0 py-0.5 ${
              category === "all" ? "pixel-chip-active" : ""
            }`}
          >
            {t("All")}
          </button>
          {rules.categories.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() =>
                setCategory(category === entry.key ? "all" : entry.key)
              }
              className={`pixel-chip shrink-0 py-0.5 ${
                category === entry.key ? "pixel-chip-active" : ""
              }`}
              title={entry.description || undefined}
            >
              {progress.ext ? (
                <CategoryIcon category={entry} />
              ) : (
                <span
                  className="h-1.5 w-1.5 border border-black/30"
                  style={{ background: entry.color }}
                />
              )}
              {entry.label}
            </button>
          ))}
        </div>

        <div className="custom-scroll min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5">
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: "repeat(auto-fill, minmax(7.1rem, 1fr))",
            }}
          >
            {items.map((ingredient) => {
              const stock = progress.inventory[ingredient.id];
              const quantity = stock?.quantity ?? 0;
              const freshness = stock?.freshness ?? 0;
              const reserved = reservedQuantity(progress, ingredient.id);
              const available = Math.max(0, quantity - reserved);
              const fresh = freshnessLabel(freshness);
              const seasonal = progress.seasonal.includes(ingredient.id);
              const match = focus.some((flavor) => ingredient.flavors[flavor] >= 2);
              const flavors = visibleFlavors.filter(
                (flavor) => ingredient.flavors[flavor] > 0,
              ).sort((a, b) => ingredient.flavors[b] - ingredient.flavors[a]);
              const canDrag = available > 0;

              return (
                <div
                  key={ingredient.id}
                  role="button"
                  tabIndex={0}
                  draggable={canDrag}
                  onDragStart={(event) => {
                    if (!canDrag) {
                      event.preventDefault();
                      return;
                    }
                    event.dataTransfer.setData(
                      "application/x-dinnerbits-ingredient",
                      ingredient.id,
                    );
                    event.dataTransfer.setData("text/plain", ingredient.id);
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => setDetailId(ingredient.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setDetailId(ingredient.id);
                    }
                  }}
                  className={`group relative flex cursor-grab flex-col overflow-hidden border bg-white/[0.025] p-1 outline-none transition hover:-translate-y-0.5 hover:border-white/25 focus-visible:ring-2 focus-visible:ring-ember-400 active:cursor-grabbing ${
                    match
                      ? "border-ember-400/55 shadow-[0_0_0_1px_rgba(255,200,87,0.14)]"
                      : "border-white/10"
                  } ${quantity === 0 ? "opacity-55" : ""}`}
                  style={{ borderRadius: 2 }}
                  title={`${ingredient.name}: ${flavors
                    .slice(0, 3)
                    .map((flavor) => `${dimensions[flavor].label} ${ingredient.flavors[flavor]}`)
                    .join(", ")}${reserved > 0 ? t(" · {count} reserved", { count: reserved }) : ""}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="flex flex-col gap-0.5">
                      {seasonal && (
                        <span
                          className="inline-flex items-center gap-0.5 border border-ember-400/25 bg-ember-400/10 px-0.5 text-[0.42rem] text-ember-300"
                          title={
                            seasonalPercent === 8
                              ? t("In season: +8% dish value")
                              : t("Today's special: {percent}% dish value", {
                                  percent: `${seasonalPercent >= 0 ? "+" : ""}${seasonalPercent}`,
                                })
                          }
                        >
                          <PixelIcon name="leaf" size={5} />
                          {t("season")}
                        </span>
                      )}
                      {match && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[0.42rem] text-ember-300"
                          title={t("Contains a flavor this guest is craving")}
                        >
                          <PixelIcon name="sparkle" size={6} />
                          {t("craving")}
                        </span>
                      )}
                    </div>
                    <span
                      className="ml-auto h-1.5 w-1.5 flex-none border border-black/30"
                      style={{ background: fresh.color }}
                      title={t("Freshness: {label}", { label: fresh.label })}
                    />
                  </div>

                  <div className="relative my-1 flex h-9 items-center justify-center">
                    <IngredientIcon
                      ingredient={ingredient}
                      size={30}
                      className="transition group-hover:-translate-y-0.5"
                    />
                    <span
                      className={`absolute -right-0.5 -top-1 min-w-[1.1rem] border px-0.5 text-center text-[0.55rem] font-bold ${
                        available <= 0
                          ? "border-tomato-500/50 bg-[#3a1d21] text-tomato-400"
                          : "border-black/40 bg-[#2a1c36] text-cream-100"
                      }`}
                      title={t("{available} available, {reserved} reserved", { available, reserved })}
                    >
                      {available}
                    </span>
                  </div>

                  <div className="truncate text-[0.62rem] font-bold leading-tight text-cream-100/90">
                    {ingredient.name}
                  </div>
                  <div className="mt-0.5 flex min-h-[0.7rem] flex-wrap items-center gap-0.5">
                    {flavors.slice(0, 3).map((flavor) => (
                      <span
                        key={flavor}
                        className="inline-flex items-center gap-0.5 text-[0.48rem]"
                        style={{ color: dimensions[flavor].color }}
                        title={`${dimensions[flavor].label} ${ingredient.flavors[flavor]}/5`}
                      >
                        <FlavorIcon flavor={flavor} size={7} />
                        {ingredient.flavors[flavor]}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-white/5 pt-1">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setDetailId(ingredient.id);
                      }}
                      className="text-[0.45rem] text-cream-300/35 hover:text-cream-200/70"
                    >
                      {t("details")}
                    </button>
                    <button
                      type="button"
                      disabled={!canDrag || !activeSlot}
                      onClick={(event) => {
                        event.stopPropagation();
                        addToActive(ingredient.id);
                      }}
                      className="flex h-4.5 w-5 items-center justify-center border border-black/50 bg-ember-500/90 text-[#2a1a0d] shadow-[0_1px_0_rgba(0,0,0,0.35)] transition hover:bg-ember-400 disabled:cursor-not-allowed disabled:opacity-30"
                      title={
                        !activeSlot
                          ? t("Take an order first")
                          : available <= 0
                            ? t("No stock available")
                            : t("Add {ingredient} to the active pot", {
                                ingredient: ingredient.name,
                              })
                      }
                      aria-label={t("Add {ingredient} to the active pot", { ingredient: ingredient.name })}
                    >
                      <PixelIcon name="plus" size={8} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {items.length === 0 && (
            <div className="pixel-panel-inset mt-1 flex flex-col items-center justify-center gap-1 p-6 text-center">
              <PixelIcon name="pantry" size={24} className="text-cream-300/20" />
              <div className="text-[0.72rem] font-bold text-cream-300/45">
                {t("No ingredients match.")}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategory("all");
                }}
                className="pixel-btn pixel-btn-ghost pixel-btn-xs mt-1"
              >
                {t("Clear filters")}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-none items-center gap-1 border-t border-black/40 px-2 py-1 text-[0.48rem] text-cream-300/30">
          <PixelIcon name="leaf" size={7} />
          {t("Freshness affects dish quality. Seasonal ingredients earn a small bonus.")}
        </div>
      </div>

      <IngredientDetailModal
        ingredientId={detailId}
        onClose={() => setDetailId(null)}
        onOpenMarket={() => setMarketOpen(true)}
      />
      <MarketModal open={marketOpen} onClose={() => setMarketOpen(false)} />
    </section>
  );
}
