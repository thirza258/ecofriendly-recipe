import type {
  CategoryDefinition,
  CustomerArchetype,
  EmployeeDefinition,
  FlavorKey,
  Ingredient,
} from "../../domain/types";
import type { RulesetContent } from "../../domain/configuration/configTypes";
import type { ContentListKey } from "../../domain/configuration/contentSchema";
import type { PlainRecord } from "../../domain/configuration/safeData";
import { CategoryIcon, FlavorIcon, IngredientIcon } from "../../sprites/food";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { CustomerSprite, StaffPortrait, hasPortrait } from "../../sprites/sprites";

const LIST_ICONS: Partial<Record<ContentListKey, IconName>> = {
  collections: "book",
  traits: "heart",
  conflicts: "flame",
  employees: "user",
  rules: "list",
};

/** Small picture for an entry in a list. */
export function EntryIcon({
  list,
  entry,
  content,
  size = 24,
}: {
  list: ContentListKey;
  entry: PlainRecord;
  content: RulesetContent;
  size?: number;
}) {
  const employee = entry as unknown as EmployeeDefinition;
  if (list === "employees" && hasPortrait(employee)) return <StaffPortrait employee={employee} size={size} />;
  switch (list) {
    case "ingredients":
      return <IngredientIcon ingredient={{ ...(entry as unknown as Ingredient), name: "" }} size={size} />;
    case "categories":
      return <CategoryIcon category={entry as unknown as CategoryDefinition} size={size} />;
    case "customers": {
      const { sprite, outfit, drawing } = entry as unknown as CustomerArchetype;
      return <CustomerSprite variant={sprite} outfit={outfit} drawing={drawing} size={size} />;
    }
    case "flavors":
      return <FlavorIcon flavor={entry.key as FlavorKey} size={size * 0.8} />;
    case "synergies": {
      const parts = (entry.ingredients as string[]).slice(0, 2).map((id) => content.ingredients.find((item) => item.id === id));
      return (
        <span className="inline-flex">
          {parts.map(
            (part, index) =>
              part && (
                <span key={part.id} className={index > 0 ? "-ml-2" : ""}>
                  <IngredientIcon ingredient={{ ...part, name: "" }} size={size * 0.8} />
                </span>
              ),
          )}
        </span>
      );
    }
    default:
      return (
        <PixelIcon
          name={(typeof entry.icon === "string" ? entry.icon : LIST_ICONS[list] ?? "star") as IconName}
          size={size * 0.7}
          style={{ color: typeof entry.accent === "string" ? entry.accent : "#ffc857" }}
        />
      );
  }
}
