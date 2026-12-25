import { memo, useState } from "react";
import type { ConfigIssue } from "../../domain/configuration/configTypes";
import { formatParam, rangeText } from "../../domain/configuration/paramFormat";
import { getParam, type ParamEntry, type ParamValue } from "../../domain/configuration/paramRegistry";
import { PixelIcon } from "../../sprites/icons";
import { useTextVersion } from "../../hooks/useTexts";
import { t } from "../../i18n";
import { ChoiceControl, FormRow, NumberControl, TextControl, ToggleControl } from "./controls";
import { levelAllows, useEditor, useRevealed } from "./editor";

const NO_ISSUES: readonly ConfigIssue[] = [];

function ParamControl({
  entry,
  value,
  onChange,
  describedBy,
}: {
  entry: ParamEntry;
  value: ParamValue;
  onChange: (value: ParamValue) => void;
  describedBy: string;
}) {
  const { definition } = entry;
  const label = t(definition.label);
  switch (definition.kind) {
    case "number":
      return (
        <NumberControl
          value={value as number}
          min={definition.min}
          max={definition.max}
          step={definition.step}
          unit={definition.unit}
          label={label}
          onChange={onChange}
          describedBy={describedBy}
        />
      );
    case "toggle":
      return <ToggleControl value={value as boolean} label={label} onChange={onChange} describedBy={describedBy} />;
    case "choice":
      return (
        <ChoiceControl
          value={value as string}
          options={Object.entries(definition.options).map(([key, name]) => ({ value: key, label: t(name) }))}
          label={label}
          onChange={onChange}
          describedBy={describedBy}
        />
      );
    case "text":
      return (
        <TextControl
          value={value as string}
          max={definition.maxLength}
          label={label}
          onChange={onChange}
          multiline={definition.maxLength > 80}
          describedBy={describedBy}
        />
      );
  }
}

/** The allowed range and the value "reset" returns to. */
function detailOf(entry: ParamEntry, original: ParamValue): string {
  const { definition } = entry;
  const usual = t("Default: {value}", { value: formatParam(definition, original) });
  if (definition.kind !== "number") return usual;
  return `${rangeText(definition.min, definition.max, definition.unit)} · ${usual}`;
}

interface ParamRowProps {
  entry: ParamEntry;
  value: ParamValue;
  original: ParamValue;
  issues: readonly ConfigIssue[];
  favorite: boolean;
  highlighted: boolean;
  setParam: (path: string, value: ParamValue) => void;
  resetParam: (path: string) => void;
  select: (path: string) => void;
  toggleFavorite?: (path: string) => void;
}

/** Memoized, so moving one slider does not redraw the whole section. */
const ParamRow = memo(function ParamRow({
  entry,
  value,
  original,
  issues,
  favorite,
  highlighted,
  setParam,
  resetParam,
  select,
  toggleFavorite,
}: ParamRowProps) {
  const { definition, path } = entry;
  useTextVersion();
  const label = t(definition.label);
  return (
    <FormRow
      label={label}
      help={t(definition.help)}
      detail={detailOf(entry, original)}
      changed={value !== original}
      onReset={() => resetParam(path)}
      issues={issues}
      path={path}
      highlighted={highlighted}
      onFocus={() => select(path)}
      leading={
        toggleFavorite && (
          <button
            type="button"
            aria-pressed={favorite}
            aria-label={favorite ? t("Remove {name} from favorites", { name: label }) : t("Add {name} to favorites", { name: label })}
            className={`focus-ring -ml-1 p-1 ${favorite ? "text-ember-400" : "text-cream-300/25 hover:text-cream-300/70"}`}
            onClick={() => toggleFavorite(path)}
          >
            <PixelIcon name="star" size={9} />
          </button>
        )
      }
    >
      {(describedBy) => (
        <ParamControl entry={entry} value={value} onChange={(next) => setParam(path, next)} describedBy={describedBy} />
      )}
    </FormRow>
  );
});

/** Settings under their group headings. Hidden ones are announced, not silently dropped. */
export function ParamGroups({
  entries,
  showAllLevels = false,
}: {
  entries: readonly ParamEntry[];
  /** Search results and favorites ignore the detail level. */
  showAllLevels?: boolean;
}) {
  const { snapshot, original, issuesAt, focus, flash, level, favorites, setParam, resetParam, select, toggleFavorite } = useEditor();
  const [opened, setOpened] = useState<readonly string[]>([]);
  const revealed = useRevealed();
  const groups = new Map<string, ParamEntry[]>();
  for (const entry of entries) groups.set(entry.groupTitle, [...(groups.get(entry.groupTitle) ?? []), entry]);

  return (
    <div className="space-y-3">
      {[...groups].map(([title, items]) => {
        const shown =
          showAllLevels || opened.includes(title)
            ? items
            : items.filter(
                (entry) =>
                  levelAllows(level, entry.definition.level) ||
                  revealed.has(entry.path) ||
                  entry.path === focus ||
                  // Whatever was changed stays visible at every level.
                  getParam(snapshot.params, entry) !== getParam(original.params, entry),
              );
        const hidden = items.length - shown.length;
        return (
          <section key={title} className="pixel-panel-soft" aria-label={t(title)}>
            <h3 className="border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold text-ember-300">
              {t(title)}
            </h3>
            {shown.map((entry) => (
              <ParamRow
                key={entry.path}
                entry={entry}
                value={getParam(snapshot.params, entry)}
                original={getParam(original.params, entry)}
                issues={issuesAt.get(entry.path) ?? NO_ISSUES}
                favorite={favorites.includes(entry.path)}
                highlighted={flash === entry.path}
                setParam={setParam}
                resetParam={resetParam}
                select={select}
                toggleFavorite={toggleFavorite}
              />
            ))}
            {hidden > 0 && (
              <button
                type="button"
                className="focus-ring w-full px-2.5 py-1.5 text-left text-[0.68rem] text-cream-300/65 hover:bg-white/5 hover:text-cream-100"
                onClick={() => setOpened([...opened, title])}
              >
                {hidden === 1
                  ? t("Show 1 more detailed setting")
                  : t("Show {count} more detailed settings", { count: hidden })}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
