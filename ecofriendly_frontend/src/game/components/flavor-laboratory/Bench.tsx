import { useState } from "react";
import type { Ruleset } from "../../domain/configuration/configTypes";
import type { RecipeItemInput } from "../../domain/types";
import { useExperimentStore } from "../../stores/experimentStore";
import { useGameStore } from "../../stores/gameStore";
import { useTextMemo } from "../../hooks/useTexts";
import { IngredientIcon, FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { playSfx } from "../../services/audio";
import { t } from "../../i18n";

/** Every ingredient of these rules, unlimited and unlocked. */
export function LabPantry({ rules, className = "" }: { rules: Ruleset; className?: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const recipe = useExperimentStore((state) => state.recipe);
  const addIngredient = useExperimentStore((state) => state.addIngredient);
  const notify = useGameStore((state) => state.notify);
  const { ingredientsPerDish, unitsPerIngredient } = rules.params.limits;
  const used = new Map(recipe.map((item) => [item.ingredientId, item.quantity]));
  const shown = useTextMemo(() => {
    const words = query.trim().toLowerCase();
    return rules.ingredients
      .filter(
        (ingredient) =>
          (category === "" || ingredient.category === category) &&
          (words === "" ||
            ingredient.name.toLowerCase().includes(words) ||
            ingredient.tags?.some((tag) => tag.toLowerCase().includes(words)) ||
            rules.visibleFlavors.some(
              (flavor) => ingredient.flavors[flavor] >= 2 && rules.flavors[flavor].label.toLowerCase().includes(words),
            )),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rules, query, category]);

  return (
    <section className={`pixel-panel-soft flex min-h-0 flex-col ${className}`} aria-label={t("Ingredients")}>
      <div className="flex flex-none gap-1.5 border-b border-black/40 p-2">
        <input
          type="search"
          className="pixel-input min-w-0 flex-1"
          placeholder={t("Search…")}
          aria-label={t("Search ingredients or flavors…")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select className="pixel-select w-28 flex-none" aria-label={t("Category")} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{t("All")}</option>
          {rules.categories.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.label}
            </option>
          ))}
        </select>
      </div>
      <ul className="custom-scroll min-h-0 flex-1 divide-y divide-white/5 overflow-y-auto">
        {shown.map((ingredient) => (
          <li key={ingredient.id}>
            <button
              type="button"
              className={`focus-ring flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-white/5 ${used.has(ingredient.id) ? "bg-ember-400/10" : ""}`}
              aria-label={t("Add {ingredient}", { ingredient: ingredient.name })}
              onClick={() => {
                if (addIngredient(ingredient.id, { ingredients: ingredientsPerDish, units: unitsPerIngredient })) playSfx("pop");
                else notify(t("The dish is full"), t("At most {ingredients} ingredients with {units} units each.", { ingredients: ingredientsPerDish, units: unitsPerIngredient }), "info", "pot");
              }}
            >
              <IngredientIcon ingredient={ingredient} size={22} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.74rem] text-cream-100/90">{ingredient.name}</span>
                <span className="flex flex-wrap gap-x-1.5 text-[0.64rem] text-cream-200/80">
                  {rules.visibleFlavors
                    .filter((flavor) => ingredient.flavors[flavor] > 0)
                    .map((flavor) => (
                      <span key={flavor} className="inline-flex items-center gap-0.5" title={rules.flavors[flavor].label}>
                        <FlavorIcon flavor={flavor} size={8} />
                        {ingredient.flavors[flavor]}
                      </span>
                    ))}
                </span>
              </span>
              {used.has(ingredient.id) && <span className="flex-none text-[0.7rem] font-bold text-ember-300">×{used.get(ingredient.id)}</span>}
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-4 text-center text-[0.74rem] text-cream-300/75">{t("No ingredient matches.")}</li>}
      </ul>
    </section>
  );
}

/** The dish on the bench: units and freshness of every ingredient. */
export function LabPot({ rules }: { rules: Ruleset }) {
  const recipe = useExperimentStore((state) => state.recipe);
  const undoable = useExperimentStore((state) => state.previous !== null);
  const { setRecipe, replaceDish, undo } = useExperimentStore.getState();
  const { unitsPerIngredient } = rules.params.limits;
  const replace = (item: RecipeItemInput, next: Partial<RecipeItemInput>) =>
    setRecipe(recipe.map((entry) => (entry === item ? { ...entry, ...next } : entry)));
  const drop = (item: RecipeItemInput) => setRecipe(recipe.filter((entry) => entry !== item));

  return (
    <section className="pixel-panel-soft" aria-label={t("Dish on the bench")}>
      <header className="flex items-center gap-2 border-b border-black/40 px-2.5 py-1.5">
        <h3 className="mr-auto font-pixel text-[0.9rem] font-bold text-ember-300">{t("Dish on the bench")}</h3>
        {undoable && (
          <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-xs" onClick={undo}>
            {t("Undo")}
          </button>
        )}
        {recipe.length > 0 && (
          <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-xs" onClick={() => replaceDish([])}>
            {t("Clear")}
          </button>
        )}
      </header>
      {recipe.length === 0 ? (
        <p className="px-2.5 py-4 text-[0.76rem] text-cream-300/80">{t("Add an ingredient to start.")}</p>
      ) : (
        <ul className="divide-y divide-white/8">
          {recipe.map((item) => {
            const ingredient = rules.ingredientById[item.ingredientId];
            const name = ingredient?.name ?? item.ingredientId;
            return (
              <li key={item.ingredientId} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 text-[0.74rem]">
                {ingredient && <IngredientIcon ingredient={ingredient} size={22} />}
                <span className="min-w-[5rem] flex-1 truncate text-cream-100/90">
                  {name}
                  {!ingredient && <span className="text-tomato-400"> {t("(not part of these rules)")}</span>}
                </span>
                <span className="inline-flex flex-none items-center gap-1">
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-xs px-1.5"
                    aria-label={t("Reduce {ingredient}", { ingredient: name })}
                    onClick={() => (item.quantity > 1 ? replace(item, { quantity: item.quantity - 1 }) : drop(item))}
                  >
                    <PixelIcon name="minus" size={8} />
                  </button>
                  <span className="w-5 text-center font-bold tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-xs px-1.5"
                    disabled={item.quantity >= unitsPerIngredient}
                    aria-label={t("Add {ingredient}", { ingredient: name })}
                    onClick={() => replace(item, { quantity: item.quantity + 1 })}
                  >
                    <PixelIcon name="plus" size={8} />
                  </button>
                </span>
                <label className="flex flex-none items-center gap-1.5 text-[0.66rem] text-cream-200/80">
                  {t("Freshness")}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    className="w-20"
                    value={item.freshness}
                    aria-label={t("Freshness of {name}", { name })}
                    aria-valuetext={`${item.freshness}%`}
                    onChange={(event) => replace(item, { freshness: Number(event.target.value) })}
                  />
                  <span className="w-8 text-right tabular-nums">{item.freshness}%</span>
                </label>
                <button type="button" className="focus-ring flex-none p-1 text-cream-300/70 hover:text-tomato-400" aria-label={t("Remove {ingredient}", { ingredient: name })} onClick={() => drop(item)}>
                  <PixelIcon name="close" size={8} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
