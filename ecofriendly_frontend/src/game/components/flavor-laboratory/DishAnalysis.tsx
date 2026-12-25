import { useMemo } from "react";
import type { Ruleset } from "../../domain/configuration/configTypes";
import { explainDish, type DishStep } from "../../domain/flavorEngine";
import { usableRecipe } from "../../domain/laboratory";
import type { FlavorKey, FlavorTarget, FlavorVector, RecipeItemInput } from "../../domain/types";
import { t } from "../../i18n";
import { Radar } from "../ui/charts";
import { SERIES_COLORS } from "../ui/chartScale";

const signed = (value: number, digits = 1) => {
  const text = String(Number(value.toFixed(digits)));
  return value > 0 ? `+${text}` : text.replace("-", "−");
};

const KIND_WORDS: Record<DishStep["kind"], string> = {
  base: "Base",
  ingredient: "Ingredient",
  world: "Event",
  effect: "Special effect",
  synergy: "Pairing",
  conflict: "Conflict",
  rounding: "Rounding",
};

/** Only names written by the game itself need translating here. */
const stepName = (step: DishStep) => (step.kind === "base" || step.kind === "rounding" || step.kind === "world" ? t(step.label) : step.label);

/** Gains in one hue and losses in the other, stronger for larger changes. The sign is always written out. */
function tint(value: number, largest: number): string | undefined {
  if (value === 0) return undefined;
  const strength = Math.round((0.12 + 0.5 * Math.min(1, Math.abs(value) / largest)) * 255);
  return `${value > 0 ? SERIES_COLORS.first : SERIES_COLORS.second}${strength.toString(16).padStart(2, "0")}`;
}

function ContributionTable({ steps, totals, rules }: { steps: DishStep[]; totals: FlavorVector; rules: Ruleset }) {
  const flavors = rules.visibleFlavors;
  const largest = Math.max(1, ...steps.flatMap((step) => flavors.map((flavor) => Math.abs(step.change[flavor] ?? 0))));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[26rem] text-[0.7rem] tabular-nums">
        <caption className="sr-only">{t("Where each flavor comes from")}</caption>
        <thead>
          <tr className="text-cream-300/80">
            <th className="px-2 py-1 text-left font-normal">{t("Source")}</th>
            {flavors.map((flavor) => (
              <th key={flavor} className="px-1 py-1 text-right font-normal">
                {rules.flavors[flavor].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {steps.map((step, index) => (
            <tr key={`${step.kind}-${step.id}-${index}`} className="border-t border-white/8">
              <th scope="row" className="px-2 py-1 text-left font-normal">
                <span className="text-cream-100/90">{stepName(step)}</span>
                {step.kind !== "rounding" && step.kind !== "base" && (
                  <span className="ml-1.5 text-[0.62rem] text-cream-300/70">{t(KIND_WORDS[step.kind])}</span>
                )}
              </th>
              {flavors.map((flavor) => {
                const value = step.change[flavor] ?? 0;
                return (
                  <td key={flavor} className="px-1 py-1 text-right text-cream-100" style={{ background: tint(value, largest) }}>
                    {value === 0 ? <span className="text-cream-300/40">·</span> : signed(value)}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-t-2 border-white/20 font-bold">
            <th scope="row" className="px-2 py-1 text-left">
              {t("In the dish")}
            </th>
            {flavors.map((flavor) => (
              <td key={flavor} className="px-1 py-1 text-right">
                {totals[flavor]}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Flavor shape, the source of every point, pairings, conflicts, and quality. */
export function DishAnalysis({ recipe, target, targetName, rules }: { recipe: RecipeItemInput[]; target: FlavorTarget | null; targetName: string; rules: Ruleset }) {
  const usable = useMemo(() => usableRecipe(recipe, rules), [recipe, rules]);
  const { calculation, trace } = useMemo(() => explainDish(usable, rules), [usable, rules]);
  if (usable.length === 0) return null;
  const flavors = rules.visibleFlavors;
  const highest = Math.max(5, ...flavors.map((flavor) => rules.flavors[flavor].max));
  const edge = (side: "min" | "max") =>
    Object.fromEntries(flavors.map((flavor) => [flavor, target?.[flavor][side] ?? 0])) as Record<FlavorKey, number>;
  return (
    <section className="pixel-panel-soft" aria-label={t("Dish analysis")}>
      <header className="border-b border-black/40 px-2.5 py-1.5">
        <h3 className="font-pixel text-[0.9rem] font-bold text-ember-300">{t("Dish analysis")}</h3>
      </header>
      <div className="grid gap-3 p-2.5 sm:grid-cols-[minmax(11rem,15rem)_1fr]">
        <figure className="m-0">
          <Radar
            label={t("Flavor shape of the dish. The numbers are in the table beside it.")}
            axes={flavors.map((flavor) => ({ key: flavor, label: rules.flavors[flavor].label }))}
            max={highest}
            shapes={[
              ...(target ? [{ id: "wanted", color: SERIES_COLORS.second, values: edge("max"), low: edge("min") }] : []),
              { id: "dish", color: SERIES_COLORS.first, values: calculation.flavors },
            ]}
          />
          <figcaption className="flex flex-wrap justify-center gap-x-3 text-[0.66rem] text-cream-200/80">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-[2px] w-4" style={{ background: SERIES_COLORS.first }} />
              {t("This dish")}
            </span>
            {target && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2.5 w-4 opacity-60" style={{ background: SERIES_COLORS.second }} />
                {t("Wanted by {name}", { name: targetName })}
              </span>
            )}
          </figcaption>
        </figure>
        <div className="min-w-0 space-y-3">
          <ContributionTable steps={trace.steps} totals={calculation.flavors} rules={rules} />
          <div className="grid gap-3 text-[0.72rem] md:grid-cols-2">
            <div>
              <h4 className="mb-1 font-bold text-cream-100/90">
                {t("Dish quality")}: {Math.round(calculation.quality * 100)}%
              </h4>
              <ul className="space-y-0.5">
                {trace.qualityParts.map((part) => (
                  <li key={part.label} className="flex justify-between gap-3">
                    <span className="text-cream-200/85">{t(part.label)}</span>
                    <span className="tabular-nums">{signed(part.value * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-cream-100/90">{t("Pairings and conflicts")}</h4>
              {calculation.synergies.length + calculation.conflicts.length === 0 && <p className="text-cream-300/75">{t("None in this dish.")}</p>}
              {calculation.synergies.map((hit) => (
                <p key={hit.id} className="leading-snug">
                  <strong className="text-sage-300">{hit.label}</strong> <span className="text-cream-200/80">{hit.description}</span>
                </p>
              ))}
              {calculation.conflicts.map((hit) => (
                <p key={hit.id} className="leading-snug">
                  <strong className="text-tomato-400">{hit.label}</strong> <span className="text-cream-200/80">{hit.description}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
