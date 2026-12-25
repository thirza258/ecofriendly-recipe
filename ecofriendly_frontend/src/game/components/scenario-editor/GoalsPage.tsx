import { useMemo } from "react";
import type {
  ConfigIssue,
  FailureType,
  ObjectiveType,
  ScenarioDefinition,
  ScenarioFailure,
  ScenarioObjective,
} from "../../domain/configuration/configTypes";
import { FAILURE_TYPES, OBJECTIVE_TYPES, describeFailure, describeObjective } from "../../domain/goals";
import { MAX_GOALS, SCENARIO_PATH } from "../../domain/scenarios";
import { useRules } from "../../hooks/useRules";
import type { ScenarioFields } from "../../stores/scenarioStore";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { ChoiceControl, NumberControl } from "../configuration/controls";
import { refOptions, useEditor } from "../configuration/editor";

const NO_ISSUES: readonly ConfigIssue[] = [];

function freeId(prefix: string, taken: ReadonlyArray<{ id: string }>): string {
  for (let number = 1; ; number++) {
    const id = `${prefix}_${number}`;
    if (!taken.some((entry) => entry.id === id)) return id;
  }
}

function Issues({ path }: { path: string }) {
  const { issuesAt } = useEditor();
  const issues = issuesAt.get(path) ?? NO_ISSUES;
  return (
    <>
      {issues.map((issue) => (
        <p key={issue.message} role={issue.severity === "error" ? "alert" : undefined} className={`text-[0.7rem] ${issue.severity === "error" ? "text-tomato-400" : "text-ember-300"}`}>
          {issue.message}
        </p>
      ))}
    </>
  );
}

