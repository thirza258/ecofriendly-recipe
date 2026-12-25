import { useState } from "react";
import { skillStatus } from "../../domain/service";
import { skillDescription, skillSummary } from "../../domain/effectText";
import { modifierSources } from "../../domain/world";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";
import { ModifierList } from "../ui/ModifierList";
import { onDemand } from "../ui/onDemand";
import { GoalList } from "./GoalList";

const RulesDialog = onDemand("dialog", () => import("./RulesDialog").then((module) => module.RulesDialog));

const NODE_WORDS = {
  learned: "Learned",
  available: "Learn",
  expensive: "Learn",
  locked: "Locked",
} as const;

function SkillPaths() {
  const progress = useGameStore((state) => state.progress);
  const learnSkill = useGameStore((state) => state.learnSkill);
  const rules = useRules();
  if (!progress?.ext) return null;
  const { skillPoints, skills } = progress.ext;
  const trees = rules.params.progression.trees ? rules.trees : [];
  // Skills stay in effect when newer rules no longer offer their path.
  const open = new Set(trees.map((tree) => tree.id));
  const kept = skills.flatMap((id) => {
    const node = rules.nodeById[id];
    return node && !open.has(node.treeId) ? [node] : [];
  });
  if (trees.length === 0 && kept.length === 0) return null;
  return (
    <section className="space-y-1.5" aria-label={t("Skill paths")}>
      <h3 className="flex items-baseline justify-between font-pixel text-[0.86rem] font-bold text-ember-300">
        {t("Skill paths")}
        {trees.length > 0 && (
          <span className="font-body text-[0.68rem] font-normal text-cream-200/85">
            {skillPoints === 1 ? t("1 point to spend") : t("{count} points to spend", { count: skillPoints })}
          </span>
        )}
      </h3>
      {trees.map((tree) => {
        const learned = tree.nodes.filter((node) => progress.ext?.skills.includes(node.id)).length;
        return (
          <details key={tree.id} open className="border border-white/10 bg-black/10">
            <summary className="focus-ring flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.74rem] font-bold text-cream-100/90 hover:bg-white/[0.03]">
              <PixelIcon name={tree.icon} size={10} style={{ color: tree.accent }} />
              {tree.name}
              <span className="ml-auto text-[0.64rem] font-normal text-cream-300/70">
                {learned}/{tree.nodes.length}
              </span>
            </summary>
            <p className="px-2 pb-1 text-[0.66rem] leading-snug text-cream-300/75">{tree.description}</p>
            <ul className="divide-y divide-white/8 border-t border-white/8">
              {tree.nodes.map((node) => {
                const status = skillStatus(progress, node.id, rules);
                const missing = node.requires
                  .filter((id) => !progress.ext?.skills.includes(id))
                  .map((id) => rules.nodeById[id]?.name ?? id);
                return (
                  <li key={node.id} className={`flex items-start gap-2 px-2 py-1.5 ${status === "locked" ? "opacity-65" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.72rem] font-bold text-cream-100/90">{node.name}</div>
                      <div className="text-[0.66rem] leading-snug text-cream-300/75">{skillDescription(rules.nodeById[node.id], rules)}</div>
                      <div className="text-[0.66rem] text-sage-300">{skillSummary(node.skills)}</div>
                      {missing.length > 0 && status !== "learned" && (
                        <div className="text-[0.64rem] text-cream-300/70">{t("Needs: {names}", { names: missing.join(", ") })}</div>
                      )}
                    </div>
                    {status === "learned" ? (
                      <span className="inline-flex flex-none items-center gap-1 text-[0.66rem] text-sage-300">
                        <PixelIcon name="check" size={8} />
                        {t(NODE_WORDS.learned)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`pixel-btn pixel-btn-sm flex-none ${status === "available" ? "pixel-btn-primary" : ""}`}
                        disabled={status !== "available"}
                        aria-label={t("Learn {name} for {count} points", { name: node.name, count: node.cost })}
                        onClick={() => learnSkill(node.id)}
                      >
                        {t(NODE_WORDS[status])} ({node.cost})
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
      {kept.length > 0 && (
        <div className="border border-white/10 bg-black/10 px-2 py-1.5">
          <h4 className="text-[0.74rem] font-bold text-cream-100/90">{t("Learned under earlier rules")}</h4>
          <ul className="mt-1 space-y-1">
            {kept.map((node) => (
              <li key={node.id} className="text-[0.66rem] leading-snug text-cream-300/75">
                <span className="text-[0.72rem] font-bold text-cream-100/90">{node.name}</span> · {skillSummary(node.skills)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Goals, conditions, skills, and rules of a configured game. */
export function RunPanel() {
  const progress = useGameStore((state) => state.progress);
  const run = useGameStore((state) => state.run);
  const rules = useRules();
  const [rulesOpen, setRulesOpen] = useState(false);
  if (!progress || !run) return null;
  const { description } = rules.params.restaurant;
  return (
    <div className="custom-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-2.5">
      <div className="pixel-panel-soft flex flex-wrap items-start gap-2 p-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-pixel text-[0.95rem] font-bold leading-tight text-cream-100">{run.name}</h3>
          <p className="text-[0.68rem] text-cream-300/80">
            {t("Rules: {name}", { name: run.profileName })} · {t("Seed {seed}", { seed: progress.seed })}
          </p>
          {description && <p className="mt-1 text-[0.72rem] leading-snug text-cream-200/85">{rules.text(description)}</p>}
        </div>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => setRulesOpen(true)}>
          <PixelIcon name="gear" size={8} />
          {t("Rules")}
        </button>
      </div>
      {run.objectives.length + run.failures.length > 0 ? (
        <GoalList run={run} progress={progress} rules={rules} />
      ) : (
        <p className="text-[0.72rem] text-cream-300/75">{t("Free play: this game has no goals and never ends by itself.")}</p>
      )}
      <section className="space-y-1" aria-label={t("Today's conditions")}>
        <h3 className="font-pixel text-[0.86rem] font-bold text-ember-300">{t("Today's conditions")}</h3>
        <ModifierList sources={modifierSources(progress, rules)} game={progress} />
      </section>
      <SkillPaths />
      {rulesOpen && <RulesDialog onClose={() => setRulesOpen(false)} />}
    </div>
  );
}
