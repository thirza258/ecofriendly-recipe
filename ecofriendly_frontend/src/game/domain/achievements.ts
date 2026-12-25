import type { AchievementDefinition, GameProgress } from "./types";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";

/** Official achievements. Configured games read `rules.achievements`. */
export const ACHIEVEMENTS: AchievementDefinition[] = OFFICIAL_RULES.achievements;

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDefinition> =
  OFFICIAL_RULES.achievementById;

export function unlockedAchievementIds(game: GameProgress, rules: Ruleset): string[] {
  rules ??= OFFICIAL_RULES;
  return rules.achievements
    .filter((achievement) => {
      if (game.achievements.includes(achievement.id)) return false;
      try {
        return achievement.check(game);
      } catch {
        return false;
      }
    })
    .map((achievement) => achievement.id);
}
