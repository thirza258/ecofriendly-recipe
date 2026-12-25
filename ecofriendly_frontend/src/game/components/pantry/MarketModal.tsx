import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { freshnessLabel } from "../../domain/ingredients";
import {
  canAfford,
  marketQuote,
  marketStatus,
  roomFor,
  sellQuote,
  shelfLimit,
  storageUse,
  type MarketStatus,
} from "../../domain/market";
import { formatCoins } from "../../domain/config";
import { ingredientLevel } from "../../domain/upgrades";
import type { Ingredient } from "../../domain/types";
import { CategoryIcon, FlavorIcon, IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

/** Why the market has none of an ingredient. */
const UNAVAILABLE: Record<Exclude<MarketStatus, "available" | "locked">, string> = {
  offSeason: "Out of season",
  shortage: "Not delivered today",
  unsold: "Not sold here",
};

function MarketRow({ ingredient }: { ingredient: Ingredient }) {
  const progress = useGameStore((state) => state.progress);
  const buy = useGameStore((state) => state.buyIngredient);
  const sell = useGameStore((state) => state.sellIngredient);
  const rules = useRules();
  if (!progress) return null;
  const stock = progress.inventory[ingredient.id];
  const quantity = stock?.quantity ?? 0;
  const cap = shelfLimit(progress, ingredient, rules);
  const status = marketStatus(progress, ingredient, rules);
  const locked = status === "locked";
  const unavailable = status !== "available" && !locked;
  const full = roomFor(progress, ingredient, rules) === 0;
  const seasonal = progress.seasonal.includes(ingredient.id);
  const fresh = freshnessLabel(stock?.freshness ?? 100);
  const category = rules.categoryByKey[ingredient.category];
  const flavors = rules.visibleFlavors
    .filter((flavor) => ingredient.flavors[flavor] > 0)
    .sort((a, b) => ingredient.flavors[b] - ingredient.flavors[a]);
  const quote = marketQuote(progress, ingredient, 1, rules);
  const price1 = quote.total;
  const price5 = marketQuote(progress, ingredient, 5, rules).total;
  const price10 = marketQuote(progress, ingredient, 10, rules).total;
  const priceNote = quote.factors
    .map(({ label, factor }) => `${t(label)} ×${Number(factor.toFixed(2))}`)
    .join(" · ");
  const canSell = rules.params.market.selling && quantity > 0;

  return (
    <div
      className={`relative flex items-center gap-2 border border-white/10 bg-white/[0.025] p-1.5 ${
        locked ? "opacity-45" : ""
      }`}
    >
      <div className="flex h-10 w-10 flex-none items-center justify-center border border-black/40 bg-black/20">
        {locked ? (
          <PixelIcon name="bag" size={17} className="text-cream-300/30" />
        ) : (
          <IngredientIcon ingredient={ingredient} size={30} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[0.72rem] font-bold leading-tight text-cream-100">
            {ingredient.name}
          </span>
          {category && (
            <span className="text-[0.52rem] uppercase tracking-wide" style={{ color: category.color }}>
              {category.label}
            </span>
          )}
          {seasonal && (
            <span className="inline-flex items-center gap-0.5 border border-ember-400/25 bg-ember-400/10 px-1 text-[0.48rem] text-ember-300">
              <PixelIcon name="leaf" size={6} />
              {t("in season")}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {!locked && (
            <span className="flex items-center gap-1">
              {flavors.slice(0, 3).map((flavor) => (
                <span
                  key={flavor}
                  className="inline-flex items-center gap-0.5 text-[0.5rem]"
                  style={{ color: rules.flavors[flavor].color }}
                  title={`${rules.flavors[flavor].label} ${ingredient.flavors[flavor]}/5`}
                >
                  <FlavorIcon flavor={flavor} size={7} />
                  {ingredient.flavors[flavor]}
                </span>
              ))}
            </span>
          )}
          {locked ? (
            <span className="text-[0.52rem] text-cream-300/45">
              {t("Unlocks at restaurant level {level}", { level: ingredientLevel(ingredient, progress, rules) })}
            </span>
          ) : (
            <>
              <span className="text-[0.52rem] text-cream-300/40">
                {t("stock {quantity}/{cap}", { quantity, cap })}
              </span>
              <span
                className="inline-flex items-center gap-0.5 text-[0.5rem]"
                style={{ color: fresh.color }}
              >
                <span className="h-1 w-1 bg-current" />
                {fresh.label}
              </span>
              {unavailable && (
                <span className="text-[0.52rem] text-tomato-400">
                  {t(UNAVAILABLE[status])}
                </span>
              )}
            </>
          )}
        </div>
      </div>
      {!locked && (
        <div className="flex flex-none flex-col items-end gap-1">
          <div
            className="flex items-center gap-1 text-[0.68rem] font-bold text-ember-300"
            title={priceNote || undefined}
          >
            {canSell && (
              <button
                type="button"
                onClick={() => sell(ingredient.id, 1)}
                className="pixel-btn pixel-btn-ghost pixel-btn-xs"
                title={t("Sell 1 for {price} coins", {
                  price: sellQuote(progress, ingredient, 1, rules),
                })}
              >
                {t("Sell")} · {sellQuote(progress, ingredient, 1, rules)}
              </button>
            )}
            <PixelIcon name="coin" size={8} />
            {price1} <span className="text-[0.48rem] font-normal text-cream-300/35">{t("each")}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={unavailable || full || !canAfford(progress, price1, rules)}
              onClick={() => buy(ingredient.id, 1)}
              className="pixel-btn pixel-btn-sm px-1.5 py-0.5 text-[0.55rem]"
              title={t("Buy 1 for {price} coins", { price: price1 })}
            >
              ×1
            </button>
            <button
              type="button"
              disabled={unavailable || full || !canAfford(progress, price5, rules)}
              onClick={() => buy(ingredient.id, 5)}
              className="pixel-btn pixel-btn-sm px-1.5 py-0.5 text-[0.55rem]"
              title={t("Buy 5 for {price} coins", { price: price5 })}
            >
              5 · {price5}
            </button>
            <button
              type="button"
              disabled={unavailable || full || !canAfford(progress, price10, rules)}
              onClick={() => buy(ingredient.id, 10)}
              className="pixel-btn pixel-btn-sm px-1.5 py-0.5 text-[0.55rem]"
              title={t("Buy 10 for {price} coins", { price: price10 })}
            >
              10 · {price10}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** How full the pantry and the cold room are, when a profile limits them. */
function StorageMeters() {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  if (!progress) return null;
  const rooms = [
    { label: t("Pantry"), ...storageUse(progress, "pantry", rules) },
    { label: t("Cold storage"), ...storageUse(progress, "cold", rules) },
  ].filter((room) => room.limit > 0);
  if (rooms.length === 0) return null;
  return (
    <div className="mb-2 grid gap-2 sm:grid-cols-2">
      {rooms.map((room) => (
        <div key={room.label} className="text-[0.62rem] text-cream-200/75">
          <div className="flex justify-between">
            <span>{room.label}</span>
            <span className="tabular-nums">
              {room.used}/{room.limit}
            </span>
          </div>
          <div className="pixel-progress mt-0.5">
            <div
              className="pixel-progress-fill"
              style={{ width: `${Math.min(100, (room.used / room.limit) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MarketModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    if (!progress || !open) return [];
    const query = search.trim().toLowerCase();
    return rules.ingredients
      .filter((ingredient) => {
        if (category !== "all" && ingredient.category !== category) return false;
        if (!query) return true;
        return (
          ingredient.name.toLowerCase().includes(query) ||
          ingredient.category.includes(query) ||
          ingredient.tags?.some((tag) => tag.toLowerCase().includes(query)) ||
          rules.visibleFlavors.some((flavor) =>
            rules.flavors[flavor].label.toLowerCase().includes(query),
          )
        );
      })
      .map((ingredient) => ({ ingredient, status: marketStatus(progress, ingredient, rules) }))
      .filter(({ status }) => status !== "unsold")
      .sort((a, b) => {
        const aLocked = a.status === "locked" ? 1 : 0;
        const bLocked = b.status === "locked" ? 1 : 0;
        if (aLocked !== bLocked) return aLocked - bLocked;
        return (
          a.ingredient.unlockLevel - b.ingredient.unlockLevel ||
          a.ingredient.name.localeCompare(b.ingredient.name)
        );
      })
      .map(({ ingredient }) => ingredient);
  }, [progress, open, rules, search, category]);

  if (!progress) return null;

  return (
    <Modal
      open={open}
      title={t("The Morning Market")}
      subtitle={t("Fresh stock, fair prices, and a few rare finds when your kitchen is ready.")}
      icon="cart"
      onClose={onClose}
      size="xl"
      accent="#ffc857"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2 text-[0.7rem] text-cream-300/50">
            <PixelIcon name="coin" size={10} className="text-ember-400" />
            <span className="font-bold text-ember-300">{formatCoins(progress.coins)}</span>
            <span>{t("coins available")}</span>
          </div>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onClose}>
            {t("Back to the kitchen")}
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[9rem] flex-1">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-cream-300/35">
            <PixelIcon name="eye" size={11} />
          </span>
          <input
            className="pixel-input pl-7"
            placeholder={t("Search the market…")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t("Search market ingredients")}
          />
        </div>
        <select
          className="pixel-select"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label={t("Filter market by category")}
        >
          <option value="all">{t("All categories")}</option>
          {rules.categories.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.label}
            </option>
          ))}
        </select>
      </div>

      <StorageMeters />
      <div className="mb-2 flex flex-wrap gap-1">
        {rules.categories.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setCategory(category === entry.key ? "all" : entry.key)}
            className={`pixel-chip ${
              category === entry.key ? "pixel-chip-active" : ""
            }`}
            title={entry.description || undefined}
          >
            {progress.ext ? (
              <CategoryIcon category={entry} />
            ) : (
              <span className="h-1.5 w-1.5" style={{ background: entry.color }} />
            )}
            {entry.label}
          </button>
        ))}
      </div>

      <div className="space-y-1">
        {filtered.map((ingredient) => (
          <MarketRow key={ingredient.id} ingredient={ingredient} />
        ))}
      </div>
      {filtered.length === 0 && (
        <div className="pixel-panel-inset mt-2 p-6 text-center text-sm text-cream-300/50">
          {t("Nothing matches that search. The market is small, but it is full of personality.")}
        </div>
      )}
    </Modal>
  );
}
