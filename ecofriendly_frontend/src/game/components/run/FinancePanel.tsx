import { useMemo, useState } from "react";
import { COST_LABELS, inventoryValue, monthlyReports, summarizeLedger } from "../../domain/bookkeeping";
import { formatCoins } from "../../domain/config";
import { ledgerTotals } from "../../domain/economy";
import { dishNameFromKey } from "../../domain/orders";
import { useGameStore } from "../../stores/gameStore";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";
import { BarList, LineChart } from "../ui/charts";
import { SERIES_COLORS } from "../ui/chartScale";
import { ProfitLines } from "./ProfitLines";

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: Infinity, label: "Everything" },
] as const;

const signed = (value: number) => `${value > 0 ? "+" : ""}${formatCoins(value)}`;

function Tile({ label, value, tone = "text-cream-100" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="border border-white/10 bg-black/15 px-2 py-1">
      <div className="text-[0.62rem] text-cream-300/75">{label}</div>
      <div className={`text-[0.9rem] font-bold tabular-nums leading-tight ${tone}`}>{value}</div>
    </div>
  );
}

/** Books of a configured game: today, trends, costs, best sellers, and months. */
export function FinancePanel() {
  const progress = useGameStore((state) => state.progress);
  const rules = useRules();
  const [range, setRange] = useState<number>(7);
  const ledger = progress?.ext?.ledger;
  const summary = useMemo(() => summarizeLedger((ledger ?? []).slice(range === Infinity ? 0 : -range)), [ledger, range]);
  const months = useMemo(() => monthlyReports(ledger ?? []), [ledger]);
  if (!progress?.ext || !ledger) return null;
  const { today } = progress.ext;
  const shown = ledger.slice(range === Infinity ? 0 : -range);
  const days = shown.map((entry) => t("Day {day}", { day: entry.day }));
  const best = (items: ReadonlyArray<{ id: string; label: string; value: number }>) =>
    items.length > 0 ? items.slice(0, 6) : null;
  const guests = best(
    summary.byGuest.map(({ id, amount }) => ({ id, label: rules.customerById[id]?.name ?? id, value: amount })),
  );
  const dishes = best(
    summary.byDish.map(({ name, amount }) => ({ id: name, label: dishNameFromKey(name, rules), value: amount })),
  );
  const heading = (text: string) => <h3 className="font-pixel text-[0.86rem] font-bold text-ember-300">{text}</h3>;

  return (
    <div className="custom-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-2.5">
      <section className="pixel-panel-soft space-y-1 p-2 text-[0.72rem]" aria-label={t("Today so far")}>
        {heading(t("Today so far"))}
        <ProfitLines entry={today} />
        <div className="flex justify-between border-t border-white/10 pt-1">
          <span className="text-cream-200/85">{t("Before the evening's bills")}</span>
          <strong className="tabular-nums">{signed(ledgerTotals(today).profit)}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-cream-200/85">{t("Ingredients in store")}</span>
          <strong className="tabular-nums">{formatCoins(inventoryValue(progress, rules))}</strong>
        </div>
      </section>
      {ledger.length === 0 ? (
        <p className="text-[0.74rem] text-cream-300/75">{t("Trends and reports appear after the first closed day.")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1">
            {RANGES.map((entry) => (
              <button
                key={entry.label}
                type="button"
                aria-pressed={range === entry.days}
                className={`pixel-chip ${range === entry.days ? "pixel-chip-active" : ""}`}
                onClick={() => setRange(entry.days)}
              >
                {t(entry.label)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            <Tile label={t("Income")} value={formatCoins(summary.income)} />
            <Tile label={t("Costs")} value={formatCoins(summary.costs)} />
            <Tile label={t("Profit")} value={signed(summary.profit)} tone={summary.profit < 0 ? "text-tomato-400" : "text-sage-300"} />
            <Tile label={t("Operating margin")} value={`${summary.margin}%`} />
            <Tile label={t("Waste")} value={formatCoins(summary.wasteCost)} />
            <Tile label={t("Investments")} value={formatCoins(summary.investments)} />
          </div>
          <LineChart
            title={t("Income and costs per day")}
            labels={days}
            format={formatCoins}
            series={[
              { label: t("Income"), color: SERIES_COLORS.first, values: shown.map((entry) => ledgerTotals(entry).income) },
              { label: t("Costs"), color: SERIES_COLORS.second, values: shown.map((entry) => ledgerTotals(entry).costs) },
            ]}
          />
          <LineChart
            title={t("Value of stored ingredients")}
            labels={days}
            format={formatCoins}
            height={110}
            series={[{ label: t("Value"), color: SERIES_COLORS.first, values: shown.map((entry) => entry.inventoryValue) }]}
          />
          <section className="space-y-1" aria-label={t("Where the money went")}>
            {heading(t("Where the money went"))}
            <BarList
              label={t("Where the money went")}
              format={formatCoins}
              items={summary.breakdown
                .filter((entry) => entry.amount > 0)
                .map((entry) => ({ id: entry.key, label: t(COST_LABELS[entry.key]), value: entry.amount }))}
            />
          </section>
          {guests && (
            <section className="space-y-1" aria-label={t("Income by guest")}>
              {heading(t("Income by guest"))}
              <BarList label={t("Income by guest")} format={formatCoins} items={guests} />
            </section>
          )}
          {dishes && (
            <section className="space-y-1" aria-label={t("Income by dish")}>
              {heading(t("Income by dish"))}
              <BarList label={t("Income by dish")} format={formatCoins} items={dishes} />
            </section>
          )}
          <section aria-label={t("Monthly reports")}>
            {heading(t("Monthly reports"))}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[20rem] text-[0.7rem] tabular-nums">
                <thead>
                  <tr className="text-right text-cream-300/75">
                    <th className="py-0.5 text-left font-normal">{t("Days")}</th>
                    <th className="py-0.5 font-normal">{t("Income")}</th>
                    <th className="py-0.5 font-normal">{t("Costs")}</th>
                    <th className="py-0.5 font-normal">{t("Profit")}</th>
                    <th className="py-0.5 font-normal">{t("Margin")}</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map(({ month, from, to, summary: totals }) => (
                    <tr key={month} className="border-t border-white/8 text-right">
                      <td className="py-0.5 text-left">
                        {from}–{to}
                      </td>
                      <td>{formatCoins(totals.income)}</td>
                      <td>{formatCoins(totals.costs)}</td>
                      <td className={totals.profit < 0 ? "text-tomato-400" : "text-sage-300"}>{signed(totals.profit)}</td>
                      <td>{totals.margin}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
