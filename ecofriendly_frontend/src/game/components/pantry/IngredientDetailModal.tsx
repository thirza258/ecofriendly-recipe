import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { freshnessLabel, ingredientUnlocked, rarityLabel } from "../../domain/ingredients";
import { marketQuote, shelfLimit } from "../../domain/market";
import { hidesCraving } from "../../domain/service";
import { ingredientLevel } from "../../domain/upgrades";
import { CategoryIcon, IngredientIcon, FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import type { Ingredient } from "../../domain/types";
import { Modal } from "../ui/Modal";
import { TargetFlavorChips } from "../ui/FlavorUI";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

const COOKING_EFFECTS = {
  mellow: "Mellow: softens the strongest flavor",
  brighten: "Brighten: lifts the weakest flavor present",
  deepen: "Deepen: adds umami",
} as const;

/** Properties that only configured ingredients have. */
function IngredientFacts({ ingredient }: { ingredient: Ingredient }) {
  const rules = useRules();
  const facts: string[] = [];
  if (ingredient.origin) facts.push(t("From {place}", { place: ingredient.origin }));
  if (ingredient.local) facts.push(t("Locally sourced"));
  if (ingredient.texture) facts.push(t("Texture: {texture}", { texture: ingredient.texture }));
  if (ingredient.cookingEffect && ingredient.cookingEffect !== "none") {
    facts.push(t(COOKING_EFFECTS[ingredient.cookingEffect]));
  }
  if (ingredient.intensity !== undefined && ingredient.intensity !== 1) {
    facts.push(t("Intensity ×{value}", { value: ingredient.intensity }));
  }
  if (ingredient.impact) facts.push(t("Environmental impact {value}/10", { value: ingredient.impact }));
  const clashes = (ingredient.avoidWith ?? []).map(
    (id) => rules.ingredientById[id]?.name ?? rules.categoryByKey[id]?.label ?? id,
  );
  if (clashes.length > 0) facts.push(t("Clashes with {names}", { names: clashes.join(", ") }));
  const tags = ingredient.tags ?? [];
  if (facts.length === 0 && tags.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {facts.map((fact) => (
        <span key={fact} className="border border-white/10 bg-black/15 px-1.5 py-0.5 text-[0.56rem] text-cream-300/60">
          {fact}
        </span>
      ))}
      {tags.map((tag) => (
        <span key={tag} className="border border-tide-300/20 px-1.5 py-0.5 text-[0.56rem] text-tide-300/80">
          #{tag}
        </span>
      ))}
    </div>
  );
}

export function IngredientDetailModal({
  ingredientId,
  onClose,
  onOpenMarket,
}: {
  ingredientId: string | null;
  onClose: () => void;
  onOpenMarket: () => void;
}) {
  const progress = useGameStore((state) => state.progress);
  const addToActive = useGameStore((state) => state.addIngredientToActiveSlot);
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const rules = useRules();
  const ingredient = ingredientId ? rules.ingredientById[ingredientId] : null;
  if (!progress || !ingredient) return null;

  const stock = progress.inventory[ingredient.id];
  const quantity = stock?.quantity ?? 0;
  const freshness = stock?.freshness ?? 100;
  const cap = shelfLimit(progress, ingredient, rules);
  const category = rules.categoryByKey[ingredient.category];
  const fresh = freshnessLabel(freshness);
  const locked = !ingredientUnlocked(ingredient, progress, rules);
  const price = marketQuote(progress, ingredient, 1, rules).total;
  const seasonal = progress.seasonal.includes(ingredient.id);

  const activeSlot =
    progress.slots.find(
      (slot) =>
        slot.id === progress.selectedSlotId &&
        slot.phase === "assembling" &&
        slot.visitId,
    ) ??
    progress.slots.find((slot) => slot.phase === "assembling" && slot.visitId);
  const activeCustomer = activeSlot
    ? progress.customers.find((customer) => customer.id === activeSlot.visitId)
    : null;
  const activeArchetype = activeCustomer
    ? rules.customerById[activeCustomer.archetypeId]
    : null;
  const inActivePot = activeSlot?.ingredients.find(
    (item) => item.ingredientId === ingredient.id,
  );

  return (
    <Modal
      open={Boolean(ingredientId)}
      title={ingredient.name}
      subtitle={`${category.label} · ${rarityLabel(ingredient.rarity)} · ${
        locked
          ? t("unlocks at level {level}", { level: ingredientLevel(ingredient, progress, rules) })
          : t("in your pantry")
      }`}
      icon="bag"
      onClose={onClose}
      size="md"
      accent={category.color}
      footer={
        <>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost"
            onClick={() => {
              onClose();
              onOpenMarket();
            }}
          >
            <PixelIcon name="cart" size={10} />
            {t("Open market")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            disabled={locked || quantity <= 0}
            onClick={() => {
              addToActive(ingredient.id);
              onClose();
            }}
          >
            <PixelIcon name="plus" size={10} />
            {activeSlot
              ? t("Add to {name}'s pot", {
                  name: activeArchetype?.name ?? t("active"),
                })
              : t("Select a pot first")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <div
          className="flex h-28 w-full flex-none flex-col items-center justify-center border-2 border-black/40 sm:w-32"
          style={{
            background: `radial-gradient(circle at 50% 40%, ${category.color}22, rgba(0,0,0,0.25))`,
          }}
        >
          <IngredientIcon ingredient={ingredient} size={58} />
          <div className="mt-1 flex items-center gap-1">
            {seasonal && (
              <span className="inline-flex items-center gap-0.5 border border-ember-400/30 bg-ember-400/10 px-1 py-0.5 text-[0.48rem] text-ember-300">
                <PixelIcon name="leaf" size={6} />
                {t("In season")}
              </span>
            )}
            {ingredient.sustainable && (
              <span className="inline-flex items-center gap-0.5 border border-sage-400/25 bg-sage-400/10 px-1 py-0.5 text-[0.48rem] text-sage-300">
                <PixelIcon name="leaf" size={6} />
                {t("Sustainable")}
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[0.8rem] leading-relaxed text-cream-200/85">
            {ingredient.description}
          </p>
          {ingredient.note && (
            <p className="mt-2 border-l-2 border-ember-400/40 pl-2 text-[0.72rem] italic leading-snug text-cream-300/60">
              {ingredient.note}
            </p>
          )}
          {category.description && (
            <p className="mt-2 flex items-start gap-1.5 text-[0.72rem] leading-snug text-cream-300/75">
              <CategoryIcon category={category} size={13} />
              <span>
                <strong>{category.label}</strong>: {category.description}
              </span>
            </p>
          )}
          <IngredientFacts ingredient={ingredient} />
          <div className="mt-3 grid grid-cols-2 gap-1.5 text-[0.65rem] sm:grid-cols-4">
            <div className="border border-white/10 bg-black/15 px-2 py-1">
              <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">{t("Stock")}</div>
              <div className={`mt-0.5 font-bold ${quantity === 0 ? "text-tomato-400" : "text-cream-100"}`}>
                {quantity}/{cap}
              </div>
            </div>
            <div className="border border-white/10 bg-black/15 px-2 py-1">
              <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">{t("Freshness")}</div>
              <div className="mt-0.5 font-bold" style={{ color: fresh.color }}>
                {fresh.label} {Math.round(freshness)}%
              </div>
            </div>
            <div className="border border-white/10 bg-black/15 px-2 py-1">
              <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">{t("Unit cost")}</div>
              <div className="mt-0.5 flex items-center gap-0.5 font-bold text-ember-300">
                <PixelIcon name="coin" size={7} />
                {price}
              </div>
            </div>
            <div className="border border-white/10 bg-black/15 px-2 py-1">
              <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">{t("In this pot")}</div>
              <div className="mt-0.5 font-bold text-cream-100">
                {inActivePot ? `×${inActivePot.quantity}` : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="micro-label text-cream-300/60">{t("Flavor profile")}</h3>
          <span className="text-[0.55rem] text-cream-300/35">{t("0–5 intensity")}</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {rules.visibleFlavors.map((flavor) => {
            const value = ingredient.flavors[flavor];
            const meta = rules.flavors[flavor];
            return (
              <div key={flavor} className="flex items-center gap-2">
                <FlavorIcon flavor={flavor} size={12} />
                <span className="w-10 text-[0.6rem] font-bold uppercase tracking-wide text-cream-300/60">
                  {meta.label}
                </span>
                <div className="meter-track flex-1">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${(value / 5) * 100}%`,
                      background: meta.color,
                    }}
                  />
                </div>
                <span
                  className="w-3 text-right text-[0.62rem] font-bold"
                  style={{ color: value > 0 ? meta.color : "rgba(248,237,207,0.2)" }}
                >
                  {showNumbers ? value : value > 0 ? "•" : ""}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {activeCustomer && activeArchetype && !hidesCraving(activeArchetype, rules) && (
        <div className="mt-3 border border-white/10 bg-black/15 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[0.6rem] text-cream-300/45">
              {t("{name} is craving:", {
                name: activeArchetype?.name ?? t("Guest"),
              })}
            </span>
            <TargetFlavorChips target={activeCustomer.target} limit={3} size={8} />
          </div>
        </div>
      )}
    </Modal>
  );
}
