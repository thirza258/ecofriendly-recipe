import type { StartingState as StartingStateData } from "../../domain/configuration/configTypes";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { AddSelect, ChoiceControl, NumberControl } from "./controls";
import { entriesOf, refOptions, useEditor } from "./editor";
import { EntryIcon } from "./EntryIcon";

const MOST_STOCK = 500;

/** What a new restaurant owns on its first morning. */
export function StartingState() {
  const { snapshot, original, setContent, issues, flash } = useEditor();
  const { start } = snapshot.content;
  const put = (change: Partial<StartingStateData>, tag: string) => setContent({ start: { ...start, ...change } }, `start/${tag}`);
  const stocked = new Set(start.stock.map((item) => item.ingredientId));
  const free = refOptions(snapshot, "ingredient").filter((option) => !stocked.has(option.value));
  const names = new Map(refOptions(snapshot, "ingredient").map((option) => [option.value, option.label]));
  const messages = issues.filter((issue) => issue.path.startsWith("content/start"));

  const levels = (key: "upgrades" | "staff", kind: "upgrade" | "employee", list: "upgrades" | "employees", title: string) => (
    <section className="pixel-panel-soft" aria-label={title} data-path={`content/start/${key}`}>
      <h3 className="border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold text-ember-300">{title}</h3>
      <ul className="divide-y divide-white/5">
        {entriesOf(snapshot, list)
          .filter((entry) => entry.enabled !== false)
          .map((entry) => {
            const id = String(entry.id);
            const name = t(String(entry.name));
            // The entry may still hold a number that is out of range.
            const most = Math.max(0, Math.min(10, Math.round(Number(entry.maxLevel)) || 0));
            return (
              <li key={id} className="flex items-center gap-2 px-2.5 py-1.5 text-[0.76rem] text-cream-100/90">
                <EntryIcon list={list} entry={entry} content={snapshot.content} size={22} />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <ChoiceControl
                  value={String(start[key][id] ?? 0)}
                  options={Array.from({ length: most + 1 }, (_, level) => ({
                    value: String(level),
                    label: level === 0 ? (kind === "employee" ? t("Not hired") : t("Not bought")) : t("Level {level}", { level }),
                  }))}
                  label={t("Starting level of {name}", { name })}
                  className="w-32"
                  onChange={(value) => {
                    const { [id]: _removed, ...rest } = start[key];
                    void _removed;
                    put({ [key]: value === "0" ? rest : { ...rest, [id]: Number(value) } }, `${key}/${id}`);
                  }}
                />
              </li>
            );
          })}
      </ul>
    </section>
  );

  return (
    <div className="space-y-3">
      <p className="text-[0.74rem] leading-snug text-cream-200/80">
        {t("Coins, level, and reputation at the start are set under Economy and Progression. Changes here only affect new games.")}
      </p>
      {messages.map((issue) => (
        <p key={issue.message} className={issue.severity === "error" ? "text-[0.72rem] text-tomato-400" : "text-[0.72rem] text-ember-300"}>
          {issue.message}
        </p>
      ))}
      <section
        className={`pixel-panel-soft ${flash === "content/start/stock" ? "bg-ember-400/10" : ""}`}
        aria-label={t("Pantry on day 1")}
        data-path="content/start/stock"
      >
        <h3 className="flex items-center justify-between gap-2 border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold text-ember-300">
          {t("Pantry on day 1")}
          {start.stock !== original.content.start.stock && (
            <button
              type="button"
              className="focus-ring font-body text-[0.66rem] font-normal text-ember-300 underline decoration-dotted"
              onClick={() => put({ stock: original.content.start.stock }, "stock/reset")}
            >
              {t("Reset")}
            </button>
          )}
        </h3>
        {start.stock.length === 0 && (
          <p className="px-2.5 py-2 text-[0.72rem] text-cream-300/70">{t("The pantry starts empty.")}</p>
        )}
        <ul className="grid sm:grid-cols-2">
          {start.stock.map((item) => {
            const entry = snapshot.content.ingredients.find((ingredient) => ingredient.id === item.ingredientId);
            const name = names.get(item.ingredientId) ?? t("{name} (missing)", { name: item.ingredientId });
            return (
              <li key={item.ingredientId} className="flex items-center gap-2 border-b border-white/5 px-2.5 py-1 text-[0.76rem] text-cream-100/90">
                {entry && <EntryIcon list="ingredients" entry={entry as never} content={snapshot.content} size={20} />}
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <NumberControl
                  value={item.quantity}
                  min={0}
                  max={MOST_STOCK}
                  step={1}
                  unit="count"
                  compact
                  label={t("Portions of {name}", { name })}
                  onChange={(quantity) =>
                    put(
                      { stock: start.stock.map((other) => (other === item ? { ...other, quantity } : other)) },
                      `stock/${item.ingredientId}`,
                    )
                  }
                />
                <button
                  type="button"
                  className="pixel-btn pixel-btn-ghost pixel-btn-sm"
                  aria-label={t("Remove {name}", { name })}
                  onClick={() => put({ stock: start.stock.filter((other) => other !== item) }, "stock/remove")}
                >
                  <PixelIcon name="trash" size={9} />
                </button>
              </li>
            );
          })}
        </ul>
        {free.length > 0 && (
          <div className="p-2">
            <AddSelect
              className="max-w-[15rem]"
              label={t("Add an ingredient to the pantry")}
              placeholder={t("Add an ingredient…")}
              options={free}
              onAdd={(ingredientId) => put({ stock: [...start.stock, { ingredientId, quantity: 6 }] }, "stock/add")}
            />
          </div>
        )}
      </section>
      {levels("upgrades", "upgrade", "upgrades", t("Upgrades on day 1"))}
      {levels("staff", "employee", "employees", t("Staff on day 1"))}
    </div>
  );
}
