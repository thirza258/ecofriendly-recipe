import { LIST_SECTIONS } from "../../domain/configuration/configDiff";
import { CONTENT_LISTS, contentType, type ContentListKey } from "../../domain/configuration/contentSchema";
import { PARAM_ENTRIES, type SectionId } from "../../domain/configuration/paramRegistry";
import type { IconName } from "../../sprites/icons";

export const SECTION_ICONS: Record<SectionId, IconName> = {
  presets: "save",
  gameplay: "clock",
  restaurant: "furniture",
  cooking: "pot",
  flavor: "flame",
  ingredients: "leaf",
  customers: "people",
  economy: "coin",
  progression: "trophy",
  events: "bell",
  environment: "sun",
  visuals: "decor",
  audio: "music",
  accessibility: "eye",
  advanced: "gear",
};

export type TabId = "settings" | "start" | "test" | "locales" | "packages" | "data" | ContentListKey;

export interface SectionTab {
  id: TabId;
  label: string;
}

/** Lists that matter more than the settings beside them. */
const LISTS_FIRST = new Set<SectionId>(["ingredients", "customers", "events"]);
const LIST_ORDER: Partial<Record<SectionId, ContentListKey[]>> = {
  ingredients: ["ingredients", "categories", "collections"],
};

const EXTRA_TABS: Partial<Record<SectionId, SectionTab[]>> = {
  restaurant: [{ id: "start", label: "Starting state" }],
  flavor: [{ id: "test", label: "Dish test" }],
  advanced: [
    { id: "packages", label: "Content packages" },
    { id: "locales", label: "Translations" },
    { id: "data", label: "Profile data" },
  ],
};

export function tabsOf(section: SectionId): SectionTab[] {
  const lists = LIST_ORDER[section] ?? CONTENT_LISTS.filter((list) => LIST_SECTIONS[list] === section);
  const listTabs = lists.map((list) => ({ id: list as TabId, label: contentType(list).plural }));
  const settings: SectionTab[] = PARAM_ENTRIES.some((entry) => entry.section === section)
    ? [{ id: "settings", label: "Settings" }]
    : [];
  return [
    ...(LISTS_FIRST.has(section) ? [...listTabs, ...settings] : [...settings, ...listTabs]),
    ...(EXTRA_TABS[section] ?? []),
  ];
}
