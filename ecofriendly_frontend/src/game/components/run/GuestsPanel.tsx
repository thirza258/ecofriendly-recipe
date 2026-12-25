import { useState } from "react";
import type { GuestHistory, Relationship } from "../../domain/types";
import { formatCoins } from "../../domain/config";
import { dishNameFromKey } from "../../domain/orders";
import { useGameStore } from "../../stores/gameStore";
import { CustomerSprite } from "../../sprites/sprites";
import { PixelIcon } from "../../sprites/icons";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

type Order = "visits" | "loyalty" | "spending";

const ORDERS: ReadonlyArray<{ id: Order; label: string }> = [
  { id: "visits", label: "Visits" },
  { id: "loyalty", label: "Loyalty" },
  { id: "spending", label: "Spending" },
];

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-[0.62rem] text-cream-300/70">{label}</dt>
    <dd className="break-words leading-snug text-cream-100/90">{value}</dd>
  </div>
);

/** Everyone who has been served: loyalty, spending, and favorite dishes. */
export function GuestsPanel() {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  const [order, setOrder] = useState<Order>("visits");
  if (!progress?.ext) return null;
  const { guests } = progress.ext;
  const { maxLoyalty } = rules.params.guests;
  const known = Object.entries(progress.relationships)
    .filter(([, relationship]) => relationship.visits > 0)
    .map(([id, relationship]) => ({ id, relationship, history: guests[id] as GuestHistory | undefined, guest: rules.customerById[id] }));
  const amount = ({ relationship, history }: { relationship: Relationship; history?: GuestHistory }) =>
    order === "spending" ? (history?.spending ?? 0) : relationship[order];
  known.sort((a, b) => amount(b) - amount(a) || a.id.localeCompare(b.id));

  if (known.length === 0) {
    return <p className="p-3 text-[0.74rem] text-cream-300/75">{t("Nobody has been served yet. Regulars will be listed here.")}</p>;
  }
  return (
    <div className="custom-scroll min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
      <div className="flex flex-wrap items-center gap-1 text-[0.7rem] text-cream-300/80">
        {t("Sort by")}
        {ORDERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={order === entry.id}
            className={`pixel-chip ${order === entry.id ? "pixel-chip-active" : ""}`}
            onClick={() => setOrder(entry.id)}
          >
            {t(entry.label)}
          </button>
        ))}
      </div>
      <ul className="space-y-1.5">
        {known.map(({ id, relationship, history, guest }) => {
          const favorite = Object.entries(history?.dishes ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
          const dish = (key: string | undefined) => (key ? dishNameFromKey(key, rules) : "–");
          return (
            <li
              key={id}
              className="border border-white/10 bg-black/15"
              style={guest && { borderLeft: `3px solid ${guest.accent}` }}
            >
              <details>
                <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 px-2 py-1.5 hover:bg-white/[0.03]">
                  {guest && <CustomerSprite variant={guest.sprite} outfit={guest.outfit} drawing={guest.drawing} size={30} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.78rem] font-bold text-cream-100">
                      {guest?.name ?? id}
                      {guest && <span className="ml-1.5 text-[0.66rem] font-normal text-cream-300/75">{guest.title}</span>}
                    </span>
                    <span className="block text-[0.66rem] text-cream-300/75">
                      {relationship.visits === 1 ? t("1 visit") : t("{count} visits", { count: relationship.visits })} ·{" "}
                      {t("{count} coins", { count: formatCoins(history?.spending ?? 0) })}
                    </span>
                  </span>
                  <span className="inline-flex flex-none items-center gap-1 text-[0.7rem] tabular-nums text-tomato-400" title={t("Loyalty")}>
                    <PixelIcon name="heart" size={9} alt={t("Loyalty")} />
                    {relationship.loyalty}/{maxLoyalty}
                  </span>
                </summary>
                <div className="space-y-2 border-t border-white/8 px-2 py-2 text-[0.7rem]">
                  {guest && (guest.description || guest.quote) && (
                    <div className="space-y-1 leading-snug">
                      {guest.description && <p className="text-cream-200/85">{guest.description}</p>}
                      {guest.quote && <p className="italic text-cream-300/75">“{guest.quote}”</p>}
                    </div>
                  )}
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                    {guest?.category && <Fact label={t("Category")} value={rules.text(guest.category)} />}
                    <Fact label={t("Average satisfaction")} value={`${Math.round(relationship.totalScore / relationship.visits)}%`} />
                    <Fact label={t("Special requests met")} value={String(history?.requestsMet ?? 0)} />
                    <Fact
                      label={t("Favorite dish")}
                      value={favorite ? t("{name} ({count}×)", { name: dish(favorite[0]), count: favorite[1] }) : "–"}
                    />
                    <Fact label={t("Last visit")} value={t("Day {day}", { day: relationship.lastDay })} />
                    <Fact label={t("Best dish")} value={history ? `${dish(history.bestDish)} (${history.bestScore})` : "–"} />
                    <Fact label={t("Worst dish")} value={history ? `${dish(history.worstDish)} (${history.worstScore})` : "–"} />
                  </dl>
                  {history && history.history.length > 0 && (
                    <table className="w-full text-left tabular-nums">
                      <caption className="pb-0.5 text-left text-[0.62rem] text-cream-300/70">{t("Recent visits")}</caption>
                      <tbody>
                        {[...history.history].reverse().slice(0, 6).map((visit, index) => (
                          <tr key={index} className="border-t border-white/5">
                            <td className="w-14 py-0.5 align-top text-cream-300/75">{t("Day {day}", { day: visit.day })}</td>
                            <td className="py-0.5 leading-snug text-cream-100/90">{dish(visit.dish)}</td>
                            <td className="w-10 py-0.5 text-right align-top">{visit.score}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
