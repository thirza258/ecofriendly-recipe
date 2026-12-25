import type { PreviewRow } from "../../domain/preview";
import { t } from "../../i18n";

/** Values before and after the edits. One column is enough while nothing differs. */
export function PreviewTable({ rows, title }: { rows: readonly PreviewRow[]; title: string }) {
  if (rows.length === 0) return null;
  const changed = rows.some((row) => row.before !== row.after);
  return (
    <table className="w-full text-[0.7rem] leading-snug">
      <caption className="pb-1 text-left font-bold text-cream-100/90">{title}</caption>
      {changed && (
        <thead>
          <tr className="text-left text-cream-300/65">
            <th className="font-normal">
              <span className="sr-only">{t("What")}</span>
            </th>
            <th className="px-1 text-right font-normal">{t("Original")}</th>
            <th className="text-right font-normal">{t("Now")}</th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((row) => {
          const differs = row.before !== row.after;
          return (
            <tr key={row.label} className="border-t border-white/8 align-top">
              <th scope="row" className="py-1 pr-1 text-left font-normal text-cream-200/80">
                {row.label}
              </th>
              {changed && <td className="px-1 py-1 text-right text-cream-300/70">{row.before}</td>}
              <td className={`py-1 text-right ${differs ? "font-bold text-ember-300" : "text-cream-100/90"}`}>{row.after}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
