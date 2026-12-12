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
  EMPLOYEES,
  UPGRADES,
  employeeSalary,
  employeeTrainingCost,
  totalDailySalaries,
  upgradeCost,
} from "../../domain/upgrades";
import { ACHIEVEMENTS } from "../../domain/achievements";
import { PixelIcon, StarRating } from "../../sprites/icons";
import type { IconName } from "../../sprites/icons";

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

  if (!progress) return null;
  const xp = xpProgress(progress.reputation, progress.level);
  const star = starProgress(progress.reputation);
  const nextLevelRep = reputationForNextLevel(progress.level);
  const avgSatisfaction =
    progress.stats.satisfactionCount > 0
      ? Math.round(
          (progress.stats.satisfactionSum / progress.stats.satisfactionCount) * 10,
        ) / 10
      : 0;
  const salaries = totalDailySalaries(progress);
  const unlockedAchievements = ACHIEVEMENTS.filter((achievement) =>
    progress.achievements.includes(achievement.id),
  );
  const shownAchievements = showAllAchievements
    ? ACHIEVEMENTS
    : ACHIEVEMENTS.slice(0, 8);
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
                {levelTitle(progress.level)}
              </h3>
              <span className="text-[0.55rem] text-cream-300/40">
                Level {progress.level} · {formatCoins(progress.reputation)} reputation
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1">
              <StarRating stars={progress.stars} size={11} />
              <span className="ml-1 text-[0.55rem] text-cream-300/40">
                {nextLevelRep
                  ? `${Math.max(0, nextLevelRep - progress.reputation)} rep to next level`
                  : "A culinary legend"}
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
                {star.stars < 5 ? `${Math.round(star.percent)}% to ${star.stars + 1}★` : "Five stars"}
              </span>
            </div>
          </div>
          <div className="flex flex-none flex-col items-end gap-0.5 text-right">
            <div className="flex items-center gap-1 text-[0.8rem] font-bold text-ember-300">
              <PixelIcon name="coin" size={10} />
              {formatCoins(progress.coins)}
            </div>
            <div className="text-[0.5rem] text-cream-300/35">available coins</div>
          </div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1">
        <StatTile
          icon="pot"
          label="Served"
          value={String(progress.stats.served)}
          hint="Dishes served across your career"
          color="#6cc7c3"
        />
        <StatTile
          icon="star"
          label="Perfect"
          value={String(progress.stats.perfect)}
          hint="Dishes scoring 95 or more"
          color="#ffc857"
        />
        <StatTile
          icon="heart"
          label="Avg. happy"
          value={avgSatisfaction ? `${avgSatisfaction}%` : "—"}
          hint="Average customer satisfaction score"
          color="#8fbf7f"
        />
        <StatTile
          icon="coin"
          label="Today"
          value={`${dailyProfit >= 0 ? "+" : ""}${formatCoins(dailyProfit)}`}
          hint="Today's revenue minus recorded expenses before salaries"
          color={dailyProfit >= 0 ? "#ffd27d" : "#e4574f"}
        />
        <StatTile
          icon="clock"
          label="Missed"
          value={String(progress.stats.failed)}
          hint="Guests who left unserved"
          color="#e4574f"
        />
        <StatTile
          icon="leaf"
          label="Waste"
          value={String(progress.stats.waste)}
          hint="Ingredients lost to discarded dishes"
          color="#b7d9a8"
        />
        <StatTile
          icon="people"
          label="Regulars"
          value={String(progress.stats.returningServed)}
          hint="Returning customers served"
          color="#ffb3cf"
        />
        <StatTile
          icon="sparkle"
          label="Synergy best"
          value={String(progress.stats.maxSynergies)}
          hint="Most pairings in one dish"
          color="#b07acc"
        />
        <StatTile
          icon="clock"
          label="Fast plates"
          value={String(progress.stats.fastServes)}
          hint="Dishes served before patience fell below 80%"
          color="#a5e6e0"
        />
      </div>

      <details open className="mt-2 border border-white/10 bg-black/10">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.64rem] font-bold text-cream-100/80 hover:bg-white/[0.03]">
          <PixelIcon name="gear" size={10} className="text-ember-400" />
          Restaurant upgrades
          <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
            {UPGRADES.filter((upgrade) => (progress.upgrades[upgrade.id] ?? 0) > 0).length}/
            {UPGRADES.length} started
          </span>
        </summary>
        <div className="space-y-1 border-t border-white/5 p-1.5">
          {UPGRADES.map((upgrade) => {
            const level = progress.upgrades[upgrade.id] ?? 0;
            const maxed = level >= upgrade.maxLevel;
            const locked = progress.level < upgrade.prerequisiteLevel;
            const cost = upgradeCost(upgrade, level);
            const affordable = progress.coins >= cost;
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
                        level {upgrade.prerequisiteLevel}
                      </span>
                    )}
                  </div>
                  <div className="text-[0.5rem] leading-snug text-cream-300/40">
                    {upgrade.effectText}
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
                      ? "Fully upgraded"
                      : locked
                        ? `Requires restaurant level ${upgrade.prerequisiteLevel}`
                        : `Upgrade for ${cost} coins`
                  }
                >
                  {maxed ? (
                    "Max"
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
          Staff
          <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
            {Object.keys(progress.employees).length}/{EMPLOYEES.length} hired
            {salaries > 0 ? ` · ${formatCoins(salaries)}/day` : ""}
          </span>
        </summary>
        <div className="space-y-1 border-t border-white/5 p-1.5">
          <p className="px-0.5 text-[0.5rem] leading-snug text-cream-300/35">
            Salaries are paid at closing. Assigning the right people gives you more room to focus on flavor.
          </p>
          {EMPLOYEES.map((employee) => {
            const state = progress.employees[employee.id];
            const hired = Boolean(state);
            const locked = progress.level < employee.prerequisiteLevel;
            const maxed = hired && state.level >= employee.maxLevel;
            const cost = hired
              ? employeeTrainingCost(employee, state.level)
              : employee.hireCost;
            const affordable = progress.coins >= cost;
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
                  {employee.name.slice(0, 1)}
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
                        level {employee.prerequisiteLevel}
                      </span>
                    )}
                  </div>
                  <div className="text-[0.5rem] leading-snug text-cream-300/40">
                    {hired ? employee.ability : employee.description}
                  </div>
                  {hired && (
                    <div className="text-[0.46rem] text-cream-300/30">
                      Salary {employeeSalary(employee, state.level)}/day · level {state.level}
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
                      ? "Fully trained"
                      : !hired && locked
                        ? `Requires restaurant level ${employee.prerequisiteLevel}`
                        : hired
                          ? `Train to level ${state.level + 1} for ${cost} coins`
                          : `Hire for ${cost} coins`
                  }
                >
                  {maxed ? (
                    "Max"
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
          <PixelIcon name="trophy" size={10} className="text-plum-300" />
          Achievements
          <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
            {unlockedAchievements.length}/{ACHIEVEMENTS.length}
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
                title={`${achievement.name}: ${achievement.description}`}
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
        {ACHIEVEMENTS.length > 8 && (
          <div className="px-1.5 pb-1.5 text-right">
            <button
              type="button"
              onClick={() => setShowAllAchievements((value) => !value)}
              className="text-[0.5rem] text-ember-300/70 hover:text-ember-300"
            >
              {showAllAchievements ? "Show fewer" : `Show all ${ACHIEVEMENTS.length}`}
            </button>
          </div>
        )}
      </details>

      <div className="h-2" />
    </div>
  );
}