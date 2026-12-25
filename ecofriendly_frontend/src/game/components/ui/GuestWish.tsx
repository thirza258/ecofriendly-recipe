import { sceneById } from "../../domain/stories";
import type { CustomerVisit } from "../../domain/types";
import { useRules } from "../../hooks/useRules";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";

/**
 * What a guest wants besides certain flavors: an ingredient, and for a star
 * guest the points to reach. `used` lists what is already in the pot.
 */
export function GuestWish({ customer, used = [] }: { customer: CustomerVisit; used?: readonly string[] }) {
  const rules = useRules();
  const { story, request } = customer;
  const ingredient = rules.ingredientById[(story ? sceneById(story.scene)?.ingredient : request) ?? ""];
  const added = ingredient !== undefined && used.includes(ingredient.id);
  return (
    <>
      {ingredient && (
        <span
          className={`inline-flex items-center gap-1 border px-1 py-0.5 text-[0.58rem] font-bold ${
            added ? "border-sage-400/40 bg-sage-400/10 text-sage-300" : "border-ember-400/40 bg-ember-400/10 text-ember-300"
          }`}
          title={story ? t("Has to contain {ingredient}", { ingredient: ingredient.name }) : t("Would love {ingredient} in it", { ingredient: ingredient.name })}
        >
          <IngredientIcon ingredient={ingredient} size={11} />
          {ingredient.name}
          {added && <PixelIcon name="check" size={7} />}
        </span>
      )}
      {story && (
        <span
          className="inline-flex items-center gap-1 border border-ember-400/40 bg-ember-400/10 px-1 py-0.5 text-[0.58rem] font-bold text-ember-300"
          title={t("At least {count} points", { count: story.need })}
        >
          <PixelIcon name="trophy" size={8} />
          {story.need}+
        </span>
      )}
    </>
  );
}
