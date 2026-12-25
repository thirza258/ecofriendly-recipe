import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import {
  formatCoins,
  levelTitle,
  reputationForNextLevel,
  starProgress,
  xpProgress,
} from "../../domain/config";
import {
  employeeHireCost,
  employeeSalary,
  employeeTrainingCost,
  totalDailySalaries,
  trainingDaysLeft,
  upgradeCost,
} from "../../domain/upgrades";
import { employeeAbilityText, upgradeEffectText } from "../../domain/effectText";
import { canAfford } from "../../domain/market";
import { ACHIEVEMENT_METRICS } from "../../domain/configuration/contentSchema";
import type { AchievementMetric } from "../../domain/types";
import { PixelIcon, StarRating } from "../../sprites/icons";
import type { IconName } from "../../sprites/icons";
import { StaffPortrait, hasPortrait } from "../../sprites/sprites";
import { useRules } from "../../hooks/useRules";
import { StarWall } from "./StarWall";
import { t } from "../../i18n";

/** Profiles can move a goal, and the official text would then name the wrong number. */
const metricName = (metric: AchievementMetric) =>
  t(ACHIEVEMENT_METRICS.find(([id]) => id === metric)?.[1] ?? metric);

function StatTile({
  icon,
  label,
  value,
  hint,
  color = "#f8edcf",
}: {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
  color?: string;
}) {
  return (
    <div className="border border-white/10 bg-black/15 px-1.5 py-1" title={hint}>
      <div className="flex items-center gap-1 text-[0.46rem] uppercase tracking-wide text-cream-300/35">
        <PixelIcon name={icon} size={7} style={{ color }} />
        {label}
      </div>
      <div
        className="mt-0.5 truncate text-[0.78rem] font-bold leading-tight"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}

export function ReputationPanel() {
  const progress = useGameStore((state) => state.progress);
  const purchaseUpgrade = useGameStore((state) => state.purchaseUpgrade);
  const hireEmployee = useGameStore((state) => state.hireEmployee);
  const trainEmployee = useGameStore((state) => state.trainEmployee);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  const rules = useRules();

  if (!progress) return null;
  const xp = xpProgress(progress.reputation, progress.level, rules);
  const star = starProgress(progress.reputation, rules);
  const nextLevelRep = reputationForNextLevel(progress.level, rules);
  const avgSatisfaction =
    progress.stats.satisfactionCount > 0
      ? Math.round(
          (progress.stats.satisfactionSum / progress.stats.satisfactionCount) * 10,
        ) / 10
      : 0;
  const salaries = totalDailySalaries(progress, rules);
  const { achievements, upgrades } = rules;
  // A hired employee stays listed even after their role was retired.
  const employees = [
    ...rules.employees,
    ...Object.keys(progress.employees).flatMap((id) =>
      rules.employeeById[id]?.enabled === false ? [rules.employeeById[id]] : [],
    ),
  ];
  const unlockedAchievements = achievements.filter((achievement) =>
    progress.achievements.includes(achievement.id),
  );
  const shownAchievements = showAllAchievements ? achievements : achievements.slice(0, 8);
  const dailyProfit = progress.daily.revenue - progress.daily.expenses;

  return (
    <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
      <div className="pixel-panel-soft relative overflow-hidden p-2">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_10%_0%,rgba(255,200,87,0.12),transparent_55%)]" />
        <div className="relative flex items-start gap-2">
          <div className="flex h-11 w-11 flex-none flex-col items-center justify-center border-2 border-black/50 bg-ember-400/10">
            <PixelIcon name="star" size={20} className="text-ember-400" />
            <span className="mt-0.5 font-arcade text-[0.38rem] text-ember-300/75">
              {progress.stars}★
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="font-arcade text-[0.6rem] text-cream-100">
                {levelTitle(progress.level, rules)}
              </h3>
              <span className="text-[0.55rem] text-cream-300/40">
                {t("Level {level} · {reputation} reputation", {
                  level: progress.level,
                  reputation: formatCoins(progress.reputation),
                })}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1">
              <StarRating stars={progress.stars} size={11} />
              <span className="ml-1 text-[0.55rem] text-cream-300/40">
                {nextLevelRep
                  ? t("{reputation} rep to next level", {
                      reputation: Math.max(0, nextLevelRep - progress.reputation),
                    })
                  : t("A culinary legend")}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <div className="pixel-progress flex-1">
                <div className="pixel-progress-fill" style={{ width: `${xp.percent}%` }} />
              </div>
              <span className="text-[0.48rem] tabular-nums text-cream-300/40">
                {Math.round(xp.percent)}%
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <div className="h-1 flex-1 bg-black/30">
                <div
                  className="h-full bg-plum-400"
                  style={{ width: `${star.percent}%` }}
                />
              </div>
              <span className="text-[0.46rem] text-cream-300/30">
                {star.stars < 5
                  ? t("{percent}% to {stars}★", {
                      percent: Math.round(star.percent),
                      stars: star.stars + 1,
                    })
                  : t("Five stars")}
              </span>
            </div>
          </div>
          <div className="flex flex-none flex-col items-end gap-0.5 text-right">
            <div className="flex items-center gap-1 text-[0.8rem] font-bold text-ember-300">
              <PixelIcon name="coin" size={10} />
              {formatCoins(progress.coins)}
            </div>
            <div className="text-[0.5rem] text-cream-300/35">{t("available coins")}</div>
          </div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1">
        <StatTile
          icon="pot"
          label={t("Served")}
          value={String(progress.stats.served)}
          hint={t("Dishes served across your career")}
          color="#6cc7c3"
        />
        <StatTile
          icon="star"
          label={t("Perfect")}
          value={String(progress.stats.perfect)}
          hint={
            rules.params.scoring.perfect === 95
              ? t("Dishes scoring 95 or more")
              : t("Dishes scoring {score} or more", { score: rules.params.scoring.perfect })
          }
          color="#ffc857"
        />
        <StatTile
          icon="heart"
          label={t("Avg. happy")}
          value={avgSatisfaction ? `${avgSatisfaction}%` : "—"}
          hint={t("Average customer satisfaction score")}
          color="#8fbf7f"
        />
        <StatTile
          icon="coin"
          label={t("Today")}
          value={`${dailyProfit >= 0 ? "+" : ""}${formatCoins(dailyProfit)}`}
          hint={t("Today's revenue minus recorded expenses before salaries")}
          color={dailyProfit >= 0 ? "#ffd27d" : "#e4574f"}
        />
        <StatTile
          icon="clock"
          label={t("Missed")}
          value={String(progress.stats.failed)}
          hint={t("Guests who left unserved")}
          color="#e4574f"
        />
        <StatTile
          icon="leaf"
          label={t("Waste")}
          value={String(progress.stats.waste)}
          hint={t("Ingredients lost to discarded dishes")}
          color="#b7d9a8"
        />
        <StatTile
          icon="people"
          label={t("Regulars")}
          value={String(progress.stats.returningServed)}
          hint={t("Returning customers served")}
          color="#ffb3cf"
        />
        <StatTile
          icon="sparkle"
          label={t("Synergy best")}
          value={String(progress.stats.maxSynergies)}
          hint={t("Most pairings in one dish")}
          color="#b07acc"
        />
        <StatTile
          icon="clock"
          label={t("Fast plates")}
          value={String(progress.stats.fastServes)}
          hint={
            rules.params.service.fastServe === 0.8
              ? t("Dishes served before patience fell below 80%")
              : t("Dishes served before patience fell below {percent}%", {
                  percent: Math.round(rules.params.service.fastServe * 100),
                })
          }
          color="#a5e6e0"
        />
      </div>

      <details open className="mt-2 border border-white/10 bg-black/10">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.64rem] font-bold text-cream-100/80 hover:bg-white/[0.03]">
          <PixelIcon name="gear" size={10} className="text-ember-400" />
          {t("Restaurant upgrades")}
          <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
            {t("{started}/{total} started", {
              started: upgrades.filter(
                (upgrade) => (progress.upgrades[upgrade.id] ?? 0) > 0,
              ).length,
              total: upgrades.length,
            })}
          </span>
        </summary>
        <div className="space-y-1 border-t border-white/5 p-1.5">
          {upgrades.map((upgrade) => {
            const level = progress.upgrades[upgrade.id] ?? 0;
            const maxed = level >= upgrade.maxLevel;
            const locked = progress.level < upgrade.prerequisiteLevel;
            const cost = upgradeCost(upgrade, level, rules);
            const affordable = canAfford(progress, cost, rules);
            return (
              <div
                key={upgrade.id}
                className={`flex items-start gap-1.5 border border-white/5 px-1.5 py-1 ${
                  locked ? "opacity-45" : ""
                }`}
              >
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center border border-black/40 bg-white/[0.04] text-ember-300/80">
                  <PixelIcon name={upgrade.icon} size={12} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[0.62rem] font-bold text-cream-100/85">
                      {upgrade.name}
                    </span>
                    <span className="flex gap-0.5">
                      {Array.from({ length: upgrade.maxLevel }, (_, index) => (
                        <span
                          key={index}
                          className="h-1 w-2 border border-black/40"
                          style={{
                            background:
                              index < level ? "#ffc857" : "rgba(255,255,255,0.08)",
                          }}
                        />
                      ))}
                    </span>
                    {locked && (
                      <span className="inline-flex items-center gap-0.5 text-[0.46rem] text-cream-300/35">
                        <PixelIcon name="eye" size={6} />
                        {t("level")} {upgrade.prerequisiteLevel}
                      </span>
                    )}
                  </div>
                  <div className="text-[0.5rem] leading-snug text-cream-300/40">
                    {upgradeEffectText(upgrade, rules)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={maxed || locked || !affordable}
                  onClick={() => purchaseUpgrade(upgrade.id)}
                  className={`pixel-btn pixel-btn-sm flex-none px-1.5 py-0.5 text-[0.52rem] ${
                    !maxed && !locked && affordable ? "pixel-btn-primary" : ""
                  }`}
                  title={
                    maxed
                      ? t("Fully upgraded")
                      : locked
                        ? t("Requires restaurant level {level}", {
                            level: upgrade.prerequisiteLevel,
                          })
                        : t("Upgrade for {cost} coins", { cost })
                  }
                >
                  {maxed ? (
                    t("Max")
                  ) : (
                    <>
                      <PixelIcon name="coin" size={7} />
                      {formatCoins(cost)}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </details>

      <details className="mt-1.5 border border-white/10 bg-black/10">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.64rem] font-bold text-cream-100/80 hover:bg-white/[0.03]">
          <PixelIcon name="people" size={10} className="text-tide-300" />
          {t("Staff")}
          <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
            {t("{hired}/{total} hired", {
              hired: Object.keys(progress.employees).length,
              total: Math.min(employees.length, rules.params.restaurant.staffCapacity),
            })}
            {salaries > 0
              ? ` · ${t("{cost}/day", { cost: formatCoins(salaries) })}`
              : ""}
          </span>
        </summary>
        <div className="space-y-1 border-t border-white/5 p-1.5">
          <p className="px-0.5 text-[0.5rem] leading-snug text-cream-300/35">
            {t("Salaries are paid at closing. Assigning the right people gives you more room to focus on flavor.")}
          </p>
          {employees.map((employee) => {
            const state = progress.employees[employee.id];
            const hired = Boolean(state);
            const locked = progress.level < employee.prerequisiteLevel;
            const maxed = hired && state.level >= employee.maxLevel;
            const cost = hired
              ? employeeTrainingCost(employee, state.level, rules)
              : employeeHireCost(employee, rules);
            const daysLeft = hired && !maxed ? trainingDaysLeft(employee, state) : 0;
            const affordable = canAfford(progress, cost, rules) && daysLeft === 0;
            return (
              <div
                key={employee.id}
                className={`flex items-start gap-1.5 border border-white/5 px-1.5 py-1 ${
                  locked && !hired ? "opacity-45" : ""
                }`}
              >
                <span
                  className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center border border-black/40 text-[0.55rem] font-bold"
                  style={{ color: employee.accent, background: `${employee.accent}12` }}
                >
                  {hasPortrait(employee) ? <StaffPortrait employee={employee} size={18} /> : employee.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[0.62rem] font-bold text-cream-100/85">
                      {employee.name}
                    </span>
                    <span className="text-[0.46rem] uppercase tracking-wide text-cream-300/35">
                      {employee.role}
                    </span>
                    {hired && (
                      <span className="flex gap-0.5">
                        {Array.from({ length: employee.maxLevel }, (_, index) => (
                          <span
                            key={index}
                            className="h-1 w-2 border border-black/40"
                            style={{
                              background:
                                index < state.level
                                  ? employee.accent
                                  : "rgba(255,255,255,0.08)",
                            }}
                          />
                        ))}
                      </span>
                    )}
                    {locked && !hired && (
                      <span className="text-[0.46rem] text-cream-300/35">
                        {t("level")} {employee.prerequisiteLevel}
                      </span>
                    )}
                  </div>
                  <div className="text-[0.5rem] leading-snug text-cream-300/40">
                    {hired || !employee.description
                      ? employeeAbilityText(employee, rules)
                      : employee.description}
                  </div>
                  {hired && (
                    <div className="text-[0.46rem] text-cream-300/30">
                      {t("Salary {salary}/day · level {level}", {
                        salary: employeeSalary(employee, state.level, rules),
                        level: state.level,
                      })}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={maxed || (!hired && locked) || !affordable}
                  onClick={() =>
                    hired ? trainEmployee(employee.id) : hireEmployee(employee.id)
                  }
                  className={`pixel-btn pixel-btn-sm flex-none px-1.5 py-0.5 text-[0.52rem] ${
                    !maxed && (hired || !locked) && affordable ? "pixel-btn-primary" : ""
                  }`}
                  title={
                    maxed
                      ? t("Fully trained")
                      : !hired && locked
                        ? t("Requires restaurant level {level}", {
                            level: employee.prerequisiteLevel,
                          })
                        : daysLeft > 0
                          ? t("{count} more days of work before the next training", {
                              count: daysLeft,
                            })
                          : hired
                            ? t("Train to level {level} for {cost} coins", {
                                level: state.level + 1,
                                cost,
                              })
                            : t("Hire for {cost} coins", { cost })
                  }
                >
                  {maxed ? (
                    t("Max")
                  ) : (
                    <>
                      <PixelIcon name="coin" size={7} />
                      {formatCoins(cost)}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </details>

      <StarWall />

      {rules.params.progression.achievements && (
        <details className="mt-1.5 border border-white/10 bg-black/10">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.64rem] font-bold text-cream-100/80 hover:bg-white/[0.03]">
            <PixelIcon name="trophy" size={10} className="text-plum-300" />
            {t("Achievements")}
            <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
              {unlockedAchievements.length}/{achievements.length}
            </span>
          </summary>
          <div className="grid grid-cols-3 gap-1 border-t border-white/5 p-1.5">
            {shownAchievements.map((achievement) => {
              const unlocked = progress.achievements.includes(achievement.id);
              return (
                <div
                  key={achievement.id}
                  className={`flex items-center gap-1 border px-1 py-1 ${
                    unlocked
                      ? "border-ember-400/25 bg-ember-400/[0.07]"
                      : "border-white/5 bg-black/10 opacity-45"
                  }`}
                  title={`${achievement.name}: ${
                      achievement.adjusted
                        ? `${metricName(achievement.metric)} ≥ ${achievement.target}`
                        : achievement.description
                    }`}
                >
                  <PixelIcon
                    name={achievement.icon}
                    size={10}
                    className={unlocked ? "text-ember-300" : "text-cream-300/35"}
                  />
                  <span className="truncate text-[0.48rem] leading-tight text-cream-200/70">
                    {achievement.name}
                  </span>
                </div>
              );
            })}
          </div>
          {achievements.length > 8 && (
            <div className="px-1.5 pb-1.5 text-right">
              <button
                type="button"
                onClick={() => setShowAllAchievements((value) => !value)}
                className="text-[0.5rem] text-ember-300/70 hover:text-ember-300"
              >
                {showAllAchievements
                  ? t("Show fewer")
                  : t("Show all {count}", { count: achievements.length })}
              </button>
            </div>
          )}
        </details>
      )}

      <div className="h-2" />
    </div>
  );
}
