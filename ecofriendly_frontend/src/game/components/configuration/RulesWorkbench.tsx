/**
 * The three-panel editor for a set of rules: navigation, editor, and preview.
 *
 * It knows nothing about where the rules are stored. The Studio uses it for
 * profiles and the scenario creator for scenarios, each with pages of its own.
 */
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { compileRuleset } from "../../domain/configuration/configResolver";
import { withinRanges } from "../../domain/configuration/numberRanges";
import { LIST_SECTIONS, diffSnapshots, type DiffEntry } from "../../domain/configuration/configDiff";
import type { ConfigIssue, RulesetSnapshot } from "../../domain/configuration/configTypes";
import { contentPath, validateSnapshot } from "../../domain/configuration/configValidation";
import { idFieldOf } from "../../domain/configuration/contentSchema";
import {
  PARAM_BY_PATH,
  SECTIONS,
  getParam,
  type ConfigLevel,
  type SectionId,
} from "../../domain/configuration/paramRegistry";
import {
  withContent,
  withEntry,
  withSectionReset,
  withValue,
  withoutEntry,
} from "../../domain/configuration/rulesetEdits";
import type { PlainRecord } from "../../domain/configuration/safeData";
import { RulesContext } from "../../hooks/useRules";
import { useTextMemo } from "../../hooks/useTexts";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { t } from "../../i18n";
import { EditorContext, LEVELS, type RulesEditor } from "./editor";
import { PreviewPanel } from "./PreviewPanel";
import { ComparePage, FavoritesPage, IssuesPage, SearchPage, type CompareSource } from "./ReviewPages";
import { PageHeader, SectionPage } from "./SectionPage";
import { SECTION_ICONS, tabsOf, type TabId } from "./sections";
import { SimulationPanel } from "./SimulationPanel";
import type { StartRunOptions } from "../../domain/runs";

/** How long a jumped-to setting stays highlighted. */
const FLASH_MS = 2600;

export interface WorkbenchPage {
  id: string;
  label: string;
  icon: IconName;
  description: string;
  /** Path prefix of problems that belong to this page. */
  issuePrefix?: string;
  render: () => ReactNode;
}

export interface WorkbenchStatus {
  errors: number;
  warnings: number;
  changes: number;
  goTo: (page: string) => void;
  resetSection: (() => void) | null;
  resetAll: () => void;
}

const EMPTY_ISSUES: readonly ConfigIssue[] = [];

const isSection = (page: string): page is SectionId => SECTIONS.some((section) => section.id === page);

function groupByPath(issues: readonly ConfigIssue[]): Map<string, ConfigIssue[]> {
  const map = new Map<string, ConfigIssue[]>();
  for (const issue of issues) map.set(issue.path, [...(map.get(issue.path) ?? []), issue]);
  return map;
}

function sectionOfPath(path: string): SectionId | null {
  const place = contentPath(path);
  if (place) return LIST_SECTIONS[place.list];
  if (path.startsWith("content/locales")) return LIST_SECTIONS.locales;
  return PARAM_BY_PATH.get(path)?.section ?? null;
}

