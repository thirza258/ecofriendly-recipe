import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import {
  CATEGORIES,
  CATEGORY_BY_KEY,
  INGREDIENTS,
  freshnessLabel,
} from "../../domain/ingredients";
import { FLAVORS, FLAVOR_ORDER } from "../../domain/flavors";
import { marketBulkPrice } from "../../domain/economy";
import { stockCap } from "../../domain/upgrades";
import { formatCoins } from "../../domain/config";
import type { Ingredient } from "../../domain/types";
import { IngredientIcon } from "../../sprites/food";
import { FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { t } from "../../i18n";

function MarketRow({ ingredient }: { ingredient: Ingredient }) {
  const progress = useGameStore((state) => state.progress);
  const buy = useGameStore((state) => state.buyIngredient);
  if (!progress) return null;
  const stock = progress.inventory[ingredient.id];
  const quantity = stock?.quantity ?? 0;
  const cap = stockCap(progress);
  const locked = ingredient.unlockLevel > progress.level;
  const full = quantity >= cap;
  const seasonal = progress.seasonal.includes(ingredient.id);
  const fresh = freshnessLabel(stock?.freshness ?? 100);
  const category = CATEGORY_BY_KEY[ingredient.category];
  const flavors = FLAVOR_ORDER.filter((flavor) => ingredient.flavors[flavor] > 0).sort(
    (a, b) => ingredient.flavors[b] - ingredient.flavors[a],
  );
  const price1 = ingredient.cost;
  const price5 = marketBulkPrice(ingredient.cost, 5);
  const price10 = marketBulkPrice(ingredient.cost, 10);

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
          <span className="text-[0.52rem] uppercase tracking-wide" style={{ color: category.color }}>
            {category.label}
          </span>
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
                  style={{ color: FLAVORS[flavor].color }}
                  title={`${FLAVORS[flavor].label} ${ingredient.flavors[flavor]}/5`}
                >
                  <FlavorIcon flavor={flavor} size={7} />
                  {ingredient.flavors[flavor]}
                </span>
              ))}
            </span>
          )}
          {locked ? (
            <span className="text-[0.52rem] text-cream-300/45">
              {t("Unlocks at restaurant level {level}", { level: ingredient.unlockLevel })}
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
            </>
          )}
        </div>
      </div>
      {!locked && (
        <div className="flex flex-none flex-col items-end gap-1">
          <div className="flex items-center gap-1 text-[0.68rem] font-bold text-ember-300">
            <PixelIcon name="coin" size={8} />
            {price1} <span className="text-[0.48rem] font-normal text-cream-300/35">{t("each")}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={full || progress.coins < price1}
              onClick={() => buy(ingredient.id, 1)}
              className="pixel-btn pixel-btn-sm px-1.5 py-0.5 text-[0.55rem]"
              title={t("Buy 1 for {price} coins", { price: price1 })}
            >
              ×1
            </button>
            <button
              type="button"
              disabled={full || progress.coins < price5}
              onClick={() => buy(ingredient.id, 5)}
              className="pixel-btn pixel-btn-sm px-1.5 py-0.5 text-[0.55rem]"
              title={t("Buy 5 for {price} coins", { price: price5 })}
            >
              5 · {price5}
            </button>
            <button
              type="button"
              disabled={full || progress.coins < price10}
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

export function MarketModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const progress = useGameStore((state) => state.progress);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    if (!progress) return [];
    const query = search.trim().toLowerCase();
    return INGREDIENTS.filter((ingredient) => {
      if (category !== "all" && ingredient.category !== category) return false;
      if (!query) return true;
      return (
        ingredient.name.toLowerCase().includes(query) ||
        ingredient.category.includes(query) ||
        FLAVOR_ORDER.some((flavor) => FLAVORS[flavor].label.toLowerCase().includes(query))
      );
    }).sort((a, b) => {
      const aLocked = a.unlockLevel > progress.level ? 1 : 0;
      const bLocked = b.unlockLevel > progress.level ? 1 : 0;
      if (aLocked !== bLocked) return aLocked - bLocked;
      return a.unlockLevel - b.unlockLevel || a.name.localeCompare(b.name);
    });
  }, [progress, search, category]);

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
          {CATEGORIES.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {CATEGORIES.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setCategory(category === entry.key ? "all" : entry.key)}
            className={`pixel-chip ${
              category === entry.key ? "pixel-chip-active" : ""
            }`}
          >
            <span className="h-1.5 w-1.5" style={{ background: entry.color }} />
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