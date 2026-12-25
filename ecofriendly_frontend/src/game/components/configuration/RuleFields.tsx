import type { RuleCondition, RuleEffect, RuleScale, RuleTrigger } from "../../domain/types";
import {
  RULE_LIMITS,
  RULE_OPERATORS,
  RULE_SCALES,
  RULE_SUBJECTS,
  RULE_TARGETS,
  operatorsFor,
  type SubjectInfo,
  type TargetInfo,
} from "../../domain/configuration/ruleEngine";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { ChoiceControl, NumberControl, TextControl, type ChoiceOption } from "./controls";
import { refOptions, useEditor } from "./editor";

const optionsOf = (table: Readonly<Record<string, { label: string; triggers: readonly RuleTrigger[] }>>, trigger: RuleTrigger): ChoiceOption[] =>
  Object.entries(table)
    .filter(([, info]) => info.triggers.includes(trigger))
    .map(([value, info]) => ({ value, label: t(info.label) }));

const TIERS: ChoiceOption[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

/** Offer to add an entry, up to the limit the engine evaluates. */
function AddButton({ label, count, limit, onClick }: { label: string; count: number; limit: number; onClick: () => void }) {
  if (count >= limit) return <p className="text-[0.66rem] text-cream-300/60">{t("At most {count} are allowed.", { count: limit })}</p>;
  return (
    <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClick}>
      <PixelIcon name="plus" size={8} />
      {label}
    </button>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm flex-none" aria-label={label} onClick={onClick}>
      <PixelIcon name="trash" size={9} />
    </button>
  );
}

const firstValue = (info: SubjectInfo | undefined, refs: (kind: NonNullable<SubjectInfo["ref"]>) => ChoiceOption[]): number | string => {
  if (!info) return 0;
  if (info.kind === "flag") return 1;
  if (info.kind === "ref" && info.ref) return refs(info.ref)[0]?.value ?? "";
  if (info.kind === "tier") return "beginner";
  if (info.kind === "tag") return "";
  return Math.max(info.min ?? 0, Math.min(info.max ?? 1, 1));
};

export function ConditionsField({
  value,
  trigger,
  onChange,
}: {
  value: readonly RuleCondition[];
  trigger: RuleTrigger;
  onChange: (value: RuleCondition[]) => void;
}) {
  const { snapshot } = useEditor();
  const subjects = optionsOf(RULE_SUBJECTS, trigger);
  const refs = (kind: NonNullable<SubjectInfo["ref"]>) => refOptions(snapshot, kind);
  const replace = (index: number, next: RuleCondition) => onChange(value.map((entry, place) => (place === index ? next : entry)));
  return (
    <div className="w-full space-y-1.5">
      {value.length === 0 && <p className="text-[0.68rem] text-cream-300/65">{t("No conditions: this always applies.")}</p>}
      {value.map((condition, index) => {
        const info: SubjectInfo | undefined = RULE_SUBJECTS[condition.subject];
        const name = t("Condition {number}", { number: index + 1 });
        return (
          <div key={index} className="flex flex-wrap items-center gap-1.5 border border-white/8 bg-black/15 p-1.5" role="group" aria-label={name}>
            <ChoiceControl
              value={condition.subject}
              options={subjects}
              label={t("{name}: what to check", { name })}
              className="min-w-[9rem] flex-1"
              onChange={(subject) => {
                const next = RULE_SUBJECTS[subject];
                const op = operatorsFor(next).includes(condition.op) ? condition.op : operatorsFor(next)[0];
                // Keep the number when both subjects are plain numbers.
                const keep = next?.kind === info?.kind && info?.kind === "number";
                replace(index, { subject, op, value: keep ? condition.value : firstValue(next, refs) });
              }}
            />
            {info?.kind === "flag" ? (
              <ChoiceControl
                value={String(condition.value)}
                options={[
                  { value: "1", label: t("yes") },
                  { value: "0", label: t("no") },
                ]}
                label={t("{name}: value", { name })}
                className="w-20"
                onChange={(next) => replace(index, { ...condition, op: "==", value: Number(next) })}
              />
            ) : (
              <>
                <ChoiceControl
                  value={condition.op}
                  options={operatorsFor(info).map((op) => ({ value: op, label: t(RULE_OPERATORS[op]) }))}
                  label={t("{name}: comparison", { name })}
                  className="w-28"
                  onChange={(op) => replace(index, { ...condition, op: op as RuleCondition["op"] })}
                />
                {info?.kind === "ref" && info.ref ? (
                  <ChoiceControl
                    value={String(condition.value)}
                    options={refs(info.ref)}
                    label={t("{name}: value", { name })}
                    className="min-w-[7rem] flex-1"
                    onChange={(next) => replace(index, { ...condition, value: next })}
                  />
                ) : info?.kind === "tier" ? (
                  <ChoiceControl
                    value={String(condition.value)}
                    options={TIERS.map((tier) => ({ ...tier, label: t(tier.label) }))}
                    label={t("{name}: value", { name })}
                    className="w-32"
                    onChange={(next) => replace(index, { ...condition, value: next })}
                  />
                ) : info?.kind === "tag" ? (
                  <span className="min-w-[7rem] flex-1">
                    <TextControl
                      value={String(condition.value)}
                      max={24}
                      label={t("{name}: value", { name })}
                      onChange={(next) => replace(index, { ...condition, value: next })}
                    />
                  </span>
                ) : (
                  <span className={info?.kind === "clock" ? "min-w-[9rem] flex-1" : ""}>
                    <NumberControl
                      value={Number(condition.value)}
                      min={info?.min ?? 0}
                      max={Math.max(info?.max ?? 1000, 1)}
                      step={info?.kind === "clock" ? 15 : condition.subject.startsWith("flavor.") ? 0.1 : 1}
                      unit={info?.kind === "clock" ? "clock" : "points"}
                      label={t("{name}: value", { name })}
                      onChange={(next) => replace(index, { ...condition, value: next })}
                    />
                  </span>
                )}
              </>
            )}
            <RemoveButton label={t("Remove {name}", { name })} onClick={() => onChange(value.filter((_, place) => place !== index))} />
          </div>
        );
      })}
      <AddButton
        label={t("Add condition")}
        count={value.length}
        limit={RULE_LIMITS.conditionsPerRule}
        onClick={() => {
          const subject = subjects[0].value;
          const info = RULE_SUBJECTS[subject];
          onChange([...value, { subject, op: operatorsFor(info)[0], value: firstValue(info, refs) }]);
        }}
      />
    </div>
  );
}