export function RulesWorkbench({
  rules,
  original,
  edit,
  undo,
  redo,
  level,
  setLevel,
  favorites,
  toggleFavorite,
  pages,
  startPage,
  hiddenSections = [],
  extraIssues = EMPTY_ISSUES,
  readIssues = EMPTY_ISSUES,
  compareSources = [],
  tabPanels,
  scenario,
  title,
  actions,
  notice,
  footer,
  onSave,
}: {
  rules: RulesetSnapshot;
  original: RulesetSnapshot;
  edit: RulesEditor["edit"];
  undo: (() => void) | null;
  redo: (() => void) | null;
  level: ConfigLevel;
  setLevel: (level: ConfigLevel) => void;
  favorites: readonly string[];
  toggleFavorite: (path: string) => void;
  /** Pages of the screen itself, listed before the rule sections. */
  pages: readonly WorkbenchPage[];
  startPage: string;
  hiddenSections?: readonly SectionId[];
  extraIssues?: readonly ConfigIssue[];
  /** Problems repaired while reading the file. */
  readIssues?: readonly ConfigIssue[];
  compareSources?: readonly CompareSource[];
  tabPanels?: Partial<Record<TabId, ReactNode>>;
  scenario?: StartRunOptions["scenario"];
  title: ReactNode;
  actions?: ReactNode;
  notice?: ReactNode;
  footer: (status: WorkbenchStatus) => ReactNode;
  onSave: () => void;
}) {
  const [page, setPage] = useState(startPage);
  const [tab, setTab] = useState<TabId>("settings");
  const [entryId, setEntryId] = useState<string | null>(null);
  const [focus, setFocus] = useState("");
  const [flash, setFlash] = useState("");
  const [query, setQuery] = useState("");
  const [pane, setPane] = useState<"editor" | "preview">("editor");
  const scroller = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  // Checks and previews follow a moment later, so sliders stay smooth.
  const settled = useDeferredValue(rules);
  const ruleIssues = useTextMemo(() => validateSnapshot(settled), [settled]);
  const issues = useMemo(() => [...extraIssues, ...ruleIssues], [extraIssues, ruleIssues]);
  const issuesAt = useMemo(() => groupByPath(issues), [issues]);
  const changes = useTextMemo<DiffEntry[]>(() => diffSnapshots(original, settled), [original, settled]);
  const compiled = useMemo(
    () => ({ before: compileRuleset(original), after: compileRuleset(withinRanges(settled)) }),
    [original, settled],
  );

  const show = useCallback((next: string, nextTab?: TabId, entry: string | null = null) => {
    setPage(next);
    setTab(nextTab ?? (isSection(next) ? (tabsOf(next)[0]?.id ?? "settings") : "settings"));
    setEntryId(entry);
    setPane("editor");
    scroller.current?.scrollTo({ top: 0 });
  }, []);

  const goTo = useCallback(
    (next: string) => {
      setFocus("");
      setFlash("");
      setQuery("");
      show(next);
    },
    [show],
  );

  const jump = useCallback(
    (path: string) => {
      setQuery("");
      const own = pages.find((item) => item.issuePrefix && path.startsWith(item.issuePrefix));
      const place = contentPath(path);
      if (own) show(own.id);
      else if (place) show(LIST_SECTIONS[place.list], place.list, place.list !== "start" && place.id ? place.id : null);
      else if (path.startsWith("content/locales")) show(LIST_SECTIONS.locales, "locales");
      else {
        const section = PARAM_BY_PATH.get(path)?.section;
        if (!section) return;
        show(section, "settings");
      }
      setFocus(path);
      setFlash(path);
    },
    [pages, show],
  );

  // Bring a jumped-to setting into view once its page is on screen.
  useEffect(() => {
    if (!flash) return;
    const frame = requestAnimationFrame(() => {
      const row = scroller.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(flash)}"]`);
      row?.scrollIntoView({ block: "center" });
      row?.querySelector<HTMLElement>("input, select, textarea, [role=switch]")?.focus({ preventScroll: true });
    });
    const timer = window.setTimeout(() => setFlash(""), FLASH_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [flash, page, tab, entryId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.matches("input:not([type=range]):not([type=checkbox]), textarea, select");
      const command = event.metaKey || event.ctrlKey;
      // Browsers send events without a key when they fill in a form.
      const key = (event.key ?? "").toLowerCase();
      const covered = document.querySelector('[role="dialog"]') !== null;
      if (command && key === "s") {
        event.preventDefault();
        if (covered) return;
        // A field settles its last value when it is left, for example a number outside the range.
        if (typing) target.blur();
        onSave();
        if (typing) target.focus({ preventScroll: true });
      } else if (covered) {
        return;
      } else if (command && key === "z" && !typing) {
        event.preventDefault();
        (event.shiftKey ? redo : undo)?.();
      } else if (key === "/" && !typing && !command) {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSave, undo, redo]);

  const actionsFor = useMemo(
    () => ({
      edit,
      setParam: (path: string, value: Parameters<RulesEditor["setParam"]>[1]) => edit((now) => withValue(now, path, value), path),
      resetParam: (path: string) => {
        const entry = PARAM_BY_PATH.get(path);
        if (entry) edit((now) => withValue(now, path, getParam(original.params, entry)), path);
      },
      putEntry: ((list, entry) => {
        const id = String((entry as unknown as PlainRecord)[idFieldOf(list)]);
        edit((now) => withEntry(now, list, entry), `${list}/${id}`);
      }) as RulesEditor["putEntry"],
      removeEntry: (list: Parameters<RulesEditor["removeEntry"]>[0], id: string) => edit((now) => withoutEntry(now, list, id)),
      setContent: (content: Parameters<RulesEditor["setContent"]>[0], tag?: string) => edit((now) => withContent(now, content), tag),
      select: setFocus,
    }),
    [edit, original],
  );
  const openEntry = useCallback(
    (id: string | null) => {
      setEntryId(id);
      setFocus(id === null ? "" : `content/${tab}/${id}`);
      scroller.current?.scrollTo({ top: 0 });
    },
    [tab],
  );

  const editor: RulesEditor = {
    snapshot: rules,
    original,
    issues,
    issuesAt,
    changes,
    compiled,
    focus,
    flash,
    jump,
    entryId,
    openEntry,
    level,
    favorites,
    toggleFavorite,
    ...actionsFor,
  };

  const counts = useMemo(() => {
    const changed = new Map<string, number>();
    const wrong = new Map<string, number>();
    for (const change of changes) changed.set(change.section, (changed.get(change.section) ?? 0) + 1);
    for (const issue of issues) {
      if (issue.severity !== "error") continue;
      const own = pages.find((item) => item.issuePrefix && issue.path.startsWith(item.issuePrefix));
      const key = own?.id ?? sectionOfPath(issue.path);
      if (key) wrong.set(key, (wrong.get(key) ?? 0) + 1);
    }
    return { changed, wrong };
  }, [changes, issues, pages]);

  const errors = issues.filter((issue) => issue.severity === "error").length;
  const warnings = issues.length - errors;
  const searching = query.trim() !== "";
  const section = !searching && isSection(page) ? page : null;
  const ownPage = pages.find((item) => item.id === page);

  const navItem = (id: string, label: string, icon: IconName, changed = 0, wrong = 0) => {
    const active = !searching && page === id;
    return (
      <li key={id} className="flex-none">
        <button
          type="button"
          aria-current={active ? "page" : undefined}
          className={`focus-ring flex w-full items-center gap-2 whitespace-nowrap px-2.5 py-1.5 text-left text-[0.78rem] ${
            active ? "bg-ember-400/15 font-bold text-cream-100" : "text-cream-200/80 hover:bg-white/5 hover:text-cream-100"
          }`}
          onClick={() => goTo(id)}
        >
          <PixelIcon name={icon} size={11} className={active ? "text-ember-400" : "text-cream-300/60"} />
          <span className="flex-1">{label}</span>
          {wrong > 0 && (
            <span className="border border-tomato-500/60 px-1 text-[0.62rem] text-tomato-400">
              {wrong}
              <span className="sr-only"> {t("errors")}</span>
            </span>
          )}
          {changed > 0 && (
            <span className="text-[0.66rem] tabular-nums text-ember-300" title={t("{count} changes", { count: changed })}>
              {changed}
              <span className="sr-only"> {t("changes")}</span>
            </span>
          )}
        </button>
      </li>
    );
  };

  const body = () => {
    if (searching) return <SearchPage query={query} />;
    if (ownPage) {
      return (
        <div className="space-y-3">
          <PageHeader icon={<PixelIcon name={ownPage.icon} size={15} />} title={ownPage.label} description={ownPage.description} />
          {ownPage.render()}
        </div>
      );
    }
    if (section) return <SectionPage key={section} section={section} tab={tab} extras={tabPanels} onTab={(next) => show(section, next)} />;
    const review: Record<string, { icon: IconName; title: string; description: string; content: ReactNode }> = {
      favorites: {
        icon: "star",
        title: t("Favorites"),
        description: t("The settings you marked with a star."),
        content: <FavoritesPage />,
      },
      compare: {
        icon: "list",
        title: t("Compare"),
        description: t("Everything that differs, and which part of the game it affects."),
        content: <ComparePage sources={compareSources} />,
      },
      issues: {
        icon: "check",
        title: t("Validation"),
        description: t("Rules must be free of errors before a game can start."),
        content: <IssuesPage readIssues={readIssues} />,
      },
      simulation: {
        icon: "speed",
        title: t("Simulation"),
        description: t("See how the rules play out before you spend an evening on them."),
        content: <SimulationPanel scenario={scenario} />,
      },
    };
    const item = review[page];
    if (!item) return null;
    return (
      <div className="space-y-3">
        <PageHeader icon={<PixelIcon name={item.icon} size={15} />} title={item.title} description={item.description} />
        {item.content}
      </div>
    );
  };

  return (
    <EditorContext.Provider value={editor}>
      <RulesContext.Provider value={compiled.after}>
        <div className="flex h-[100dvh] flex-col overflow-hidden text-cream-100">
          <header className="flex flex-none items-center gap-2 border-b-2 border-black/60 bg-[#211730] px-2.5 py-2">
            {title}
            <div className="ml-auto flex flex-none items-center gap-1.5">
              <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" disabled={!undo} onClick={() => undo?.()} title={t("Undo")}>
                {t("Undo")}
              </button>
              <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" disabled={!redo} onClick={() => redo?.()} title={t("Redo")}>
                {t("Redo")}
              </button>
              {actions}
            </div>
          </header>
          {notice}
          <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[13rem_minmax(0,1fr)_19.5rem] lg:grid-rows-1">
            <nav
              className="hide-scrollbar flex min-w-0 overflow-x-auto border-b-2 border-black/50 bg-[#1c132a] lg:block lg:overflow-y-auto lg:border-b-0 lg:border-r-2 lg:py-2"
              aria-label={t("Sections")}
            >
              <ul className="flex lg:block">
                {pages.map((item) => navItem(item.id, item.label, item.icon, 0, counts.wrong.get(item.id)))}
                {SECTIONS.filter((item) => item.id !== "presets" && !hiddenSections.includes(item.id)).map((item) =>
                  navItem(item.id, t(item.label), SECTION_ICONS[item.id], counts.changed.get(item.id), counts.wrong.get(item.id)),
                )}
              </ul>
              <ul className="flex border-l-2 border-black/40 lg:mt-2 lg:block lg:border-l-0 lg:border-t-2 lg:pt-2">
                {navItem("favorites", t("Favorites"), "star")}
                {navItem("compare", t("Compare"), "list", changes.length)}
                {navItem("issues", t("Validation"), "check", 0, errors)}
                {navItem("simulation", t("Simulation"), "speed")}
              </ul>
            </nav>

            <main className={`min-h-0 min-w-0 flex-col ${pane === "editor" ? "flex" : "hidden lg:flex"}`}>
              <div className="flex flex-none flex-wrap items-center gap-2 border-b border-black/40 bg-[#251a32]/80 px-3 py-1.5">
                <input
                  ref={search}
                  type="search"
                  className="pixel-input min-w-[5.5rem] flex-1"
                  value={query}
                  placeholder={t("Search all settings")}
                  aria-label={t("Search all settings")}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <div className="flex gap-1" role="group" aria-label={t("Detail")}>
                  {LEVELS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      title={t(item.help)}
                      aria-pressed={level === item.id}
                      className={`pixel-chip ${level === item.id ? "pixel-chip-active" : ""}`}
                      onClick={() => setLevel(item.id)}
                    >
                      {t(item.label)}
                    </button>
                  ))}
                </div>
                <button type="button" className="pixel-btn pixel-btn-sm lg:hidden" onClick={() => setPane("preview")}>
                  <PixelIcon name="eye" size={9} />
                  {t("Preview")}
                </button>
              </div>
              <div ref={scroller} className="custom-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
                <div className="mx-auto max-w-[58rem]">{body()}</div>
              </div>
            </main>

            <aside
              className={`custom-scroll min-h-0 overflow-y-auto border-black/50 bg-[#1c132a] lg:block lg:border-l-2 ${
                pane === "preview" ? "block" : "hidden"
              }`}
              aria-label={t("Preview")}
            >
              <div className="flex items-center justify-between border-b border-black/40 px-3 py-1.5">
                <h2 className="font-pixel text-[0.86rem] font-bold text-cream-100">{t("Preview")}</h2>
                <button type="button" className="pixel-btn pixel-btn-sm lg:hidden" onClick={() => setPane("editor")}>
                  <PixelIcon name="left" size={9} />
                  {t("Back to settings")}
                </button>
              </div>
              <PreviewPanel section={section} />
            </aside>
          </div>
          <footer className="flex flex-none flex-wrap items-center gap-2 border-t-2 border-black/60 bg-[#211730] px-2.5 py-2">
            {footer({
              errors,
              warnings,
              changes: changes.length,
              goTo,
              resetSection: section
                ? () => edit((now) => withSectionReset(now, original, section))
                : null,
              resetAll: () => edit(() => original),
            })}
          </footer>
        </div>
      </RulesContext.Provider>
    </EditorContext.Provider>
  );
}
