import type { Ruleset } from "../../domain/configuration/configTypes";
import { MAX_GUESTS, scoreParts, type GuestTest } from "../../domain/laboratory";
import { useExperimentStore } from "../../stores/experimentStore";
import { CustomerSprite } from "../../sprites/sprites";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { AddSelect } from "../configuration/controls";
import { GradeStamp, TargetFlavorChips } from "../ui/FlavorUI";

const signed = (value: number) => (value > 0 ? `+${value}` : String(value).replace("-", "−"));

/** Pick guests, and see what each of them thinks of the same dish. */
export function GuestResults({ rules, tests, baseline }: { rules: Ruleset; tests: GuestTest[]; baseline: GuestTest[] | null }) {
  const { guestIds, focusId } = useExperimentStore();
  const { toggleGuest, focus, newCravings } = useExperimentStore.getState();
  const free = rules.customers.filter((guest) => !guestIds.includes(guest.id));
  const missing = guestIds.filter((id) => !rules.customerById[id]);
  const before = new Map(baseline?.map((test) => [test.guest.id, test.evaluation?.score]));
  return (
    <section className="pixel-panel-soft" aria-label={t("Tasting guests")}>
      <header className="flex flex-wrap items-center gap-1.5 border-b border-black/40 px-2.5 py-1.5">
        <h3 className="mr-auto font-pixel text-[0.9rem] font-bold text-ember-300">{t("Tasting guests")}</h3>
        {free.length > 0 && guestIds.length - missing.length < MAX_GUESTS && (
          <AddSelect
            className="w-36"
            label={t("Invite a guest")}
            placeholder={t("Invite…")}
            options={free.map((guest) => ({ value: guest.id, label: guest.name }))}
            onAdd={(id) => toggleGuest(id, missing)}
          />
        )}
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={newCravings}>
          <PixelIcon name="sparkle" size={8} />
          {t("New cravings")}
        </button>
      </header>
      {tests.length === 0 && <p className="px-2.5 py-3 text-[0.76rem] text-cream-300/80">{t("Invite a guest to taste the dish.")}</p>}
      <ul className="grid gap-1.5 p-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(9.5rem, 1fr))" }}>
        {tests.map(({ guest, target, evaluation }) => {
          const active = guest.id === focusId;
          const old = before.get(guest.id);
          const difference = evaluation && old !== undefined ? evaluation.score - old : 0;
          return (
            <li key={guest.id} className={`relative border-2 ${active ? "border-ember-400/70 bg-ember-400/8" : "border-black/50 bg-black/15"}`}>
              <button type="button" aria-pressed={active} className="focus-ring block h-full w-full space-y-1 p-2 text-left" onClick={() => focus(guest.id)}>
                <span className="flex items-center gap-1.5">
                  <CustomerSprite variant={guest.sprite} outfit={guest.outfit} drawing={guest.drawing} size={26} />
                  <span className="min-w-0 pr-3">
                    <span className="line-clamp-2 text-[0.74rem] font-bold leading-tight text-cream-100">{guest.name}</span>
                    <span className="line-clamp-2 text-[0.62rem] leading-tight text-cream-300/75">{guest.title}</span>
                  </span>
                </span>
                <span className="block">
                  <TargetFlavorChips target={target} limit={3} size={8} />
                </span>
                {evaluation && (
                  <span className="flex items-center gap-1.5">
                    <span className="font-arcade text-[0.8rem] text-cream-100">{evaluation.score}</span>
                    <GradeStamp grade={evaluation.grade} size="sm" />
                  </span>
                )}
                {difference !== 0 && (
                  <span className="block text-[0.64rem] text-cream-200/85">
                    {t("{difference} compared with the original rules", { difference: signed(difference) })}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="focus-ring absolute right-1 top-1 p-1 text-cream-300/60 hover:text-tomato-400"
                aria-label={t("Remove {name}", { name: guest.name })}
                onClick={() => toggleGuest(guest.id)}
              >
                <PixelIcon name="close" size={7} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Why the chosen guest gave this score. */
export function ScoreDetails({ test, rules }: { test: GuestTest; rules: Ruleset }) {
  const { guest, target, evaluation } = test;
  if (!evaluation) return null;
  const { flavors } = evaluation.calculation;
  const parts = scoreParts(evaluation);
  const sum = parts.reduce((total, part) => total + part.value, 0);
  return (
    <section className="pixel-panel-soft" aria-label={t("Why {name} gave this score", { name: guest.name })}>
      <header className="border-b border-black/40 px-2.5 py-1.5">
        <h3 className="font-pixel text-[0.9rem] font-bold text-ember-300">{t("Why {name} gave this score", { name: guest.name })}</h3>
      </header>
      <div className="grid gap-3 p-2.5 text-[0.72rem] md:grid-cols-2">
        <table className="w-full self-start tabular-nums">
          <caption className="pb-1 text-left font-bold text-cream-100/90">{t("Wanted and tasted")}</caption>
          <thead>
            <tr className="text-right text-cream-300/80">
              <th className="py-0.5 text-left font-normal">{t("Flavor")}</th>
              <th className="py-0.5 font-normal">{t("Wanted")}</th>
              <th className="py-0.5 font-normal">{t("Dish")}</th>
              <th className="py-0.5 font-normal">{t("Off by")}</th>
              <th className="py-0.5 font-normal">{t("Weight")}</th>
            </tr>
          </thead>
          <tbody>
            {rules.flavorOrder.map((flavor) => {
              const { min, max, weight } = target[flavor];
              const value = flavors[flavor];
              const off = value < min ? value - min : value > max ? value - max : 0;
              return (
                <tr key={flavor} className="border-t border-white/8 text-right">
                  <th scope="row" className="py-0.5 text-left font-normal text-cream-200/90">
                    {rules.flavors[flavor].label}
                  </th>
                  <td>{min === max ? min : `${min}–${max}`}</td>
                  <td>{value}</td>
                  <td className={off === 0 ? "text-sage-300" : "font-bold text-ember-300"}>{off === 0 ? "✓" : signed(off)}</td>
                  <td className="text-cream-300/80">{weight.toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div>
          <h4 className="pb-1 font-bold text-cream-100/90">{t("How the score adds up")}</h4>
          <ul className="space-y-0.5">
            {parts.map((part, index) => (
              <li key={`${part.label}-${index}`} className="flex justify-between gap-3">
                <span className="text-cream-200/85">{t(part.label)}</span>
                <span className="tabular-nums">{index === 0 ? part.value : signed(part.value)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-3 border-t border-white/15 pt-1 font-bold">
              <span>{t("Final score")}</span>
              <span className="tabular-nums">{evaluation.score}</span>
            </li>
          </ul>
          {sum !== evaluation.score && (
            <p className="mt-1 text-[0.66rem] text-cream-300/75">
              {sum > 100 || sum < 0
                ? t("Scores stay between 0 and 100.")
                : t("A flawless flavor match always counts as a perfect dish.")}
            </p>
          )}
          <p className="mt-2 border-l-2 border-white/15 pl-2 italic leading-snug text-cream-200/85">“{evaluation.customerReaction}”</p>
          <p className="mt-1 leading-snug text-cream-300/80">{evaluation.feedback}</p>
        </div>
      </div>
    </section>
  );
}
