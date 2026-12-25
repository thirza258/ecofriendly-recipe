import type {
  EmployeeDefinition,
  GameProgress,
  Ingredient,
  SkillModifiers,
  UpgradeDefinition,
} from "./types";
import { EMPLOYEE_DATA, UPGRADE_DATA } from "./content/upgradeData";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { SEAT_LIMIT, STATION_LIMIT } from "./configuration/paramRegistry";
import { localizeRecord } from "../i18n";

// Official lists. Configured games read `rules.upgrades` and `rules.employees`.

export const UPGRADES: UpgradeDefinition[] = UPGRADE_DATA.map((upgrade) =>
  localizeRecord(upgrade, ["name", "description", "effectText"]),
);

export const UPGRADE_BY_ID: Record<string, UpgradeDefinition> = Object.fromEntries(
  UPGRADES.map((upgrade) => [upgrade.id, upgrade]),
);

export function upgradeCost(upgrade: UpgradeDefinition, level: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return Math.round(
    upgrade.baseCost * Math.pow(upgrade.costGrowth, level) * rules.params.upkeep.upgrades,
  );
}

export function getUpgradeLevel(game: Pick<GameProgress, "upgrades">, id: string): number {
  return game.upgrades[id] ?? 0;
}

/** Whole seats, stations, or levels added by skills. Only configured games have such skills. */
function skillBonus(game: Partial<Team>, rules: Ruleset, skill: "seats" | "stations" | "earlyUnlock"): number {
  return game.ext ? Math.floor(skillSum(skillSources(game, rules, true), skill) + 1e-9) : 0;
}

export function seatCapacity(
  game: Pick<GameProgress, "upgrades"> & Partial<Team>,
  rules: Ruleset,
): number {
  rules ??= OFFICIAL_RULES;
  const { restaurant, upgradeEffects } = rules.params;
  const built = Math.min(
    restaurant.maxSeats,
    restaurant.tables * restaurant.seatsPerTable +
      getUpgradeLevel(game, "extra_tables") * upgradeEffects.seats,
  );
  return Math.min(SEAT_LIMIT, built + skillBonus(game, rules, "seats"));
}

export function stationCount(
  game: Pick<GameProgress, "upgrades"> & Partial<Team>,
  rules: Ruleset,
): number {
  rules ??= OFFICIAL_RULES;
  const { restaurant, upgradeEffects } = rules.params;
  const built = Math.min(
    restaurant.maxStations,
    restaurant.stations + getUpgradeLevel(game, "extra_station") * upgradeEffects.stations,
  );
  return Math.min(STATION_LIMIT, built + skillBonus(game, rules, "stations"));
}

export function cookSpeedMultiplier(game: Pick<GameProgress, "upgrades">, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return 1 + getUpgradeLevel(game, "better_stove") * rules.params.upgradeEffects.stove;
}

export function stockCap(game: Pick<GameProgress, "upgrades">, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { restaurant, upgradeEffects } = rules.params;
  return restaurant.shelfCapacity + getUpgradeLevel(game, "larger_pantry") * upgradeEffects.shelf;
}

type Team = Pick<GameProgress, "upgrades" | "employees"> &
  Partial<Pick<GameProgress, "timeMinute" | "ext">>;

interface SkillSource {
  skills: SkillModifiers;
  /** Employee level times productivity, or 1 for a learned skill. */
  power: number;
  specialty?: string;
}

/** Whether an employee's shift covers the current time. Always true without a clock. */
export function onShift(employee: EmployeeDefinition, minute: number | undefined, rules: Ruleset): boolean {
  if (minute === undefined) return true;
  const { staffStart, staffEnd } = rules.params.service;
  return (
    minute >= Math.max(staffStart, employee.shiftStart ?? 0) &&
    minute <= Math.min(staffEnd, employee.shiftEnd ?? 1440)
  );
}

