import type { CategoryDefinition, Ingredient, FlavorKey } from "../domain/types";
import { useRules } from "../hooks/useRules";
import { t } from "../i18n";
import {
  FLAVOR_INGREDIENT_ICONS,
  PixelSprite,
  customSprite,
  getDishSprite,
  getIngredientSprite,
} from "./sprites";

export function IngredientIcon({
  ingredient,
  size = 32,
  className,
}: {
  ingredient: Ingredient;
  size?: number;
  className?: string;
}) {
  return (
    <PixelSprite
      sprite={
        ingredient.sprite
          ? customSprite(ingredient.sprite)
          : getIngredientSprite(ingredient.shape, ingredient.colors)
      }
      size={size}
      className={className}
      alt={ingredient.name}
    />
  );
}

/** A category's icon shape in its own color. Its name always stands next to it. */
export function CategoryIcon({
  category: { icon, color },
  size = 11,
}: {
  category: Pick<CategoryDefinition, "icon" | "color">;
  size?: number;
}) {
  return <PixelSprite sprite={getIngredientSprite(icon, [color, color, "#3a2b46", color])} size={size} />;
}

export function FlavorIcon({
  flavor,
  size = 14,
  className,
}: {
  flavor: FlavorKey;
  size?: number;
  className?: string;
}) {
  const { icon, label } = useRules().flavors[flavor];
  const art = FLAVOR_INGREDIENT_ICONS[icon];
  return (
    <PixelSprite
      sprite={getIngredientSprite(art.shape, art.colors)}
      size={size}
      className={className}
      alt={label}
    />
  );
}

export function DishIcon({
  flavor = "umami",
  size = 48,
  className,
}: {
  flavor?: FlavorKey;
  size?: number;
  className?: string;
}) {
  const colors = useRules().flavors[flavor];
  return (
    <PixelSprite
      sprite={getDishSprite(colors)}
      size={size}
      className={className}
      alt={t("Finished dish")}
    />
  );
}
