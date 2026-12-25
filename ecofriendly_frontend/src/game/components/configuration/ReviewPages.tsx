/** Pages that look across all sections: search, favorites, changes, and problems. */
import { useMemo, useState } from "react";
import { diffSnapshots, placeOf, titleOf, type DiffEntry } from "../../domain/configuration/configDiff";
import type { ConfigIssue, RulesetSnapshot } from "../../domain/configuration/configTypes";
import { CONTENT_LISTS, contentType } from "../../domain/configuration/contentSchema";
import { PARAM_BY_PATH, PARAM_ENTRIES, SECTIONS, type ParamEntry } from "../../domain/configuration/paramRegistry";
import { PixelIcon } from "../../sprites/icons";
import { useTextMemo } from "../../hooks/useTexts";
import { t } from "../../i18n";
import { ChoiceControl } from "./controls";
import { entriesOf, useEditor } from "./editor";
import { EntryIcon } from "./EntryIcon";
import { ParamGroups } from "./ParamFields";

const Empty = ({ text }: { text: string }) => (
  <p className="pixel-inset px-3 py-6 text-center text-[0.76rem] text-cream-300/75">{text}</p>
);

export function SearchPage({ query }: { query: string }) {
  const { snapshot, jump } = useEditor();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => {
    const lower = text.toLowerCase();
    return words.every((word) => lower.includes(word));
  };
  // A hit at the start of a word in the name comes before one inside a longer word.
  const rank = (entry: ParamEntry) => {
    const label = ` ${t(entry.definition.label).toLowerCase()}`;
    return words.every((word) => label.includes(` ${word}`)) ? 0 : words.every((word) => label.includes(word)) ? 1 : 2;
  };
  const settings = PARAM_ENTRIES.filter((entry) =>
    matches(`${t(entry.definition.label)} ${t(entry.definition.help)} ${t(entry.groupTitle)} ${entry.path}`),
  ).sort((a, b) => rank(a) - rank(b));
  const found = CONTENT_LISTS.flatMap((list) => {
    const type = contentType(list);
    return entriesOf(snapshot, list)
      .filter((entry) => matches(`${t(titleOf(entry))} ${String(entry[type.idField])} ${t(type.singular)}`))
      .map((entry) => ({ list, entry, id: String(entry[type.idField]), kind: t(type.singular) }));
  });
  if (words.length === 0) return <Empty text={t("Type to search every setting and every entry.")} />;
  if (settings.length === 0 && found.length === 0) return <Empty text={t("Nothing matches “{query}”.", { query })} />;
  return (
    <div className="space-y-3">
      <p className="text-[0.7rem] text-cream-300/65" aria-live="polite">
        {t("{settings} settings and {entries} entries found", { settings: settings.length, entries: found.length })}
      </p>
      {found.length > 0 && (
        <ul className="grid gap-1 sm:grid-cols-2">
          {found.slice(0, 24).map(({ list, entry, id, kind }) => (
            <li key={`${list}/${id}`}>
              <button
                type="button"
                className="pixel-panel-soft focus-ring flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-white/5"
                onClick={() => jump(`content/${list}/${id}`)}
              >
                <EntryIcon list={list} entry={entry} content={snapshot.content} size={20} />
                <span className="min-w-0">
                  <span className="block truncate text-[0.76rem] font-bold text-cream-100/90">{t(titleOf(entry))}</span>
                  <span className="block text-[0.64rem] text-cream-300/65">{kind}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ParamGroups entries={settings.slice(0, 40)} showAllLevels />
      {settings.length > 40 && (
        <p className="text-[0.7rem] text-cream-300/65">{t("Only the first 40 settings are shown. Add another word to narrow it down.")}</p>
      )}
    </div>
  );
}

export function FavoritesPage() {
  const { favorites } = useEditor();
  const entries = favorites.map((path) => PARAM_BY_PATH.get(path)).filter((entry): entry is ParamEntry => Boolean(entry));
  if (entries.length === 0) return <Empty text={t("Mark a setting with the star to keep it here.")} />;
  return <ParamGroups entries={entries} showAllLevels />;
}

const CHANGE_WORDS: Record<DiffEntry["change"], string> = { changed: "Changed", added: "Added", removed: "Removed" };

export interface CompareSource {
  id: string;
  label: string;
  /** Loaded when chosen, because profiles can be large. */
  load: () => RulesetSnapshot | null;
}

/** Every difference in a table: original value, new value, difference, and affected system. */
export function ComparePage({ sources }: { sources: readonly CompareSource[] }) {
  const { snapshot, original, changes, jump, resetParam } = useEditor();
  const [chosen, setChosen] = useState("");
  const [shown, setShown] = useState(100);
  const other = useMemo(() => sources.find((source) => source.id === chosen)?.load() ?? null, [chosen, sources]);
  // A version or profile can disappear while it is chosen. Then the list shows what the table falls back to.
  const sourceId = other ? chosen : "";
  const rows = useTextMemo(() => (other ? diffSnapshots(other, snapshot) : changes), [other, snapshot, changes]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[0.74rem] text-cream-200/85">
        {t("Compare with")}
        <ChoiceControl
          value={sourceId}
          options={[{ value: "", label: t("The preset this started from") }, ...sources.map(({ id, label }) => ({ value: id, label }))]}
          label={t("Compare with")}
          className="w-60"
          onChange={(value) => {
            setChosen(value);
            setShown(100);
          }}
        />
        <span className="text-cream-300/65" aria-live="polite">
          {rows.length === 1 ? t("1 difference") : t("{count} differences", { count: rows.length })}
        </span>
      </div>
      {rows.length === 0 ? (
        <Empty text={t("Both play exactly the same.")} />
      ) : (
        SECTIONS.map((section) => {
          const entries = rows.slice(0, shown).filter((row) => row.section === section.id);
          if (entries.length === 0) return null;
          return (
            <section key={section.id} className="pixel-panel-soft overflow-x-auto" aria-label={t(section.label)}>
              <table className="w-full min-w-[34rem] text-left text-[0.7rem] leading-snug">
                <caption className="border-b border-black/40 bg-black/15 px-2.5 py-1.5 text-left font-pixel text-[0.86rem] font-bold text-ember-300">
                  {t(section.label)}
                </caption>
                <thead>
                  <tr className="text-cream-300/65">
                    <th className="px-2.5 py-1 font-normal">{t("Setting")}</th>
                    <th className="px-1.5 py-1 font-normal">{t("Original")}</th>
                    <th className="px-1.5 py-1 font-normal">{t("Modified")}</th>
                    <th className="px-1.5 py-1 font-normal">{t("Difference")}</th>
                    <th className="px-1.5 py-1 font-normal">{t("Affects")}</th>
                    <th className="px-1.5 py-1">
                      <span className="sr-only">{t("Actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((row) => (
                    <tr key={`${row.path}-${row.label}`} className="border-t border-white/8 align-top">
                      <td className="px-2.5 py-1">
                        <button type="button" className="focus-ring text-left text-cream-100/90 underline decoration-dotted underline-offset-2 hover:text-ember-300" onClick={() => jump(row.path)}>
                          {row.label}
                        </button>
                      </td>
                      <td className="max-w-[11rem] break-words px-1.5 py-1 text-cream-300/75">{row.before}</td>
                      <td className="max-w-[11rem] break-words px-1.5 py-1 font-bold text-cream-100/90">{row.after}</td>
                      <td className="whitespace-nowrap px-1.5 py-1 text-ember-300">{row.difference || t(CHANGE_WORDS[row.change])}</td>
                      <td className="px-1.5 py-1 text-cream-300/75">{t(row.system)}</td>
                      <td className="px-1.5 py-1 text-right">
                        {!other && PARAM_BY_PATH.has(row.path) && original !== snapshot && (
                          <button type="button" className="focus-ring text-cream-300/75 underline decoration-dotted hover:text-cream-100" onClick={() => resetParam(row.path)}>
                            {t("Reset")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })
      )}
      {rows.length > shown && (
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => setShown(shown + 200)}>
          {t("Show {count} more", { count: Math.min(200, rows.length - shown) })}
        </button>
      )}
    </div>
  );
}

function IssueList({ issues, title, tone }: { issues: readonly ConfigIssue[]; title: string; tone: "error" | "warning" }) {
  const { jump, snapshot } = useEditor();
  if (issues.length === 0) return null;
  return (
    <section className="pixel-panel-soft" aria-label={title}>
      <h3 className={`border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold ${tone === "error" ? "text-tomato-400" : "text-ember-300"}`}>
        {title}
      </h3>
      <ul className="divide-y divide-white/5">
        {issues.map((issue, index) => (
          <li key={`${issue.path}-${index}`} className="flex items-start gap-2 px-2.5 py-1.5">
            <PixelIcon name={tone === "error" ? "close" : "bell"} size={9} className={`mt-1 ${tone === "error" ? "text-tomato-400" : "text-ember-400"}`} />
            <span className="min-w-0 flex-1 text-[0.74rem] leading-snug text-cream-100/90">
              {issue.message}
              <span className="block text-[0.66rem] text-cream-300/75">{placeOf(issue.path, snapshot.content)}</span>
            </span>
            {issue.path !== "" && (
              <button type="button" className="pixel-btn pixel-btn-sm flex-none" onClick={() => jump(issue.path)}>
                {t("Go to setting")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function IssuesPage({ readIssues }: { readIssues: readonly ConfigIssue[] }) {
  const { issues } = useEditor();
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  return (
    <div className="space-y-3">
      <div
        role="status"
        className={`flex items-center gap-2 border px-3 py-2 text-[0.78rem] ${
          errors.length > 0 ? "border-tomato-500/50 bg-tomato-500/10 text-cream-100" : "border-sage-500/50 bg-sage-500/10 text-cream-100"
        }`}
      >
        <PixelIcon name={errors.length > 0 ? "close" : "check"} size={11} className={errors.length > 0 ? "text-tomato-400" : "text-sage-300"} />
        {errors.length > 0
          ? t("These rules cannot be played yet. Errors to fix: {count}.", { count: errors.length })
          : warnings.length > 0
            ? t("These rules can be played. Warnings to look at: {count}.", { count: warnings.length })
            : t("Everything checks out. These rules are ready to play.")}
      </div>
      <IssueList issues={errors} title={t("Errors")} tone="error" />
      <IssueList issues={warnings} title={t("Warnings")} tone="warning" />
      <IssueList issues={readIssues} title={t("Repaired while opening this profile")} tone="warning" />
    </div>
  );
}