const effectKinds = (info: TargetInfo | undefined): ChoiceOption[] => {
  if (!info) return [];
  const kinds: ChoiceOption[] = [];
  if (info.add) kinds.push({ value: "add", label: t("add") });
  if (info.multiply) kinds.push({ value: "multiply", label: t("multiply by") });
  if (info.unlock) kinds.push({ value: "unlock", label: t("unlock") });
  if (info.notify) kinds.push({ value: "notify", label: t("say") });
  return kinds;
};

export function EffectsField({
  value,
  trigger,
  onChange,
}: {
  value: readonly RuleEffect[];
  trigger: RuleTrigger;
  onChange: (value: RuleEffect[]) => void;
}) {
  const { snapshot } = useEditor();
  const targets = optionsOf(RULE_TARGETS, trigger);
  const replace = (index: number, next: RuleEffect) => onChange(value.map((entry, place) => (place === index ? next : entry)));
  const fresh = (target: string): RuleEffect => {
    const info = RULE_TARGETS[target];
    const op = (effectKinds(info)[0]?.value ?? "add") as RuleEffect["op"];
    if (op === "unlock" && info.unlock) return { target, op, value: refOptions(snapshot, info.unlock)[0]?.value ?? "" };
    if (op === "notify") return { target, op, value: t("Something changed today.") };
    return { target, op, value: op === "multiply" ? 1.1 : 1 };
  };
  return (
    <div className="w-full space-y-1.5">
      {value.map((effect, index) => {
        const info: TargetInfo | undefined = RULE_TARGETS[effect.target];
        const name = t("Effect {number}", { number: index + 1 });
        const numeric = effect.op === "add" || effect.op === "multiply";
        const limits = effect.op === "multiply" ? info?.multiply : info?.add;
        return (
          <div key={index} className="flex flex-wrap items-center gap-1.5 border border-white/8 bg-black/15 p-1.5" role="group" aria-label={name}>
            <ChoiceControl
              value={effect.target}
              options={targets}
              label={t("{name}: what to change", { name })}
              className="min-w-[9rem] flex-1"
              onChange={(target) => replace(index, fresh(target))}
            />
            {effectKinds(info).length > 1 && (
              <ChoiceControl
                value={effect.op}
                options={effectKinds(info)}
                label={t("{name}: how to change it", { name })}
                className="w-28"
                onChange={(op) => replace(index, { ...effect, op: op as RuleEffect["op"], value: op === "multiply" ? 1.1 : 1 })}
              />
            )}
            {numeric ? (
              <>
                <NumberControl
                  value={Number(effect.value)}
                  min={limits?.min ?? 0}
                  max={limits?.max ?? 10}
                  step={effect.op === "multiply" || (limits?.max ?? 0) <= 5 ? 0.01 : 1}
                  unit={effect.op === "multiply" ? "factor" : "points"}
                  label={t("{name}: amount", { name })}
                  onChange={(next) => replace(index, { ...effect, value: next })}
                />
                <ChoiceControl
                  value={effect.per ?? "once"}
                  options={Object.entries(RULE_SCALES).map(([key, label]) => ({ value: key, label: t(label) }))}
                  label={t("{name}: how often", { name })}
                  className="w-40"
                  onChange={(per) => {
                    const { per: _previous, ...rest } = effect;
                    void _previous;
                    replace(index, per === "once" ? rest : { ...rest, per: per as RuleScale });
                  }}
                />
              </>
            ) : effect.op === "unlock" && info?.unlock ? (
              <ChoiceControl
                value={String(effect.value)}
                options={refOptions(snapshot, info.unlock)}
                label={t("{name}: what to unlock", { name })}
                className="min-w-[8rem] flex-1"
                onChange={(next) => replace(index, { ...effect, value: next })}
              />
            ) : (
              <span className="min-w-[10rem] flex-1">
                <TextControl
                  value={String(effect.value)}
                  max={160}
                  label={t("{name}: message", { name })}
                  onChange={(next) => replace(index, { ...effect, value: next })}
                />
              </span>
            )}
            <RemoveButton label={t("Remove {name}", { name })} onClick={() => onChange(value.filter((_, place) => place !== index))} />
          </div>
        );
      })}
      <AddButton
        label={t("Add effect")}
        count={value.length}
        limit={RULE_LIMITS.effectsPerRule}
        onClick={() => onChange([...value, fresh(targets[0].value)])}
      />
    </div>
  );
}