function ObjectiveRow({ objective, onChange, onRemove }: { objective: ScenarioObjective; onChange: (next: ScenarioObjective) => void; onRemove: () => void }) {
  const { snapshot, flash } = useEditor();
  const rules = useRules();
  const info = OBJECTIVE_TYPES[objective.type];
  const path = `${SCENARIO_PATH}goals/${objective.id}`;
  const text = describeObjective(objective, rules);
  return (
    <li data-path={path} className={`space-y-1.5 px-2.5 py-2 ${flash === path ? "bg-ember-400/10" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceControl
          value={objective.type}
          options={Object.entries(OBJECTIVE_TYPES).map(([value, item]) => ({ value, label: t(item.label) }))}
          label={t("Kind of goal")}
          className="w-56"
          onChange={(type) => {
            const next = OBJECTIVE_TYPES[type as ObjectiveType];
            onChange({ ...objective, type: type as ObjectiveType, target: next.default, subject: "" });
          }}
        />
        {info.subject && (
          <ChoiceControl
            value={objective.subject}
            options={refOptions(snapshot, info.subject)}
            label={info.subject === "customer" ? t("Guest") : t("Ingredient")}
            className="w-44"
            onChange={(subject) => onChange({ ...objective, subject })}
          />
        )}
        {info.max > info.min && (
          <NumberControl
            compact
            value={objective.target}
            min={info.min}
            max={info.max}
            step={1}
            unit="count"
            label={t("Amount")}
            onChange={(target) => onChange({ ...objective, target })}
          />
        )}
        <label className="flex items-center gap-1.5 text-[0.72rem] text-cream-200/85">
          <input
            type="checkbox"
            checked={objective.byDay > 0}
            onChange={(event) => onChange({ ...objective, byDay: event.target.checked ? 7 : 0 })}
          />
          {t("Time limit")}
        </label>
        {objective.byDay > 0 && (
          <NumberControl
            compact
            value={objective.byDay}
            min={1}
            max={1000}
            step={1}
            unit="days"
            label={t("Time limit in days")}
            onChange={(byDay) => onChange({ ...objective, byDay })}
          />
        )}
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm ml-auto" aria-label={t("Remove goal: {name}", { name: text })} onClick={onRemove}>
          <PixelIcon name="trash" size={9} />
        </button>
      </div>
      <p className="text-[0.7rem] leading-snug text-cream-300/75">
        <strong className="text-cream-100/90">{text}.</strong> {t(info.help)}
        {info.standing && ` ${t("It has to hold when the scenario ends.")}`}
      </p>
      <Issues path={path} />
    </li>
  );
}

function FailureRow({ failure, onChange, onRemove }: { failure: ScenarioFailure; onChange: (next: ScenarioFailure) => void; onRemove: () => void }) {
  const { flash } = useEditor();
  const info = FAILURE_TYPES[failure.type];
  const path = `${SCENARIO_PATH}failures/${failure.id}`;
  const text = describeFailure(failure);
  return (
    <li data-path={path} className={`space-y-1.5 px-2.5 py-2 ${flash === path ? "bg-ember-400/10" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceControl
          value={failure.type}
          options={Object.entries(FAILURE_TYPES).map(([value, item]) => ({ value, label: t(item.label) }))}
          label={t("Way to lose")}
          className="w-56"
          onChange={(type) => onChange({ ...failure, type: type as FailureType, value: FAILURE_TYPES[type as FailureType].default })}
        />
        {info.max > info.min && (
          <NumberControl
            compact
            value={failure.value}
            min={info.min}
            max={info.max}
            step={1}
            unit="count"
            label={t("Limit")}
            onChange={(value) => onChange({ ...failure, value })}
          />
        )}
        <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm ml-auto" aria-label={t("Remove way to lose: {name}", { name: text })} onClick={onRemove}>
          <PixelIcon name="trash" size={9} />
        </button>
      </div>
      <p className="text-[0.7rem] leading-snug text-cream-300/75">
        <strong className="text-cream-100/90">{text}.</strong> {t(info.help)}
      </p>
      <Issues path={path} />
    </li>
  );
}

const Heading = ({ children }: { children: string }) => (
  <h3 className="border-b border-black/40 bg-black/15 px-2.5 py-1.5 font-pixel text-[0.86rem] font-bold text-ember-300">{children}</h3>
);

/** What wins a scenario and what ends it early. */
export function GoalsPage({ scenario, onChange }: { scenario: ScenarioDefinition; onChange: (fields: ScenarioFields, tag?: string) => void }) {
  const { objectives, failures, winMode } = scenario;
  const nextObjective = useMemo<ObjectiveType>(
    () => (Object.keys(OBJECTIVE_TYPES) as ObjectiveType[]).find((type) => !objectives.some((entry) => entry.type === type)) ?? "earn",
    [objectives],
  );
  const nextFailure = useMemo<FailureType>(
    () => (Object.keys(FAILURE_TYPES) as FailureType[]).find((type) => !failures.some((entry) => entry.type === type)) ?? "days",
    [failures],
  );
  return (
    <div className="space-y-3">
      <Issues path={`${SCENARIO_PATH}goals`} />
      <section className="pixel-panel-soft" aria-label={t("Goals")}>
        <Heading>{t("Goals")}</Heading>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-2.5 py-2 text-[0.74rem] text-cream-200/85">
          {t("The scenario is won when")}
          <ChoiceControl
            value={winMode}
            options={[
              { value: "all", label: t("every goal is met") },
              { value: "any", label: t("one goal is met") },
            ]}
            label={t("Win condition")}
            className="w-44"
            onChange={(value) => onChange({ winMode: value as "all" | "any" })}
          />
        </div>
        <ul className="divide-y divide-white/8">
          {objectives.map((objective) => (
            <ObjectiveRow
              key={objective.id}
              objective={objective}
              onChange={(next) => onChange({ objectives: objectives.map((entry) => (entry === objective ? next : entry)) }, `goal/${objective.id}`)}
              onRemove={() => onChange({ objectives: objectives.filter((entry) => entry !== objective) })}
            />
          ))}
        </ul>
        <div className="p-2">
          <button
            type="button"
            className="pixel-btn pixel-btn-sm"
            disabled={objectives.length >= MAX_GOALS}
            onClick={() =>
              onChange({
                objectives: [
                  ...objectives,
                  { id: freeId("goal", objectives), type: nextObjective, target: OBJECTIVE_TYPES[nextObjective].default, byDay: 0, subject: "" },
                ],
              })
            }
          >
            <PixelIcon name="plus" size={8} />
            {t("Add goal")}
          </button>
        </div>
      </section>
      <section className="pixel-panel-soft" aria-label={t("Ways to lose")}>
        <Heading>{t("Ways to lose")}</Heading>
        {failures.length === 0 && <p className="px-2.5 py-2 text-[0.74rem] text-cream-300/75">{t("Nothing ends this scenario early.")}</p>}
        <ul className="divide-y divide-white/8">
          {failures.map((failure) => (
            <FailureRow
              key={failure.id}
              failure={failure}
              onChange={(next) => onChange({ failures: failures.map((entry) => (entry === failure ? next : entry)) }, `failure/${failure.id}`)}
              onRemove={() => onChange({ failures: failures.filter((entry) => entry !== failure) })}
            />
          ))}
        </ul>
        <div className="p-2">
          <button
            type="button"
            className="pixel-btn pixel-btn-sm"
            disabled={failures.length >= MAX_GOALS}
            onClick={() =>
              onChange({
                failures: [...failures, { id: freeId("failure", failures), type: nextFailure, value: FAILURE_TYPES[nextFailure].default }],
              })
            }
          >
            <PixelIcon name="plus" size={8} />
            {t("Add way to lose")}
          </button>
        </div>
      </section>
    </div>
  );
}
