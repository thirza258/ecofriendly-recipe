/**
 * Descriptions of what upgrades, staff, and skills do under the active rules.
 *
 * The official texts name official numbers. As soon as a profile changes a
 * number, the text is written from the values instead, so it never lies.
 */
import type {
  DailyEventDefinition,
  EmployeeDefinition,
  EventReward,
  GameProgress,
  ProgressionNode,
  SkillModifiers,
  UpgradeDefinition,
} from "./types";
import { EMPLOYEE_DATA, EMPLOYEE_SKILLS, UPGRADE_DATA } from "./content/upgradeData";
import { TREE_DATA } from "./content/worldData";
import { SKILL_FIELDS } from "./configuration/contentSchema";
import type { Ruleset } from "./configuration/configTypes";
import { defaultParams, type RulesetParams } from "./configuration/paramRegistry";
import { FLAVOR_ORDER } from "./flavors";
import type { ModifierSource } from "./world";
import { t } from "../i18n";

const percent = (value: number) => `${Number((value * 100).toFixed(1))}%`;
const times = (factor: number) => `×${Number(factor.toFixed(2))}`;
const changed = (factor: number | undefined): factor is number => factor !== undefined && Math.abs(factor - 1) > 0.0005;

type Effects = RulesetParams["upgradeEffects"];

const UPGRADE_TEXT: Record<string, { keys: Array<keyof Effects>; text: (effects: Effects) => string }> = {
  extra_tables: {
    keys: ["seats"],
    text: ({ seats }) => t("+{count} dining seats per level", { count: seats }),
  },
  better_stove: {
    keys: ["stove"],
    text: ({ stove }) => t("+{percent} cooking speed per level", { percent: percent(stove) }),
  },
  extra_station: {
    keys: ["stations"],
    text: ({ stations }) => t("+{count} cooking stations per level", { count: stations }),
  },
  larger_pantry: {
    keys: ["shelf"],
    text: ({ shelf }) => t("+{count} max stock per ingredient per level", { count: shelf }),
  },
  premium_fridge: {
    keys: ["fridge"],
    text: ({ fridge }) => t("−{percent} freshness decay per level", { percent: percent(fridge) }),
  },
  better_furniture: {
    keys: ["furniture"],
    text: ({ furniture }) => t("+{percent} customer patience per level", { percent: percent(furniture) }),
  },
  decoration: {
    keys: ["decorReputation", "decorReward"],
    text: ({ decorReputation, decorReward }) =>
      t("+{reputation} reputation gains, +{reward} rewards per level", {
        reputation: percent(decorReputation),
        reward: percent(decorReward),
      }),
  },
  fast_counter: {
    keys: ["counter"],
    text: ({ counter }) => t("−{percent} patience drain per level", { percent: percent(counter) }),
  },
};

const OFFICIAL_EFFECTS = defaultParams().upgradeEffects;

/** What one level of an upgrade does. */
export function upgradeEffectText(upgrade: UpgradeDefinition, rules: Ruleset): string {
  const authored = rules.snapshot.content.upgrades.find((entry) => entry.id === upgrade.id);
  const official = UPGRADE_DATA.find((entry) => entry.id === upgrade.id);
  // An author who rewrote the text knows best.
  if (authored?.effectText && authored.effectText !== official?.effectText) return upgrade.effectText;
  const { upgradeEffects } = rules.params;
  const live = UPGRADE_TEXT[upgrade.id];
  const changed = live?.keys.some((key) => upgradeEffects[key] !== OFFICIAL_EFFECTS[key]);
  return changed ? live.text(upgradeEffects) : upgrade.effectText;
}

/** A list such as "Dish score +3 · Less waste +20%". */
export function skillSummary(skills: SkillModifiers): string {
  return (Object.keys(SKILL_FIELDS) as Array<keyof SkillModifiers>)
    .filter((key) => skills[key])
    .map((key) => {
      const value = skills[key] ?? 0;
      const field = SKILL_FIELDS[key];
      const label = t(field.label);
      if (key === "morningRestock") return label;
      return `${label} +${field.kind === "number" && field.unit === "percent" ? percent(value) : value}`;
    })
    .join(" · ");
}

const sameSkills = (a: SkillModifiers, b: SkillModifiers) =>
  (Object.keys(SKILL_FIELDS) as Array<keyof SkillModifiers>).every((key) => (a[key] ?? 0) === (b[key] ?? 0));