/** Everyone and everything currently granting skill bonuses, in a stable order. */
function skillSources(game: Partial<Team>, rules: Ruleset, ignoreShifts = false): SkillSource[] {
  const sources: SkillSource[] = [];
  for (const { id } of rules.snapshot.content.employees) {
    const state = game.employees?.[id];
    const employee = rules.employeeById[id];
    if (!state || !employee.skills) continue;
    if (!ignoreShifts && !onShift(employee, game.timeMinute, rules)) continue;
    sources.push({
      skills: employee.skills,
      power: state.level * (employee.productivity ?? 1),
      specialty: employee.specialty,
    });
  }
  const learned = (game.ext?.skills ?? []).flatMap((id) => {
    const node = rules.nodeById[id];
    return node ? [{ skills: node.skills, power: 1 }] : [];
  });
  // A well-led team gets more out of every other skill. Learned skills need no leading.
  const lead = skillSum([...sources, ...learned], "teamwork");
  if (lead > 0) for (const source of sources) source.power *= 1 + lead;
  return [...sources, ...learned];
}

type SkillName = Exclude<keyof SkillModifiers, "morningRestock">;

/** Combined reduction, for example 0.88 for a level 2 waiter's patience skill. */
function skillReduction(sources: SkillSource[], skill: SkillName): number {
  return sources.reduce(
    (total, { skills, power }) => total * Math.max(0, 1 - power * (skills[skill] ?? 0)),
    1,
  );
}

function skillIncrease(sources: SkillSource[], skill: SkillName): number {
  return sources.reduce(
    (total, { skills, power }) => total * (1 + power * (skills[skill] ?? 0)),
    1,
  );
}

function skillSum(sources: SkillSource[], skill: SkillName): number {
  return sources.reduce((total, { skills, power }) => total + power * (skills[skill] ?? 0), 0);
}

/** Overnight freshness loss after the refrigerator and staff skills. */
export function freshnessDecayMultiplier(game: Team, rules: Ruleset, refrigerated = true): number {
  rules ??= OFFICIAL_RULES;
  const fridge = refrigerated
    ? Math.max(0, 1 - getUpgradeLevel(game, "premium_fridge") * rules.params.upgradeEffects.fridge)
    : 1;
  return fridge * skillReduction(skillSources(game, rules, true), "freshnessDecay");
}

export function patienceMaxMultiplier(game: Pick<GameProgress, "upgrades">, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return 1 + getUpgradeLevel(game, "better_furniture") * rules.params.upgradeEffects.furniture;
}

export function patienceDrainMultiplier(game: Team, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { service, upgradeEffects } = rules.params;
  const counter = Math.max(0, 1 - getUpgradeLevel(game, "fast_counter") * upgradeEffects.counter);
  return (
    (counter * skillReduction(skillSources(game, rules), "patienceDrain") * service.patienceDrain) /
    service.efficiency
  );
}

export function rewardMultiplier(game: Team, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const decor = 1 + getUpgradeLevel(game, "decoration") * rules.params.upgradeEffects.decorReward;
  return decor * skillIncrease(skillSources(game, rules), "reward");
}

export function tipSkillMultiplier(game: Team, rules: Ruleset): number {
  return skillIncrease(skillSources(game, rules), "tips");
}

export function reputationMultiplier(game: Team, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { difficulty, upgradeEffects } = rules.params;
  const decor = 1 + getUpgradeLevel(game, "decoration") * upgradeEffects.decorReputation;
  return decor * skillIncrease(skillSources(game, rules), "reputation") * difficulty.progressionSpeed;
}

/** Cooking speed added by staff and skills, on top of the stove. */
export function cookingSpeedBonus(game: Team, rules: Ruleset): number {
  return skillSum(skillSources(game, rules), "cookingSpeed");
}

export function dishQualityBonus(game: Team, rules: Ruleset): number {
  return skillSum(skillSources(game, rules), "dishQuality");
}

export function purchaseDiscount(game: Team, rules: Ruleset): number {
  return skillReduction(skillSources(game, rules, true), "purchaseDiscount");
}

