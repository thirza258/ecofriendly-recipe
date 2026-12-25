import type { LedgerDay } from "../../domain/types";
import { COST_LABELS, type CostKey } from "../../domain/bookkeeping";
import { formatCoins } from "../../domain/config";
import { t } from "../../i18n";

type AmountKey = Exclude<keyof LedgerDay, "day" | "byGuest" | "byDish">;

const INCOME: Array<{ key: AmountKey; label: string }> = [
  { key: "sales", label: "Dish sales" },
  { key: "tips", label: "Tips" },
  { key: "otherIncome", label: "Other income" },
];

/** Income and costs of a configured game's day. Lines without an amount are left out. */
export function ProfitLines({ entry }: { entry: LedgerDay }) {
  const income = INCOME.filter(({ key }) => key === "sales" || entry[key] !== 0);
  const costs = (Object.keys(COST_LABELS) as CostKey[]).filter(
    (key) => key === "ingredients" || key === "salaries" || entry[key] !== 0,
  );
  return (
    <>
      {income.map(({ key, label }) => (
        <div key={key} className="flex items-center justify-between">
          <span className="text-cream-300/60">{t(label)}</span>
          <span className="font-bold text-ember-300">+{formatCoins(entry[key])}</span>
        </div>
      ))}
      {costs.map((key) => (
        <div key={key} className="flex items-center justify-between">
          <span className="text-cream-300/60">{t(COST_LABELS[key])}</span>
          <span className="font-bold text-tomato-400">−{formatCoins(entry[key])}</span>
        </div>
      ))}
    </>
  );
}