/** What an employee does per level. */
export function employeeAbilityText(employee: EmployeeDefinition, rules: Ruleset): string {
  const authored = rules.snapshot.content.employees.find((entry) => entry.id === employee.id);
  const official = EMPLOYEE_DATA.find((entry) => entry.id === employee.id);
  const skills = employee.skills ?? {};
  const outdated =
    official !== undefined &&
    authored?.ability === official.ability &&
    !sameSkills(skills, EMPLOYEE_SKILLS[employee.id] ?? {});
  if (employee.ability && !outdated) return employee.ability;
  const summary = skillSummary(skills);
  return summary ? t("{skills} per level", { skills: summary }) : t("No special skills");
}

const OFFICIAL_NODES = new Map(TREE_DATA.flatMap((tree) => tree.nodes).map((node) => [node.id, node]));

/** The written description of a skill, or nothing when it names numbers that no longer apply. */
export function skillDescription(node: ProgressionNode & { treeId: string }, rules: Ruleset): string {
  const official = OFFICIAL_NODES.get(node.id);
  const authored = rules.snapshot.content.trees
    .find((tree) => tree.id === node.treeId)
    ?.nodes.find((entry) => entry.id === node.id);
  const outdated =
    official !== undefined &&
    authored?.description === official.description &&
    !sameSkills(node.skills, official.skills);
  return outdated ? "" : node.description;
}

/** An event's reward, such as "50 coins, 2 reputation, 3× Tomato". */
function rewardText({ coins, reputation, ingredientId, quantity }: EventReward, rules: Ruleset): string {
  const ingredient = rules.ingredientById[ingredientId];
  return [
    coins > 0 ? t("{count} coins", { count: coins }) : "",
    reputation > 0 ? t("{count} reputation", { count: reputation }) : "",
    ingredient && quantity > 0 ? `${quantity}× ${ingredient.name}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

type Today = Pick<GameProgress, "dailySpecialsServed" | "ext">;

function eventNotes(event: DailyEventDefinition, game: Today, rules: Ruleset): string[] {
  const notes: string[] = [];
  const guest = rules.customerById[event.forceArchetype ?? ""];
  if (guest && !game.dailySpecialsServed.includes(guest.id)) notes.push(t("Expected guest: {name}", { name: guest.name }));
  for (const flavor of FLAVOR_ORDER) {
    const scale = event.flavorScale?.[flavor];
    if (changed(scale)) notes.push(`${rules.flavors[flavor].label} ${times(scale)}`);
  }
  // Freshness changes once, on the first morning of a longer event.
  const first = (game.ext?.eventDays[event.id] ?? 1) >= (rules.eventById[event.id]?.durationDays ?? 1);
  if (event.freshnessBonus !== 0 && first && rules.params.freshness.enabled) {
    notes.push(`${t("Morning freshness")} ${event.freshnessBonus > 0 ? "+" : "−"}${Math.abs(event.freshnessBonus)}`);
  }
  const reward = event.reward ? rewardText(event.reward, rules) : "";
  if (event.reward && reward) {
    notes.push(
      event.reward.minServed > 0
        ? t("Reward for {count} served guests: {reward}", { count: event.reward.minServed, reward })
        : t("Reward at closing: {reward}", { reward }),
    );
  }
  return notes;
}

/** What today's events, weather, or season do besides the factors `modifierSources` lists. */
export function influenceNotes(source: ModifierSource, game: Today, rules: Ruleset): string[] {
  if (source.kind === "pace") return [];
  const notes: string[] = [];
  if (source.kind === "event") notes.push(...eventNotes(source.origin, game, rules));
  else if (changed(source.origin.eventChance)) notes.push(`${t("Event chance")} ${times(source.origin.eventChance)}`);
  if (source.kind === "season") {
    const { cravings } = source.origin;
    if (cravings.length > 0 && rules.params.seasons.cravingChance > 0) {
      notes.push(t("Popular: {names}", { names: cravings.map((flavor) => rules.flavors[flavor].label).join(", ") }));
    }
  } else {
    const missing = (source.origin.unavailable ?? []).flatMap(
      (id) => rules.ingredientById[id]?.name ?? rules.categoryByKey[id]?.label ?? [],
    );
    if (missing.length > 0) notes.push(t("Not delivered: {names}", { names: missing.join(", ") }));
  }
  return notes;
}
