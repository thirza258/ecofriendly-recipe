import type {
  EmployeeDefinition,
  GameProgress,
  UpgradeDefinition,
} from "./types";
import { GAME_CONFIG } from "./config";
import { localizeRecord } from "../i18n";

const UPGRADE_DATA: UpgradeDefinition[] = [
  {
    id: "extra_tables",
    name: "Extra Tables",
    description: "Two more seats, two more stories. A busier dining room.",
    effectText: "+2 dining seats per level",
    baseCost: 420,
    costGrowth: 1.6,
    maxLevel: 1,
    prerequisiteLevel: 2,
    icon: "seat",
  },
  {
    id: "better_stove",
    name: "Better Stove",
    description: "A steady flame and a heavier pan. Everything cooks a little faster.",
    effectText: "−12% cooking time per level",
    baseCost: 280,
    costGrowth: 1.6,
    maxLevel: 3,
    prerequisiteLevel: 1,
    icon: "stove",
  },
  {
    id: "extra_station",
    name: "Advanced Cooking Station",
    description: "An extra burner, an extra pair of hands, an extra chance.",
    effectText: "+1 cooking station per level",
    baseCost: 550,
    costGrowth: 1.8,
    maxLevel: 2,
    prerequisiteLevel: 2,
    icon: "station",
  },
  {
    id: "larger_pantry",
    name: "Larger Pantry",
    description: "More shelves, more jars, more room for a good stockpile.",
    effectText: "+12 max stock per ingredient per level",
    baseCost: 220,
    costGrowth: 1.7,
    maxLevel: 2,
    prerequisiteLevel: 1,
    icon: "pantry",
  },
  {
    id: "premium_fridge",
    name: "Premium Refrigerator",
    description: "A cold, quiet box that keeps ingredients singing for longer.",
    effectText: "−30% freshness decay per level",
    baseCost: 320,
    costGrowth: 1.7,
    maxLevel: 2,
    prerequisiteLevel: 2,
    icon: "fridge",
  },
  {
    id: "better_furniture",
    name: "Better Furniture",
    description: "Cushioned chairs and warm lamps. Guests are happy to linger.",
    effectText: "+10% customer patience per level",
    baseCost: 300,
    costGrowth: 1.6,
    maxLevel: 3,
    prerequisiteLevel: 1,
    icon: "furniture",
  },
  {
    id: "decoration",
    name: "Restaurant Decoration",
    description: "Plants, paintings, and a sign that says 'yes, this place is special'.",
    effectText: "+10% reputation gains, +2% rewards per level",
    baseCost: 380,
    costGrowth: 1.7,
    maxLevel: 2,
    prerequisiteLevel: 3,
    icon: "decor",
  },
  {
    id: "fast_counter",
    name: "Faster Service Counter",
    description: "A shorter path from kitchen to table, and a warmer welcome.",
    effectText: "−8% patience drain per level",
    baseCost: 340,
    costGrowth: 1.7,
    maxLevel: 2,
    prerequisiteLevel: 2,
    icon: "counter",
  },
  {
    id: "recipe_notebook",
    name: "Recipe Notebook",
    description: "Scribbles, pairings, and little reminders from your own kitchen.",
    effectText: "Unlocks increasingly precise taste hints",
    baseCost: 260,
    costGrowth: 1.8,
    maxLevel: 2,
    prerequisiteLevel: 2,
    icon: "notebook",
  },
];

export const UPGRADES: UpgradeDefinition[] = UPGRADE_DATA.map((upgrade) =>
  localizeRecord(upgrade, ["name", "description", "effectText"]),
);

export const UPGRADE_BY_ID: Record<string, UpgradeDefinition> = Object.fromEntries(
  UPGRADES.map((upgrade) => [upgrade.id, upgrade]),
);

export function upgradeCost(upgrade: UpgradeDefinition, level: number): number {
  return Math.round(upgrade.baseCost * Math.pow(upgrade.costGrowth, level));
}

export function getUpgradeLevel(game: Pick<GameProgress, "upgrades">, id: string): number {
  return game.upgrades[id] ?? 0;
}

export function seatCapacity(game: Pick<GameProgress, "upgrades">): number {
  return GAME_CONFIG.baseSeats + getUpgradeLevel(game, "extra_tables") * 2;
}

export function stationCount(game: Pick<GameProgress, "upgrades">): number {
  return GAME_CONFIG.baseCookingStations + getUpgradeLevel(game, "extra_station");
}

export function cookSpeedMultiplier(game: Pick<GameProgress, "upgrades">): number {
  return 1 + getUpgradeLevel(game, "better_stove") * 0.12;
}

export function stockCap(game: Pick<GameProgress, "upgrades">): number {
  return GAME_CONFIG.baseStockCap + getUpgradeLevel(game, "larger_pantry") * GAME_CONFIG.pantryCapPerUpgrade;
}

