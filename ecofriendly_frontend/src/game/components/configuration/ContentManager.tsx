import { useEffect, useMemo, useRef, useState } from "react";
import { fieldText, titleOf } from "../../domain/configuration/configDiff";
import {
  createEntry,
  duplicateEntry,
  missingEntries,
  nameFieldOf,
  usesOf,
} from "../../domain/configuration/contentEntries";
import { defaultFieldValue, type ContentEntry } from "../../domain/configuration/configReader";
import { inCalendarOrder } from "../../domain/configuration/configResolver";
import type { RulesetContent } from "../../domain/configuration/configTypes";
import {
  contentType,
  type ContentListKey,
  type FieldDefinition,
} from "../../domain/configuration/contentSchema";
import { rangeText } from "../../domain/configuration/paramFormat";
import { canonicalJson, type PlainRecord } from "../../domain/configuration/safeData";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { ConfirmDialog } from "../ui/Modal";
import { ContentField } from "./ContentFields";
import { ChoiceControl, FormRow, ToggleControl } from "./controls";
import { entriesOf, levelAllows, refOptions, useEditor, useRevealed } from "./editor";
import { EntryIcon } from "./EntryIcon";
import { WIDE_FIELDS, entrySummary } from "./entryText";

const PAGE = 60;

/** Longest name the form of this list accepts. */
function nameLimit(list: ContentListKey): number {
  const field = contentType(list).fields[nameFieldOf(list)];
  return field?.kind === "text" ? field.max : 30;
}

type Status = "same" | "changed" | "new";
type Filter = "all" | "changed" | "off" | "issues";

const FILTERS: ReadonlyArray<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "changed", label: "Changed or new" },
  { id: "off", label: "Switched off" },
  { id: "issues", label: "With problems" },
];

/** What the player looks for in a list. Kept while one of its entries is open. */
interface ListView {
  query: string;
  filter: Filter;
  category: string;
  shown: number;
}

const START_VIEW: ListView = { query: "", filter: "all", category: "", shown: PAGE };

/** Drop an optional field instead of storing "undefined", which JSON cannot hold. */
function withField(entry: PlainRecord, name: string, value: unknown): PlainRecord {
  if (value !== undefined) return { ...entry, [name]: value };
  const { [name]: _removed, ...rest } = entry;
  void _removed;
  return rest;
}

function useEntryStatus(list: ContentListKey) {
  const { snapshot, original } = useEditor();
  const { idField } = contentType(list);
  return useMemo(() => {
    const before = new Map(entriesOf(original, list).map((entry) => [entry[idField], entry]));
    const status = new Map<string, Status>();
    for (const entry of entriesOf(snapshot, list)) {
      const old = before.get(entry[idField]);
      status.set(
        String(entry[idField]),
        !old ? "new" : old === entry || canonicalJson(old) === canonicalJson(entry) ? "same" : "changed",
      );
    }
    return status;
  }, [snapshot, original, list, idField]);
}

function StatusChip({ status }: { status: Status | undefined }) {
  if (!status || status === "same") return null;
  return (
    <span
      className={`flex-none border px-1 text-[0.6rem] ${
        status === "new" ? "border-sage-400/50 text-sage-300" : "border-ember-400/50 text-ember-300"
      }`}
    >
      {status === "new" ? t("New") : t("Changed")}
    </span>
  );
}

function CreateForm({ list }: { list: ContentListKey }) {
  const { snapshot, putEntry, openEntry } = useEditor();
  const type = contentType(list);
  const [name, setName] = useState("");
  const singular = t(type.singular);
  const full = entriesOf(snapshot, list).length >= type.max;
  const create = () => {
    const title = name.trim();
    if (!title || full) return;
    const entry = createEntry(list, title, snapshot.content);
    putEntry(list, entry);
    openEntry(String((entry as unknown as PlainRecord)[type.idField]));
    setName("");
  };
  if (full) {
    return <p className="text-[0.68rem] text-cream-300/65">{t("This list is full: {count} entries.", { count: type.max })}</p>;
  }
  return (
    <form
      className="flex flex-1 items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <input
        type="text"
        className="pixel-input min-w-0 flex-1"
        value={name}
        maxLength={nameLimit(list)}
        placeholder={t("Name of a new entry")}
        aria-label={t("Name of the new entry: {kind}", { kind: singular })}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="pixel-btn pixel-btn-primary pixel-btn-sm flex-none" disabled={!name.trim()}>
        <PixelIcon name="plus" size={8} />
        {t("Create")}
      </button>
    </form>
  );
}

