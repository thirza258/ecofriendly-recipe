import type { AchievementMetric, DailyReport, GameProgress } from "../types";

/** A day that counts for the green achievements. */
export const isGreenDay = (report: Pick<DailyReport, "ecoScore" | "served">): boolean =>
  report.ecoScore >= 90 && report.served >= 5;

/** Current value of an achievement metric. `critics` lists the critic guests. */
export function measureAchievement(
  metric: AchievementMetric,
  game: GameProgress,
  critics: ReadonlySet<string>,
): number {
  switch (metric) {
    case "served":
    case "perfect":
    case "maxSeated":
    case "returningServed":
    case "cleanDays":
    case "fastServes":
    case "mysteryGreat":
      return game.stats[metric];
    case "stars":
    case "level":
    case "coins":
    case "day":
      return game[metric];
    case "discovered":
      return game.discovered.length;
    case "bestCriticScore":
      return game.servedLog.reduce(
        (best, record) => (critics.has(record.archetypeId) ? Math.max(best, record.score) : best),
        0,
      );
    case "bestSynergyCount":
      return game.servedLog.reduce((best, record) => Math.max(best, record.synergies.length), 0);
    case "greenDays":
      return game.ext ? game.ext.totals.green : game.reports.filter(isGreenDay).length;
  }
}
