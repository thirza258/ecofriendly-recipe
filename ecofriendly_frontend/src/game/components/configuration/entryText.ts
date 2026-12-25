import type { RulesetContent } from "../../domain/configuration/configTypes";
import { conditionText, effectText, entryName, fieldText } from "../../domain/configuration/configDiff";
import { contentType, type ContentListKey, type FieldDefinition } from "../../domain/configuration/contentSchema";
import { formatUnit } from "../../domain/configuration/paramFormat";
import type { PlainRecord } from "../../domain/configuration/safeData";
import { t } from "../../i18n";

/** Controls that need the full width of the form. */
export const WIDE_FIELDS = new Set<FieldDefinition["kind"]>([
  "conditions",
  "effects",
  "flavors",
  "someFlavors",
  "ranges",
  "skills",
  "weatherWeights",
  "reactions",
  "sprite",
  "nodes",
  "eventReward",
  "palette",
  "refs",
]);

/** One line that tells entries of a list apart. */
export function entrySummary(list: ContentListKey, entry: PlainRecord, content: RulesetContent): string {
  const field = (name: string) => fieldText(contentType(list).fields[name], entry[name], content);
  const level = (name = "unlockLevel") => t("Level {level}", { level: Number(entry[name] ?? 1) });
  switch (list) {
    case "ingredients":
      return [entryName(content, "category", String(entry.category)), field("cost"), level()].join(" · ");
    case "categories": {
      const count = content.ingredients.filter((item) => item.category === entry.key).length;
      return [field("storage"), t("{count} ingredients", { count })].join(" · ");
    }
    case "collections":
      return t("{count} ingredients", { count: (entry.ingredients as string[]).length });
    case "customers":
      return [t(String(entry.title)), field("patience"), level()].join(" · ");
    case "traits":
      return t(String(entry.description));
    case "synergies":
      return [field("ingredients"), field("bonus")].join(" · ");
    case "conflicts":
    case "rules": {
      const conditions = (entry.conditions as Parameters<typeof conditionText>[0][]).map((item) => conditionText(item, content));
      const effects = (entry.effects as Parameters<typeof effectText>[0][]).map((item) => effectText(item, content));
      return `${conditions.length > 0 ? conditions.join(", ") : t("Always")}: ${effects.join(", ") || t("no effects")}`;
    }
    case "events":
      return t(String(entry.description));
    case "upgrades":
      return [field("baseCost"), t("up to level {level}", { level: Number(entry.maxLevel) }), level("prerequisiteLevel")].join(" · ");
    case "employees":
      return [t(String(entry.role)), field("hireCost"), t("{coins} per day", { coins: formatUnit(Number(entry.baseSalary), "coins") })].join(" · ");
    case "achievements":
      return `${field("metric")}: ${field("target")}`;
    case "weather":
      return `${t("Relative chance")}: ${field("weight")}`;
    case "seasons":
      return [field("days"), t("{count} ingredients in season", { count: (entry.ingredients as string[]).length })].join(" · ");
    case "trees":
      return t("{count} skills", { count: (entry.nodes as unknown[]).length });
    case "flavors":
      return `${t("Scoring importance")}: ${field("importance")}`;
  }
}
