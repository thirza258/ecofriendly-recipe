import type { AchievementDefinition, GameProgress } from "./types";
import { localizeRecord } from "../i18n";

function hasRecord(
  game: GameProgress,
  predicate: (record: GameProgress["servedLog"][number]) => boolean,
): boolean {
  return game.servedLog.some(predicate);
}

const ACHIEVEMENT_DATA: AchievementDefinition[] = [
  {
    id: "first_plate",
    name: "First Plate",
    description: "Serve your very first dish.",
    icon: "pot",
    check: (game) => game.stats.served >= 1,
  },
  {
    id: "perfect_bite",
    name: "Perfect Bite",
    description: "Serve a dish that scores 95 or higher.",
    icon: "star",
    check: (game) => game.stats.perfect >= 1,
  },
  {
    id: "ten_tables",
    name: "Ten Tables",
    description: "Serve 10 dishes in your career.",
    icon: "people",
    check: (game) => game.stats.served >= 10,
  },
  {
    id: "full_house",
    name: "Full House",
    description: "Have all 8 starting seats occupied at once.",
    icon: "people",
    check: (game) => game.stats.maxSeated >= 8,
  },
  {
    id: "three_stars",
    name: "A Bright Little Star",
    description: "Reach a 3-star reputation.",
    icon: "star",
    check: (game) => game.stars >= 3,
  },
  {
    id: "neighborhood_favorite",
    name: "Neighborhood Favorite",
    description: "Reach restaurant level 3.",
    icon: "heart",
    check: (game) => game.level >= 3,
  },
  {
    id: "master_chef",
    name: "Culinary Legend",
    description: "Reach restaurant level 8.",
    icon: "trophy",
    check: (game) => game.level >= 8,
  },
  {
    id: "coin_purse",
    name: "A Full Till",
    description: "Hold 1,000 coins at once.",
    icon: "coin",
    check: (game) => game.coins >= 1000,
  },
  {
    id: "regulars",
    name: "The Regulars",
    description: "Serve 5 returning customers.",
    icon: "people",
    check: (game) => game.stats.returningServed >= 5,
  },
  {
    id: "critics_choice",
    name: "Critic's Choice",
    description: "Serve the Food Critic a dish scoring 95 or more.",
    icon: "book",
    check: (game) =>
      hasRecord(
        game,
        (record) => record.archetypeId === "critic_vivienne" && record.score >= 95,
      ),
  },
  {
    id: "synergy_master",
    name: "Synergy Master",
    description: "Trigger three flavor synergies in a single dish.",
    icon: "flame",
    check: (game) =>
      hasRecord(game, (record) => record.synergies.length >= 3),
  },
  {
    id: "clean_kitchen",
    name: "Waste Not",
    description: "Finish a day with at least 5 guests served and no waste.",
    icon: "leaf",
    check: (game) => game.stats.cleanDays >= 1,
  },
  {
    id: "one_week",
    name: "One Week In",
    description: "Complete your seventh day of service.",
    icon: "clock",
    check: (game) => game.day >= 7,
  },
  {
    id: "speed_service",
    name: "Hot Plate",
    description: "Serve 5 dishes while the guest still has 80% patience.",
    icon: "clock",
    check: (game) => game.stats.fastServes >= 5,
  },
  {
    id: "mystery_solved",
    name: "The Veil Lifts",
    description: "Satisfy the Mystery Customer with a score of 80 or more.",
    icon: "moon",
    check: (game) => game.stats.mysteryGreat >= 1,
  },
  {
    id: "flavor_scholar",
    name: "Flavor Scholar",
    description: "Discover 25 different ingredients.",
    icon: "book",
    check: (game) => game.discovered.length >= 25,
  },
  {
    id: "fifty_plates",
    name: "Fifty Plates",
    description: "Serve 50 dishes in your career.",
    icon: "pot",
    check: (game) => game.stats.served >= 50,
  },
  {
    id: "green_streak",
    name: "Green Service",
    description: "Finish a day with an eco score of 90 or higher after serving 5 guests.",
    icon: "leaf",
    check: (game) =>
      game.reports.some((report) => report.ecoScore >= 90 && report.served >= 5),
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = ACHIEVEMENT_DATA.map(
  (achievement) => localizeRecord(achievement, ["name", "description"]),
);

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDefinition> = Object.fromEntries(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]),
);

export function unlockedAchievementIds(game: GameProgress): string[] {
  return ACHIEVEMENTS.filter((achievement) => {
    if (game.achievements.includes(achievement.id)) return false;
    try {
      return achievement.check(game);
    } catch {
      return false;
    }
  }).map((achievement) => achievement.id);
}