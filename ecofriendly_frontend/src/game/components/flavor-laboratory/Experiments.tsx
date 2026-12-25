import { useState } from "react";
import type { Ruleset } from "../../domain/configuration/configTypes";
import { MAX_COMPARED, recipeText, type Experiment } from "../../domain/laboratory";
import { GRADE_LABELS } from "../../domain/flavorEngine";
import { useExperimentStore } from "../../stores/experimentStore";
import { PixelIcon } from "../../sprites/icons";
import { getLanguage, t } from "../../i18n";
import { ConfirmDialog } from "../ui/Modal";

const average = ({ results }: Experiment) =>
  results.length > 0 ? Math.round(results.reduce((sum, result) => sum + result.score, 0) / results.length) : 0;

const when = (iso: string) => new Date(iso).toLocaleString(getLanguage(), { dateStyle: "short", timeStyle: "short" });

function Comparison({ experiments, rules }: { experiments: Experiment[]; rules: Ruleset }) {
  const guests = new Map(experiments.flatMap((entry) => entry.results.map((result) => [result.guestId, result.name] as const)));
  const row = (label: string, value: (entry: Experiment) => string, best?: (entry: Experiment) => number | undefined) => {
    const top = best ? Math.max(...experiments.map((entry) => best(entry) ?? -1)) : -1;
    return (
      <tr key={label} className="border-t border-white/8 align-top">
        <th scope="row" className="whitespace-nowrap px-2 py-1 text-left font-normal text-cream-300/80">
          {label}
        </th>
        {experiments.map((entry) => (
          <td key={entry.id} className={`px-2 py-1 ${best && top >= 0 && best(entry) === top ? "font-bold text-ember-300" : "text-cream-100/90"}`}>
            {value(entry)}
          </td>
        ))}
      </tr>
    );
  };
  return (
    <section className="pixel-panel-soft overflow-x-auto" aria-label={t("Comparison")}>
      <table className="w-full min-w-[30rem] text-[0.72rem]">
        <caption className="border-b border-black/40 px-2.5 py-1.5 text-left font-pixel text-[0.9rem] font-bold text-ember-300">{t("Comparison")}</caption>
        <thead>
          <tr>
            <td />
            {experiments.map((entry) => (
              <th key={entry.id} className="px-2 py-1 text-left text-cream-100">
                {entry.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row(t("Rules"), (entry) => entry.profileName)}
          {row(t("Ingredients"), recipeText)}
          {row(t("Freshness"), (entry) => entry.recipe.map((item) => `${item.freshness}%`).join(", "))}
          {rules.visibleFlavors.map((flavor) => row(rules.flavors[flavor].label, (entry) => String(entry.flavors[flavor])))}
          {row(t("Dish quality"), (entry) => `${Math.round(entry.quality * 100)}%`, (entry) => entry.quality)}
          {row(t("Pairings"), (entry) => entry.synergies.join(", ") || "–")}
          {row(t("Conflicts"), (entry) => entry.conflicts.join(", ") || "–")}
          {[...guests].map(([id, name]) =>
            row(
              name,
              (entry) => {
                const result = entry.results.find((item) => item.guestId === id);
                return result ? `${result.score} · ${GRADE_LABELS[result.grade]}` : "–";
              },
              (entry) => entry.results.find((item) => item.guestId === id)?.score,
            ),
          )}
          {row(t("Average score"), (entry) => String(average(entry)), average)}
        </tbody>
      </table>
    </section>
  );
}

/** Saved experiments, and a side-by-side comparison of the ones picked. */
export function Experiments({ rules, onRepeat }: { rules: Ruleset; onRepeat: () => void }) {
  const { experiments, compared } = useExperimentStore();
  const { toggleCompared, remove, repeat } = useExperimentStore.getState();
  const [doomed, setDoomed] = useState<Experiment | null>(null);
  if (experiments.length === 0) {
    return <p className="pixel-inset px-3 py-6 text-center text-[0.76rem] text-cream-300/80">{t("Save an experiment on the bench, and it will be kept here.")}</p>;
  }
  const chosen = compared.map((id) => experiments.find((entry) => entry.id === id)).filter((entry): entry is Experiment => Boolean(entry));
  return (
    <div className="space-y-3">
      <p className="text-[0.72rem] text-cream-300/80">{t("Tick up to {count} experiments to compare them.", { count: MAX_COMPARED })}</p>
      {chosen.length > 1 && <Comparison experiments={chosen} rules={rules} />}
      <ul className="pixel-panel-soft divide-y divide-white/8">
        {experiments.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 text-[0.74rem]">
            <input
              type="checkbox"
              checked={compared.includes(entry.id)}
              aria-label={t("Compare {name}", { name: entry.name })}
              onChange={() => toggleCompared(entry.id)}
            />
            <div className="min-w-[12rem] flex-1">
              <div className="font-bold text-cream-100">{entry.name}</div>
              <div className="text-[0.68rem] text-cream-200/80">{recipeText(entry)}</div>
              <div className="text-[0.64rem] text-cream-300/70">
                {when(entry.createdAt)} · {entry.profileName}
              </div>
            </div>
            <div className="flex-none text-right text-[0.7rem] tabular-nums text-cream-200/85">
              {t("Average {score}", { score: average(entry) })}
              <div className="text-[0.64rem] text-cream-300/70">{entry.results.map((result) => `${result.name} ${result.score}`).join(", ")}</div>
            </div>
            <div className="flex flex-none gap-1">
              <button
                type="button"
                className="pixel-btn pixel-btn-sm"
                aria-label={t("Repeat {name}", { name: entry.name })}
                onClick={() => {
                  repeat(entry);
                  onRepeat();
                }}
              >
                {t("Repeat")}
              </button>
              <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" aria-label={t("Delete {name}", { name: entry.name })} onClick={() => setDoomed(entry)}>
                <PixelIcon name="trash" size={9} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={doomed !== null}
        title={t("Delete {name}?", { name: doomed?.name ?? "" })}
        message={t("The experiment will be removed. This cannot be undone.")}
        confirmLabel={t("Delete")}
        tone="danger"
        icon="trash"
        onCancel={() => setDoomed(null)}
        onConfirm={() => {
          if (doomed) remove(doomed.id);
          setDoomed(null);
        }}
      />
    </div>
  );
}
