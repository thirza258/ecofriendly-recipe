import { useMemo, useState } from "react";
import type { Ruleset } from "../../domain/configuration/configTypes";
import { usableRecipe, type GuestTest } from "../../domain/laboratory";
import { suggestAdditions, suggestDish, type DishSuggestion, type PantryItem } from "../../domain/recommend";
import { FLAVOR_ORDER } from "../../domain/flavors";
import type { RecipeItemInput } from "../../domain/types";
import { useExperimentStore } from "../../stores/experimentStore";
import { useGameStore } from "../../stores/gameStore";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";

const signed = (value: number) => (value > 0 ? `+${value}` : String(value).replace("-", "−"));

function Effects({ suggestion, rules }: { suggestion: DishSuggestion; rules: Ruleset }) {
  const changes = FLAVOR_ORDER.filter((flavor) => suggestion.change[flavor]).map(
    (flavor) => `${rules.flavors[flavor].label} ${signed(suggestion.change[flavor] ?? 0)}`,
  );
  return (
    <span className="block text-[0.66rem] leading-snug text-cream-200/80">
      {changes.length > 0 ? changes.join(", ") : t("No flavor change")}
      {suggestion.synergies.length > 0 && (
        <span className="text-sage-300"> · {t("Pairing: {names}", { names: suggestion.synergies.map((hit) => hit.label).join(", ") })}</span>
      )}
      {suggestion.conflicts.length > 0 && (
        <span className="text-tomato-400"> · {t("Conflict: {names}", { names: suggestion.conflicts.map((hit) => hit.label).join(", ") })}</span>
      )}
    </span>
  );
}

/** Ingredients that would raise the chosen guest's score. Found by search, not guessed. */
export function Suggestions({ test, recipe, rules }: { test: GuestTest; recipe: RecipeItemInput[]; rules: Ruleset }) {
  const [on, setOn] = useState(false);
  const { setRecipe, replaceDish } = useExperimentStore.getState();
  const notify = useGameStore((state) => state.notify);
  const pantry = useMemo<PantryItem[]>(
    () => rules.ingredients.map((ingredient) => ({ ingredientId: ingredient.id, available: Infinity, freshness: 100 })),
    [rules],
  );
  const usable = useMemo(() => usableRecipe(recipe, rules), [recipe, rules]);
  const options = useMemo(() => (on ? suggestAdditions(usable, test.context, pantry, rules, 5) : []), [on, usable, test.context, pantry, rules]);
  const { name } = test.guest;

  return (
    <section className="pixel-panel-soft" aria-label={t("Suggestions")}>
      <header className="flex flex-wrap items-center gap-2 border-b border-black/40 px-2.5 py-1.5">
        <h3 className="mr-auto font-pixel text-[0.9rem] font-bold text-ember-300">{t("Suggestions for {name}", { name })}</h3>
        <button
          type="button"
          className="pixel-btn pixel-btn-ghost pixel-btn-sm"
          onClick={() => {
            const best = suggestDish(test.context, pantry, rules);
            if (best) replaceDish(best.recipe);
            else notify(t("No dish found"), t("Nothing in this pantry suits {name}.", { name }), "info", "pot");
          }}
        >
          {t("Build a dish")}
        </button>
        <button type="button" aria-pressed={on} className={`pixel-chip ${on ? "pixel-chip-active" : ""}`} onClick={() => setOn(!on)}>
          {on ? t("Hide ideas") : t("Show ideas")}
        </button>
      </header>
      {on &&
        (options.length === 0 ? (
          <p className="px-2.5 py-3 text-[0.74rem] text-cream-300/80">{t("No single ingredient would raise this score.")}</p>
        ) : (
          <ul className="divide-y divide-white/8">
            {options.map((option) => {
              const [added] = option.added;
              const ingredient = rules.ingredientById[added.ingredientId];
              return (
                <li key={added.ingredientId} className="flex items-center gap-2 px-2.5 py-1.5">
                  <IngredientIcon ingredient={ingredient} size={22} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.74rem] text-cream-100/90">
                      {added.quantity}× {ingredient.name}
                    </span>
                    <Effects suggestion={option} rules={rules} />
                  </span>
                  <span className="flex-none text-right text-[0.72rem] tabular-nums">
                    <strong className="text-cream-100">{option.score}</strong> <span className="text-sage-300">({signed(option.gain)})</span>
                  </span>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-sm flex-none"
                    aria-label={t("Add {count}× {name}", { count: added.quantity, name: ingredient.name })}
                    onClick={() => setRecipe(option.recipe)}
                  >
                    <PixelIcon name="plus" size={8} />
                    {t("Add")}
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
    </section>
  );
}