function EntryList({ list, view, onView }: { list: ContentListKey; view: ListView; onView: (view: ListView) => void }) {
  const { snapshot, original, issuesAt, openEntry, putEntry, setContent, flash } = useEditor();
  const type = contentType(list);
  const { query, filter, category, shown } = view;
  const status = useEntryStatus(list);
  const entries = list === "seasons" ? inCalendarOrder(entriesOf(snapshot, list)) : entriesOf(snapshot, list);
  const missing = missingEntries(list, snapshot.content, original);
  const troubled = useMemo(() => {
    const ids = new Set<string>();
    const prefix = `content/${list}/`;
    for (const path of issuesAt.keys()) if (path.startsWith(prefix)) ids.add(path.slice(prefix.length).split("/")[0]);
    return ids;
  }, [issuesAt, list]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = entries.filter((entry) => {
    const id = String(entry[type.idField]);
    if (category && entry.category !== category) return false;
    if (filter === "changed" && status.get(id) === "same") return false;
    if (filter === "off" && entry.enabled !== false) return false;
    if (filter === "issues" && !troubled.has(id)) return false;
    if (words.length === 0) return true;
    const text = `${t(titleOf(entry))} ${id} ${entrySummary(list, entry, snapshot.content)} ${
      Array.isArray(entry.tags) ? entry.tags.join(" ") : ""
    }`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const switchable = "enabled" in type.fields;

  return (
    <div className="space-y-2">
      {(issuesAt.get(`content/${list}`) ?? []).map((issue) => (
        <p key={issue.message} className={issue.severity === "error" ? "text-[0.72rem] text-tomato-400" : "text-[0.72rem] text-ember-300"}>
          {issue.message}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="search"
          className="pixel-input min-w-[9rem] flex-1"
          value={query}
          placeholder={t("Search {name}", { name: t(type.plural) })}
          aria-label={t("Search {name}", { name: t(type.plural) })}
          onChange={(event) => onView({ ...view, query: event.target.value, shown: PAGE })}
        />
        {list === "ingredients" && (
          <ChoiceControl
            value={category}
            options={[{ value: "", label: t("All categories") }, ...refOptions(snapshot, "category")]}
            label={t("Category")}
            className="w-36"
            onChange={(key) => onView({ ...view, category: key })}
          />
        )}
        <ChoiceControl
          value={filter}
          options={FILTERS.map((item) => ({ value: item.id, label: t(item.label) }))}
          label={t("Show")}
          className="w-36"
          onChange={(value) => onView({ ...view, filter: value as Filter })}
        />
      </div>
      {!type.fixed && (
        <div className="flex flex-wrap items-center gap-1.5">
          <CreateForm key={list} list={list} />
          {missing.length > 0 && (
            <button
              type="button"
              className="pixel-btn pixel-btn-sm"
              onClick={() => setContent({ [list]: [...entries, ...missing] })}
            >
              {t("Bring back {count} deleted", { count: missing.length })}
            </button>
          )}
        </div>
      )}
      <p className="text-[0.66rem] text-cream-300/60" aria-live="polite">
        {t("{shown} of {count}", { shown: found.length, count: entries.length })}
      </p>
      {found.length === 0 ? (
        <p className="pixel-inset px-3 py-4 text-center text-[0.74rem] text-cream-300/70">
          {entries.length === 0 ? t("Nothing here yet.") : t("Nothing matches.")}
        </p>
      ) : (
        <ul className="pixel-panel-soft divide-y divide-white/5">
          {found.slice(0, shown).map((entry) => {
            const id = String(entry[type.idField]);
            const name = t(titleOf(entry));
            const off = entry.enabled === false;
            return (
              <li key={id} data-path={`content/${list}/${id}`} className={`flex items-center gap-2 px-2 ${flash === `content/${list}/${id}` ? "bg-ember-400/10" : ""}`}>
                <button
                  type="button"
                  className="focus-ring flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left hover:bg-white/[0.03]"
                  onClick={() => openEntry(id)}
                >
                  <span className={`flex w-9 flex-none justify-center ${off ? "opacity-40 grayscale" : ""}`}>
                    <EntryIcon list={list} entry={entry} content={snapshot.content} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`flex items-center gap-1.5 text-[0.78rem] font-bold ${off ? "text-cream-300/50" : "text-cream-100/90"}`}>
                      <span className="truncate">{name}</span>
                      <StatusChip status={status.get(id)} />
                      {troubled.has(id) && (
                        <PixelIcon name="bell" size={9} className="flex-none text-tomato-400" alt={t("Has problems")} />
                      )}
                    </span>
                    <span className="line-clamp-1 text-[0.66rem] text-cream-300/60">{entrySummary(list, entry, snapshot.content)}</span>
                  </span>
                </button>
                {switchable && (
                  <ToggleControl
                    value={!off}
                    label={t("Use {name}", { name })}
                    onChange={(enabled) => putEntry(list, { ...entry, enabled } as unknown as ContentEntry<ContentListKey>)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {found.length > shown && (
        <button type="button" className="pixel-btn pixel-btn-sm mx-auto" onClick={() => onView({ ...view, shown: shown + PAGE })}>
          {t("Show {count} more", { count: Math.min(PAGE, found.length - shown) })}
        </button>
      )}
    </div>
  );
}

/** An optional value that follows another setting until the player overrides it. */
function InheritedField({
  name,
  field,
  entry,
  describedBy,
  onChange,
}: {
  name: string;
  field: FieldDefinition;
  entry: PlainRecord;
  describedBy: string;
  onChange: (value: unknown) => void;
}) {
  const follows = entry[name] === undefined;
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-[0.7rem] text-cream-200/80">
        <input
          type="checkbox"
          checked={follows}
          onChange={(event) => onChange(event.target.checked ? undefined : "default" in field ? field.default : "")}
        />
        {t(field.inherited ?? "")}
      </label>
      {!follows && (
        <span className="min-w-[9rem] flex-1">
          <ContentField name={name} field={field} entry={entry} onChange={onChange} describedBy={describedBy} />
        </span>
      )}
    </div>
  );
}

/** The allowed range of a field and the value it has without changes. */
function detailOf(field: FieldDefinition, original: unknown, content: RulesetContent): string | undefined {
  if (field.kind === "flavors" || field.kind === "someFlavors") {
    return rangeText(field.min, field.max, field.kind === "someFlavors" && field.neutral === 1 ? "factor" : "points");
  }
  if (field.kind !== "number" && field.kind !== "toggle" && field.kind !== "choice") return undefined;
  const usual = original ?? (field.inherited ? undefined : defaultFieldValue(field));
  const text = t("Default: {value}", { value: fieldText(field, usual, content) });
  return field.kind === "number" ? `${rangeText(field.min, field.max, field.unit)} · ${text}` : text;
}

function EntryForm({ list, entry }: { list: ContentListKey; entry: PlainRecord }) {
  const { snapshot, original, issuesAt, focus, flash, level, select, putEntry, removeEntry, openEntry } = useEditor();
  const type = contentType(list);
  const id = String(entry[type.idField]);
  const path = `content/${list}/${id}`;
  const name = t(titleOf(entry));
  const [asking, setAsking] = useState(false);
  const [more, setMore] = useState(false);
  const revealed = useRevealed(`${path}/`);
  const before = useMemo(
    () => entriesOf(original, list).find((item) => item[type.idField] === id),
    [original, list, type.idField, id],
  );
  const put = (next: PlainRecord) => putEntry(list, next as unknown as ContentEntry<ContentListKey>);
  const same = (field: string) => canonicalJson(before?.[field] ?? null) === canonicalJson(entry[field] ?? null);
  const edited = before !== undefined && canonicalJson(before) !== canonicalJson(entry);

  const groups = new Map<string, Array<[string, FieldDefinition]>>();
  let hidden = 0;
  for (const [key, field] of Object.entries(type.fields)) {
    const fieldPath = `${path}/${key}`;
    if (!more && !levelAllows(level, field.level) && fieldPath !== focus && !revealed.has(fieldPath)) {
      hidden += 1;
      continue;
    }
    const group = field.group ?? "Details";
    groups.set(group, [...(groups.get(group) ?? []), [key, field]]);
  }
  const uses = asking ? usesOf(snapshot.content, list, id) : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => openEntry(null)}>
          <PixelIcon name="left" size={9} />
          {t(type.plural)}
        </button>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <EntryIcon list={list} entry={entry} content={snapshot.content} size={28} />
          <span className="truncate font-pixel text-[1rem] font-bold text-cream-100">{name}</span>
        </span>
        {edited && (
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => before && put(before)}>
            {t("Reset entry")}
          </button>
        )}
        {!type.fixed && (
          <>
            <button
              type="button"
              className="pixel-btn pixel-btn-sm"
              disabled={entriesOf(snapshot, list).length >= type.max}
              onClick={() => {
                const copy = duplicateEntry(list, entry as unknown as ContentEntry<ContentListKey>, snapshot.content);
                putEntry(list, copy);
                openEntry(String((copy as unknown as PlainRecord)[type.idField]));
              }}
            >
              {t("Duplicate")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-danger pixel-btn-sm" onClick={() => setAsking(true)}>
              <PixelIcon name="trash" size={9} />
              {t("Delete")}
            </button>
          </>
        )}
      </div>
      {(issuesAt.get(path) ?? []).map((issue) => (
        <p key={issue.message} role="alert" className="text-[0.72rem] text-tomato-400">
          {issue.message}
        </p>
      ))}
      {[...groups].map(([group, fields]) => (
        <section key={group} className="pixel-panel-soft" aria-label={t(group)}>
          <h3 className="border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold text-ember-300">
            {t(group)}
          </h3>
          {fields.map(([key, field]) => (
            <FormRow
              key={key}
              label={t(field.label)}
              help={field.help ? t(field.help) : undefined}
              detail={detailOf(field, before?.[key], original.content)}
              changed={before !== undefined && !same(key)}
              onReset={() => put(withField(entry, key, before?.[key]))}
              issues={issuesAt.get(`${path}/${key}`)}
              path={`${path}/${key}`}
              highlighted={flash === `${path}/${key}`}
              stacked={WIDE_FIELDS.has(field.kind) || (field.kind === "text" && field.multiline)}
              onFocus={() => select(`${path}/${key}`)}
            >
              {(describedBy) => {
                const props = { name: key, field, entry, describedBy, onChange: (value: unknown) => put(withField(entry, key, value)) };
                return field.inherited ? <InheritedField {...props} /> : <ContentField {...props} />;
              }}
            </FormRow>
          ))}
        </section>
      ))}
      {hidden > 0 && (
        <button type="button" className="focus-ring text-[0.7rem] text-cream-300/70 underline decoration-dotted" onClick={() => setMore(true)}>
          {t("Show {count} more detailed settings", { count: hidden })}
        </button>
      )}
      <ConfirmDialog
        open={asking}
        title={t("Delete {name}?", { name })}
        message={
          uses.length === 0
            ? t("Nothing else in these rules uses it. Running games keep their own copy.")
            : t("It is still used by: {names}. Those entries will need a replacement.", {
                names: uses.slice(0, 6).join(", ") + (uses.length > 6 ? "…" : ""),
              })
        }
        confirmLabel={t("Delete")}
        tone="danger"
        icon="trash"
        onConfirm={() => {
          setAsking(false);
          openEntry(null);
          removeEntry(list, id);
        }}
        onCancel={() => setAsking(false)}
      />
    </div>
  );
}

/** Everything a player can author, as a searchable list with one form per entry. */
export function ContentManager({ list }: { list: ContentListKey }) {
  const { snapshot, entryId } = useEditor();
  const { idField } = contentType(list);
  const [view, setView] = useState(START_VIEW);
  const frame = useRef<HTMLDivElement>(null);
  const last = useRef(entryId);
  const entry = entryId === null ? undefined : entriesOf(snapshot, list).find((item) => item[idField] === entryId);

  // Opening or closing an entry replaces the page and with it the button that
  // had the focus. Continue at the way back, or at the entry just left.
  useEffect(() => {
    const left = last.current;
    last.current = entryId;
    if (left === entryId || document.activeElement !== document.body) return;
    const row = left === null ? null : frame.current?.querySelector(`[data-path="${CSS.escape(`content/${list}/${left}`)}"] button`);
    const next = entryId === null ? row : frame.current?.querySelector("button");
    ((next as HTMLElement | null | undefined) ?? frame.current)?.focus({ preventScroll: entryId !== null });
  }, [entryId, list]);

  return (
    <div ref={frame} tabIndex={-1} className="outline-none">
      {entry ? (
        <EntryForm key={`${list}/${entryId}`} list={list} entry={entry} />
      ) : (
        <EntryList list={list} view={view} onView={setView} />
      )}
    </div>
  );
}
