import type { Ingredient, FlavorKey } from "../domain/types";
import { FLAVOR_INGREDIENT_ICONS, PixelSprite, getDishSprite, getIngredientSprite } from "./sprites";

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
      sprite={getIngredientSprite(ingredient.shape, ingredient.colors)}
      size={size}
      className={className}
      alt={ingredient.name}
    />
  );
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
  const art = FLAVOR_INGREDIENT_ICONS[flavor];
  return (
    <PixelSprite
      sprite={getIngredientSprite(art.shape, art.colors)}
      size={size}
      className={className}
      alt={flavor}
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
  return (
    <PixelSprite
      sprite={getDishSprite(flavor)}
      size={size}
      className={className}
      alt="Finished dish"
    />
  );
}