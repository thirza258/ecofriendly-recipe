/**
 * What the configuration forms need to know, wherever they are shown.
 *
 * The Studio edits a profile and the scenario editor edits a scenario. Both
 * hand their rules to the same forms through this context.
 */
import { createContext, useContext, useState } from "react";
import type { ConfigIssue, Ruleset, RulesetContent, RulesetSnapshot } from "../../domain/configuration/configTypes";
import type { ContentEntry } from "../../domain/configuration/configReader";
import { titleOf, type DiffEntry } from "../../domain/configuration/configDiff";
import { REF_LISTS, contentType, type ContentListKey } from "../../domain/configuration/contentSchema";
import type { ConfigLevel, ParamValue } from "../../domain/configuration/paramRegistry";
import type { RefKind } from "../../domain/configuration/ruleEngine";
import type { PlainRecord } from "../../domain/configuration/safeData";
import { t } from "../../i18n";
import type { ChoiceOption } from "./controls";

export interface RulesEditor {
  /** The rules as they are right now. */
  snapshot: RulesetSnapshot;
  /** What "reset" goes back to. */
  original: RulesetSnapshot;
  /** Problems by path. They may lag a moment behind fast edits, like everything derived from the rules. */
  issuesAt: ReadonlyMap<string, readonly ConfigIssue[]>;
  issues: readonly ConfigIssue[];
  /** Everything that differs from the original. */
  changes: readonly DiffEntry[];
  /** Both sides ready for the engine. */
  compiled: { before: Ruleset; after: Ruleset };
  /** Setting or entry the player works on, shown in the side panel. */
  focus: string;
  /** Path highlighted after jumping to it. */
  flash: string;
  select: (path: string) => void;
  /** Open the place a path belongs to and highlight it. */
  jump: (path: string) => void;
  /** The entry opened in the current list, or null for the list itself. */
  entryId: string | null;
  openEntry: (id: string | null) => void;
  /** Any other change to the rules. Return the same object to change nothing. */
  edit: (change: (rules: RulesetSnapshot) => RulesetSnapshot, tag?: string) => void;
  setParam: (path: string, value: ParamValue) => void;
  resetParam: (path: string) => void;
  putEntry: <L extends ContentListKey>(list: L, entry: ContentEntry<L>) => void;
  removeEntry: (list: ContentListKey, id: string) => void;
  setContent: (content: Partial<RulesetContent>, tag?: string) => void;
  /** Most detailed settings to show. */
  level: ConfigLevel;
  favorites: readonly string[];
  toggleFavorite?: (path: string) => void;
}

export const EditorContext = createContext<RulesEditor | null>(null);

export function useEditor(): RulesEditor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("Configuration forms need an EditorContext.");
  return editor;
}

/**
 * Detailed settings that a jump or a problem has brought up. They stay in view
 * until the page is left, so nothing disappears while the player works on it.
 */
export function useRevealed(prefix = ""): ReadonlySet<string> {
  const { flash, issuesAt } = useEditor();
  const [paths] = useState(() => new Set<string>());
  if (flash && flash.startsWith(prefix)) paths.add(flash);
  for (const path of issuesAt.keys()) if (path.startsWith(prefix)) paths.add(path);
  return paths;
}

const LEVEL_ORDER: Record<ConfigLevel, number> = { basic: 0, advanced: 1, expert: 2 };

export const levelAllows = (chosen: ConfigLevel, needed: ConfigLevel | undefined) =>
  LEVEL_ORDER[needed ?? "basic"] <= LEVEL_ORDER[chosen];

export const LEVELS: ReadonlyArray<{ id: ConfigLevel; label: string; help: string }> = [
  { id: "basic", label: "Basic", help: "The settings most players want." },
  { id: "advanced", label: "Advanced", help: "Detailed settings for every system." },
  { id: "expert", label: "Expert", help: "Every number the engine uses." },
];

export function entriesOf(snapshot: RulesetSnapshot, list: ContentListKey): PlainRecord[] {
  return snapshot.content[list] as unknown as PlainRecord[];
}

/** Everything a reference may point to, by name. */
export function refOptions(snapshot: RulesetSnapshot, kind: RefKind | "ingredientOrCategory"): ChoiceOption[] {
  if (kind === "ingredientOrCategory") {
    return [
      ...refOptions(snapshot, "category").map((option) => ({
        ...option,
        label: t("Category: {name}", { name: option.label }),
      })),
      ...refOptions(snapshot, "ingredient"),
    ];
  }
  const list = REF_LISTS[kind];
  const { idField } = contentType(list);
  return entriesOf(snapshot, list)
    .map((entry) => ({ value: String(entry[idField]), label: t(titleOf(entry)) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
