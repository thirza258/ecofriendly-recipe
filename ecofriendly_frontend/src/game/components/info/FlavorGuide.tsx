import { useMemo, useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { ingredientUnlocked, rarityLabel } from "../../domain/ingredients";
import { ingredientLevel } from "../../domain/upgrades";
import { useRules } from "../../hooks/useRules";
import type { FlavorKey, IngredientCategory } from "../../domain/types";
import { IngredientIcon, FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { IngredientDetailModal } from "../pantry/IngredientDetailModal";
import { t } from "../../i18n";

const TIPS = [
  {
    flavor: "umami" as const,
    title: "Stack your savories",
    body: "Mushroom, soy sauce, and fish each add umami. Pair them and the whole dish feels deeper than the sum of its parts.",
  },
  {
    flavor: "spicy" as const,
    title: "Heat is a volume knob",
    body: "More chili means more heat, but also more chance of drowning the other notes. Honey or coconut milk can soften the burn.",
  },
  {
    flavor: "sour" as const,
    title: "Acid resets the palate",
    body: "A little lemon or lime makes rich dishes feel bright. Too much and the acid becomes the whole story.",
  },
];

/** The flavors of a configured game in its own words, grouped by their categories. */
function FlavorFamilies() {
  const { flavors, visibleFlavors } = useRules();
  const families = new Map<string, FlavorKey[]>();
  for (const flavor of visibleFlavors) {
    const { category } = flavors[flavor];
    families.set(category, [...(families.get(category) ?? []), flavor]);
  }
  return (
    <div className="border-t border-white/5 p-2">
      <h3 className="micro-label mb-1.5 flex items-center gap-1 text-cream-300/60">
        <PixelIcon name="flame" size={8} className="text-ember-400" />
        {t("Flavors")}
      </h3>
      {[...families].map(([family, members]) => (
        <div key={family} className="mb-1.5">
          {family && <h4 className="mb-0.5 text-[0.62rem] font-bold text-cream-200/85">{family}</h4>}
          <ul className="space-y-0.5">
            {members.map((flavor) => (
              <li key={flavor} className="flex items-start gap-1.5 text-[0.62rem] leading-snug text-cream-300/75">
                <FlavorIcon flavor={flavor} size={10} />
                <span>
                  <strong style={{ color: flavors[flavor].color }}>{flavors[flavor].label}</strong>{" "}
                  {flavors[flavor].description}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function FlavorGuide() {
  const progress = useGameStore((state) => state.progress);
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const rules = useRules();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<IngredientCategory | "all">("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showAllPairs, setShowAllPairs] = useState(false);

  const { unlocked, locked } = useMemo(() => {
    if (!progress) return { unlocked: [], locked: [] };
    const query = search.trim().toLowerCase();
    const matches = (name: string, cat: IngredientCategory) => {
      if (category !== "all" && cat !== category) return false;
      if (!query) return true;
      return name.toLowerCase().includes(query) || cat.includes(query);
    };
    const shown = rules.ingredients.filter((ingredient) =>
      matches(ingredient.name, ingredient.category),
    );
    return {
      unlocked: shown.filter((ingredient) => ingredientUnlocked(ingredient, progress, rules)),
      locked: shown.filter((ingredient) => !ingredientUnlocked(ingredient, progress, rules)),
    };
  }, [progress, rules, search, category]);

  if (!progress) return null;
  const discovered = new Set(progress.discovered);
  const totalUnlocked = rules.ingredients.filter((ingredient) =>
    ingredientUnlocked(ingredient, progress, rules),
  ).length;
  const { flavors, visibleFlavors } = rules;
  // Secret pairings show up once a dish has triggered them.
  const pairs = rules.synergies.filter(
    (synergy) => !synergy.hidden || progress.ext?.synergiesFound.includes(synergy.id),
  );
  const secretPairs = rules.synergies.length - pairs.length;
  const shownPairs = showAllPairs ? pairs : pairs.slice(0, 6);
  const columns = `minmax(0,1fr) repeat(${visibleFlavors.length}, 1.15rem)`;
  const tips = TIPS.filter((tip) => visibleFlavors.includes(tip.flavor));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none items-center gap-2 border-b border-black/30 bg-black/10 px-2 py-1.5">
        <div className="flex items-center gap-1.5 text-[0.58rem] text-cream-300/50">
          <PixelIcon name="sparkle" size={9} className="text-ember-400" />
          <span>
            {t("Used in your kitchen")}{" "}
            <span className="font-bold text-cream-100">{progress.discovered.length}</span>
            /{totalUnlocked}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <div className="relative">
            <input
              className="pixel-input h-6 min-h-0 w-28 pl-5 text-[0.62rem] sm:w-36"
              placeholder={t("Find a flavor…")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t("Search flavor guide")}
            />
            <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-cream-300/30">
              <PixelIcon name="eye" size={8} />
            </span>
          </div>
          <select
            className="pixel-select h-6 min-h-0 max-w-[5.8rem] py-0 text-[0.58rem]"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as IngredientCategory | "all")
            }
            aria-label={t("Filter guide by category")}
          >
            <option value="all">{t("All")}</option>
            {rules.categories.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-[#2a1e37]/98 px-2 py-1 shadow-[0_2px_0_rgba(0,0,0,0.25)] backdrop-blur">
          <div
            className="grid items-center gap-1"
            style={{ gridTemplateColumns: columns }}
          >
            <span className="micro-label text-cream-300/35">{t("Ingredient")}</span>
            {visibleFlavors.map((flavor) => (
              <span
                key={flavor}
                className="flex justify-center"
                title={flavors[flavor].label}
                style={{ color: flavors[flavor].color }}
              >
                <FlavorIcon flavor={flavor} size={10} />
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/5">
          {unlocked.map((ingredient) => {
            const isDiscovered = discovered.has(ingredient.id);
            const categoryMeta = rules.categoryByKey[ingredient.category];
            return (
              <button
                key={ingredient.id}
                type="button"
                onClick={() => setDetailId(ingredient.id)}
                className="grid w-full items-center gap-1 px-2 py-1 text-left transition hover:bg-white/[0.045]"
                style={{ gridTemplateColumns: columns }}
                title={`${ingredient.name} — ${ingredient.description}`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-4 w-0.5 flex-none"
                    style={{ background: categoryMeta.color }}
                  />
                  <IngredientIcon ingredient={ingredient} size={18} />
                  <span className="min-w-0">
                    <span className="block truncate text-[0.64rem] font-bold leading-tight text-cream-100/85">
                      {ingredient.name}
                      {isDiscovered && (
                        <PixelIcon
                          name="sparkle"
                          size={6}
                          className="ml-1 inline text-ember-400/80"
                        />
                      )}
                    </span>
                    <span className="block truncate text-[0.46rem] uppercase tracking-wide text-cream-300/30">
                      {categoryMeta.label}
                    </span>
                  </span>
                </span>
                {visibleFlavors.map((flavor) => {
                  const value = ingredient.flavors[flavor];
                  return (
                    <span
                      key={flavor}
                      className="flex justify-center"
                      title={`${flavors[flavor].label}: ${value}/5`}
                    >
                      {showNumbers ? (
                        <span
                          className="w-3 text-center text-[0.6rem] font-bold"
                          style={{
                            color: value > 0 ? flavors[flavor].color : "rgba(248,237,207,0.14)",
                          }}
                        >
                          {value}
                        </span>
                      ) : (
                        <span
                          className="flex gap-[1px]"
                          aria-label={t("{flavor} {value} of {max}", { flavor: flavors[flavor].label, value, max: 5 })}
                        >
                          {Array.from({ length: 5 }, (_, index) => (
                            <span
                              key={index}
                              className="h-1 w-1"
                              style={{
                                background:
                                  index < value
                                    ? flavors[flavor].color
                                    : "rgba(255,255,255,0.1)",
                              }}
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  );
                })}
              </button>
            );
          })}
        </div>

        {locked.length > 0 && (
          <div className="mt-1 border-t border-white/5">
            <div className="flex items-center gap-1 px-2 py-1 text-[0.55rem] uppercase tracking-wide text-cream-300/30">
              <PixelIcon name="eye" size={7} />
              {t("Undiscovered ingredients")}
            </div>
            <div className="divide-y divide-white/5">
              {locked.map((ingredient) => {
                const categoryMeta = rules.categoryByKey[ingredient.category];
                const level = ingredientLevel(ingredient, progress, rules);
                return (
                  <div
                    key={ingredient.id}
                    className="flex items-center gap-2 px-2 py-1 opacity-55"
                    title={t("Unlocks at restaurant level {level}", { level })}
                  >
                    <span
                      className="h-4 w-0.5 flex-none"
                      style={{ background: categoryMeta.color }}
                    />
                    <span className="flex h-5 w-5 items-center justify-center border border-white/10 bg-black/20 text-cream-300/30">
                      <PixelIcon name="bag" size={9} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.6rem] font-bold text-cream-300/45">
                        {ingredient.name}
                      </span>
                      <span className="block text-[0.46rem] uppercase tracking-wide text-cream-300/25">
                        {t("{category} · level {level}", {
                          category: categoryMeta.label,
                          level,
                        })}
                      </span>
                    </span>
                    <span className="text-[0.52rem] text-cream-300/25">???</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-1 border-t border-white/5 p-2">
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="micro-label flex items-center gap-1 text-cream-300/50">
              <PixelIcon name="sparkle" size={8} className="text-plum-300" />
              {t("Pairing notes")}
            </h3>
            <button
              type="button"
              onClick={() => setShowAllPairs((value) => !value)}
              className="text-[0.52rem] text-ember-300/70 hover:text-ember-300"
            >
              {showAllPairs
                ? t("Show less")
                : t("All {count}", { count: pairs.length })}
            </button>
          </div>
          <div className="space-y-1">
            {shownPairs.map((synergy) => {
              return (
                <div
                  key={synergy.id}
                  className="flex items-start gap-1.5 border border-white/5 bg-white/[0.02] px-1.5 py-1"
                >
                  <div className="flex flex-none items-center gap-0.5">
                    {synergy.ingredients.map((id, index) => {
                      const ingredient = rules.ingredientById[id];
                      if (!ingredient) return null;
                      return (
                        <span key={id} className="flex items-center gap-0.5">
                          {index > 0 && (
                            <PixelIcon name="plus" size={6} className="text-cream-300/25" />
                          )}
                          <IngredientIcon ingredient={ingredient} size={14} />
                        </span>
                      );
                    })}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.58rem] font-bold text-cream-200/75">
                      {synergy.label}
                      {synergy.rarity && synergy.rarity !== "common" && (
                        <span className="ml-1.5 border border-plum-300/40 px-1 font-normal text-plum-300">
                          {rarityLabel(synergy.rarity)}
                        </span>
                      )}
                    </div>
                    <div className="text-[0.5rem] leading-snug text-cream-300/40">
                      {synergy.description}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {secretPairs > 0 && (
            <p className="mt-1.5 text-[0.52rem] text-cream-300/35">
              {t("{count} secret pairings are still waiting to be discovered.", {
                count: secretPairs,
              })}
            </p>
          )}
        </div>

        {progress.ext && <FlavorFamilies />}

        <div className="border-t border-white/5 p-2 pb-4">
          <h3 className="micro-label mb-1.5 flex items-center gap-1 text-cream-300/50">
            <PixelIcon name="book" size={8} className="text-tide-300" />
            {t("Kitchen wisdom")}
          </h3>
          <div className="space-y-1.5">
            {tips.map((tip) => (
              <div
                key={tip.flavor}
                className="border-l-2 bg-white/[0.02] px-2 py-1"
                style={{ borderColor: flavors[tip.flavor].color }}
              >
                <div
                  className="flex items-center gap-1 text-[0.58rem] font-bold"
                  style={{ color: flavors[tip.flavor].color }}
                >
                  <FlavorIcon flavor={tip.flavor} size={9} />
                  {t(tip.title)}
                </div>
                <p className="mt-0.5 text-[0.52rem] leading-relaxed text-cream-300/45">
                  {t(tip.body)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <IngredientDetailModal
        ingredientId={detailId}
        onClose={() => setDetailId(null)}
        onOpenMarket={() => setDetailId(null)}
      />
    </div>
  );
}