export function freshnessDecayMultiplier(game: Pick<GameProgress, "upgrades" | "employees">): number {
  const fridge = Math.max(0, 1 - getUpgradeLevel(game, "premium_fridge") * 0.3);
  const manager = game.employees.pantry_manager
    ? Math.max(0, 1 - game.employees.pantry_manager.level * 0.04)
    : 1;
  return fridge * manager;
}

export function patienceMaxMultiplier(game: Pick<GameProgress, "upgrades">): number {
  return 1 + getUpgradeLevel(game, "better_furniture") * 0.1;
}

export function patienceDrainMultiplier(
  game: Pick<GameProgress, "upgrades" | "employees">,
): number {
  const counter = Math.max(0, 1 - getUpgradeLevel(game, "fast_counter") * 0.08);
  const waiter = game.employees.waiter
    ? Math.max(0, 1 - game.employees.waiter.level * 0.06)
    : 1;
  return counter * waiter;
}

export function rewardMultiplier(game: Pick<GameProgress, "upgrades" | "employees">): number {
  const decor = 1 + getUpgradeLevel(game, "decoration") * 0.02;
  const waiter = 1 + (game.employees.waiter?.level ?? 0) * 0.02;
  return decor * waiter;
}

export function reputationMultiplier(game: Pick<GameProgress, "upgrades">): number {
  return 1 + getUpgradeLevel(game, "decoration") * 0.1;
}

export function notebookLevel(game: Pick<GameProgress, "upgrades">): number {
  return getUpgradeLevel(game, "recipe_notebook");
}

const EMPLOYEE_DATA: EmployeeDefinition[] = [
  {
    id: "waiter",
    name: "Pip",
    role: "Waiter",
    description:
      "Quick on their feet and endlessly friendly. Pip keeps glasses full and guests calm.",
    ability: "−6% patience drain and +2% rewards per level",
    hireCost: 320,
    baseSalary: 14,
    maxLevel: 3,
    prerequisiteLevel: 3,
    accent: "#6cc7c3",
  },
  {
    id: "pantry_manager",
    name: "Nell",
    role: "Pantry Manager",
    description:
      "Nell can find a jar of saffron in a haystack. She keeps the shelves honest and the produce fresh.",
    ability: "Restocks 2+level ingredients each morning; −4% freshness decay per level",
    hireCost: 380,
    baseSalary: 13,
    maxLevel: 3,
    prerequisiteLevel: 3,
    accent: "#8fbf7f",
  },
  {
    id: "assistant_chef",
    name: "Bram",
    role: "Assistant Chef",
    description:
      "A calm, precise prep cook. Mise en place is a religion to Bram.",
    ability: "+1.5 dish score per level",
    hireCost: 420,
    baseSalary: 18,
    maxLevel: 3,
    prerequisiteLevel: 4,
    accent: "#ffc857",
  },
  {
    id: "head_chef",
    name: "Sora",
    role: "Head Chef",
    description:
      "A veteran of loud kitchens. Sora can taste a sauce and name the exact adjustment it needs.",
    ability: "+3 dish score per level",
    hireCost: 600,
    baseSalary: 26,
    maxLevel: 3,
    prerequisiteLevel: 5,
    accent: "#e4574f",
  },
  {
    id: "cleaner",
    name: "Mo",
    role: "Cleaner",
    description:
      "A whirlwind with a mop. The restaurant sparkles, and less food ends up in the bin.",
    ability: "−20% food waste per level; improves daily eco score",
    hireCost: 260,
    baseSalary: 9,
    maxLevel: 3,
    prerequisiteLevel: 3,
    accent: "#b07acc",
  },
];

export const EMPLOYEES: EmployeeDefinition[] = EMPLOYEE_DATA.map((employee) =>
  localizeRecord(employee, ["name", "role", "description", "ability"]),
);

export const EMPLOYEE_BY_ID: Record<string, EmployeeDefinition> = Object.fromEntries(
  EMPLOYEES.map((employee) => [employee.id, employee]),
);

export function employeeTrainingCost(employee: EmployeeDefinition, currentLevel: number): number {
  return Math.round(employee.hireCost * 0.55 * currentLevel);
}

export function employeeSalary(employee: EmployeeDefinition, level: number): number {
  return employee.baseSalary * level;
}

export function totalDailySalaries(game: Pick<GameProgress, "employees">): number {
  return EMPLOYEES.reduce((sum, employee) => {
    const state = game.employees[employee.id];
    if (!state) return sum;
    return sum + employeeSalary(employee, state.level);
  }, 0);
}

export function wasteMultiplier(game: Pick<GameProgress, "employees">): number {
  return Math.max(0, 1 - (game.employees.cleaner?.level ?? 0) * 0.2);
}

export function staffScoreBonus(game: Pick<GameProgress, "employees">): number {
  return (
    (game.employees.assistant_chef?.level ?? 0) * 1.5 +
    (game.employees.head_chef?.level ?? 0) * 3
  );
}