/** Price factor for sustainable ingredients. */
export function greenPriceFactor(game: Team, rules: Ruleset): number {
  return skillReduction(skillSources(game, rules, true), "greenDiscount");
}

/** Reputation factor for sustainable dishes. */
export function greenReputationMultiplier(game: Team, rules: Ruleset): number {
  return skillIncrease(skillSources(game, rules), "greenReputation");
}

export function loyaltyMultiplier(game: Team, rules: Ruleset): number {
  return skillIncrease(skillSources(game, rules), "loyalty");
}

/** How much more often guests who know the restaurant arrive. */
export function returnMultiplier(game: Team, rules: Ruleset): number {
  return skillIncrease(skillSources(game, rules), "returnRate");
}

/** The restaurant level that unlocks an ingredient, after skills that bring it forward. */
export function ingredientLevel(
  ingredient: Pick<Ingredient, "unlockLevel">,
  game: Partial<Team>,
  rules: Ruleset,
): number {
  return Math.max(1, ingredient.unlockLevel - skillBonus(game, rules, "earlyUnlock"));
}

export function notebookLevel(game: Pick<GameProgress, "upgrades">): number {
  return getUpgradeLevel(game, "recipe_notebook");
}

export const EMPLOYEES: EmployeeDefinition[] = EMPLOYEE_DATA.map((employee) =>
  localizeRecord(employee, ["name", "role", "description", "ability"]),
);

export const EMPLOYEE_BY_ID: Record<string, EmployeeDefinition> = Object.fromEntries(
  EMPLOYEES.map((employee) => [employee.id, employee]),
);

export function employeeHireCost(employee: EmployeeDefinition, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return Math.round(employee.hireCost * rules.params.upkeep.hiring);
}

export function employeeTrainingCost(
  employee: EmployeeDefinition,
  currentLevel: number,
  rules: Ruleset,
): number {
  rules ??= OFFICIAL_RULES;
  return Math.round(
    employee.hireCost * (employee.trainingRate ?? 0.55) * currentLevel * rules.params.upkeep.training,
  );
}

/** Days this employee still has to work before the next training. */
export function trainingDaysLeft(
  employee: EmployeeDefinition,
  state: { level: number; days?: number },
): number {
  return Math.max(0, (employee.experienceDays ?? 0) * state.level - (state.days ?? 0));
}

export function employeeSalary(employee: EmployeeDefinition, level: number, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  const { upkeep, difficulty } = rules.params;
  return Math.round(employee.baseSalary * level * upkeep.salaries * difficulty.dailyExpenses);
}

export function totalDailySalaries(game: Pick<GameProgress, "employees">, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return rules.snapshot.content.employees.reduce((sum, employee) => {
    const state = game.employees[employee.id];
    if (!state) return sum;
    return sum + employeeSalary(employee, state.level, rules);
  }, 0);
}

export function wasteMultiplier(game: Team, rules: Ruleset): number {
  rules ??= OFFICIAL_RULES;
  return skillReduction(skillSources(game, rules), "waste");
}

/** Score staff and skills add to a dish. Specialists count double in their category. */
export function staffScoreBonus(
  game: Team,
  rules: Ruleset,
  categories: ReadonlySet<string> = new Set(),
): number {
  rules ??= OFFICIAL_RULES;
  return skillSources(game, rules).reduce((total, { skills, power, specialty }) => {
    const bonus = power * (skills.dishScore ?? 0);
    return total + (specialty && categories.has(specialty) ? bonus * 2 : bonus);
  }, 0);
}

/** Employees and learned skills that restock low shelves each morning. */
export function morningRestockers(
  game: Team,
  rules: Ruleset,
): Array<{ id: string; level: number }> {
  const staff = rules.snapshot.content.employees.flatMap(({ id, skills }) => {
    const state = game.employees[id];
    return state && skills?.morningRestock ? [{ id, level: state.level }] : [];
  });
  const learned = (game.ext?.skills ?? []).filter((id) => rules.nodeById[id]?.skills.morningRestock);
  return [...staff, ...learned.map((id) => ({ id, level: 1 }))];
}
