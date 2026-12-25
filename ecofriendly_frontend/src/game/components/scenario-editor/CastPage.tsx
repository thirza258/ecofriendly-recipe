import type { ReactNode } from "react";
import type { ContentListKey } from "../../domain/configuration/contentSchema";
import type { PlainRecord } from "../../domain/configuration/safeData";
import { titleOf } from "../../domain/configuration/configDiff";
import { t } from "../../i18n";
import { entriesOf, useEditor } from "../configuration/editor";
import { EntryIcon } from "../configuration/EntryIcon";

type CastList = Extract<ContentListKey, "ingredients" | "customers" | "events">;

/** One on/off tile per entry. Switched-off entries stay in the rules for later. */
function Tiles({ list, entries }: { list: CastList; entries: PlainRecord[] }) {
  const { snapshot, setContent } = useEditor();
  const toggle = (id: unknown) =>
    setContent({
      [list]: entriesOf(snapshot, list).map((entry) => (entry.id === id ? { ...entry, enabled: entry.enabled === false } : entry)),
    });
  return (
    <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-4">
      {entries.map((entry) => {
        const on = entry.enabled !== false;
        return (
          <li key={String(entry.id)}>
            <button
              type="button"
              aria-pressed={on}
              className={`focus-ring flex w-full items-center gap-2 border px-2 py-1 text-left text-[0.72rem] ${
                on ? "border-ember-400/45 bg-ember-400/10 text-cream-100" : "border-white/10 bg-black/20 text-cream-300/55"
              }`}
              onClick={() => toggle(entry.id)}
            >
              <span className={`flex w-6 flex-none justify-center ${on ? "" : "opacity-40 grayscale"}`}>
                <EntryIcon list={list} entry={entry} content={snapshot.content} size={20} />
              </span>
              <span className="line-clamp-2 leading-tight">{t(titleOf(entry))}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Group({ list, title, entries, children }: { list: CastList; title: string; entries: PlainRecord[]; children?: ReactNode }) {
  const { snapshot, setContent } = useEditor();
  const ids = new Set(entries.map((entry) => entry.id));
  const on = entries.filter((entry) => entry.enabled !== false).length;
  const setAll = (enabled: boolean) =>
    setContent({ [list]: entriesOf(snapshot, list).map((entry) => (ids.has(entry.id) ? { ...entry, enabled } : entry)) });
  return (
    <section className="space-y-1.5" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[0.78rem] font-bold text-cream-100/90">{title}</h4>
        <span className="text-[0.68rem] text-cream-300/65">{t("{count} of {max}", { count: on, max: entries.length })}</span>
        <span className="ml-auto flex gap-1">
          <button type="button" className="pixel-chip hover:text-cream-100" disabled={on === entries.length} onClick={() => setAll(true)}>
            {t("All")}
          </button>
          <button type="button" className="pixel-chip hover:text-cream-100" disabled={on === 0} onClick={() => setAll(false)}>
            {t("None")}
          </button>
        </span>
      </div>
      <Tiles list={list} entries={entries} />
      {children}
    </section>
  );
}

/** Which ingredients, guests, and events take part. */
export function CastPage() {
  const { snapshot } = useEditor();
  const ingredients = entriesOf(snapshot, "ingredients");
  const heading = (text: string) => <h3 className="font-pixel text-[0.95rem] font-bold text-ember-300">{text}</h3>;
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {heading(t("Available ingredients"))}
        {snapshot.content.categories.map((category) => {
          const entries = ingredients.filter((entry) => entry.category === category.key);
          return entries.length > 0 ? <Group key={category.key} list="ingredients" title={t(category.label)} entries={entries} /> : null;
        })}
      </div>
      <div className="space-y-3">
        {heading(t("Guests"))}
        <Group list="customers" title={t("Everyone who may visit")} entries={entriesOf(snapshot, "customers")} />
      </div>
      <div className="space-y-3">
        {heading(t("Events"))}
        <Group list="events" title={t("Events that may happen")} entries={entriesOf(snapshot, "events")} />
      </div>
    </div>
  );
}
