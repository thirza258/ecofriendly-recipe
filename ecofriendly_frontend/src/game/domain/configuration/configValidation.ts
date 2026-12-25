/**
 * Checks a ruleset before it may be activated.
 *
 * Errors would break the game or make it unplayable and block activation.
 * Warnings point at settings that work but probably do not do what the player
 * wants. Every issue carries a path the Studio can jump to.
 */
import { t } from "../../i18n";
import { FLAVOR_ORDER } from "../flavors";
import type { FlavorKey, ProgressionNode, RuleCondition, RuleEffect } from "../types";
import type { ConfigIssue, RulesetSnapshot } from "./configTypes";
import {
  CONTENT_LISTS,
  NODE_FIELDS,
  REF_LISTS,
  SKILL_FIELDS,
  contentType,
  type ContentListKey,
  type FieldDefinition,
} from "./contentSchema";
import { formatUnit } from "./paramFormat";
import { PARAM_BY_PATH, PARAM_ENTRIES, getParam, type ParamUnit } from "./paramRegistry";
import {
  RULE_LIMITS,
  RULE_SUBJECTS,
  RULE_TARGETS,
  operatorsFor,
  type RefKind,
} from "./ruleEngine";
import { own, type PlainRecord } from "./safeData";

/** Enough to act on. A longer list would only slow the Studio down. */
const MAX_PER_SEVERITY = 200;

/** Kinds of fields that hold numbers the engine calculates with. */
const NUMERIC_FIELDS: ReadonlySet<FieldDefinition["kind"]> = new Set(["number", "flavors", "someFlavors", "ranges", "skills"]);

type Known = Record<RefKind, ReadonlyMap<string, boolean>>;

class Report {
  readonly issues: ConfigIssue[] = [];
  // Counted separately, so that many warnings can never hide an error.
  private readonly counts = { error: 0, warning: 0 };
  error(path: string, message: string) {
    this.add("error", path, message);
  }
  warn(path: string, message: string) {
    this.add("warning", path, message);
  }
  private add(severity: ConfigIssue["severity"], path: string, message: string) {
    if (this.counts[severity]++ < MAX_PER_SEVERITY) this.issues.push({ severity, path, message });
  }
}

/** Every known ID per kind, and whether that entry is switched on. */
function collectIds(snapshot: RulesetSnapshot): Known {
  const { content } = snapshot;
  const table = (entries: ReadonlyArray<{ id: string; enabled?: boolean }>) =>
    new Map(entries.map((entry) => [entry.id, entry.enabled !== false]));
  return {
    ingredient: table(content.ingredients),
    category: new Map(content.categories.map((entry) => [entry.key, true])),
    customer: table(content.customers),
    trait: table(content.traits),
    event: table(content.events),
    weather: table(content.weather),
    season: table(content.seasons),
    upgrade: table(content.upgrades),
    employee: table(content.employees),
    synergy: table(content.synergies),
  };
}

function checkNumber(
  report: Report,
  path: string,
  label: string,
  value: unknown,
  range: { min: number; max: number; step?: number; unit?: ParamUnit },
) {
  const { min, max, step = 0.01, unit = "count" } = range;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    report.error(path, t("{name} must be a number.", { name: t(label) }));
    return;
  }
  if (value < min || value > max) {
    report.error(
      path,
      t("{name} must be between {min} and {max}.", {
        name: t(label),
        min: formatUnit(min, unit),
        max: formatUnit(max, unit),
      }),
    );
  } else if (Number.isInteger(step) && !Number.isInteger(value)) {
    report.error(path, t("{name} must be a whole number.", { name: t(label) }));
  }
}

const kindName = (kind: RefKind) => t(contentType(REF_LISTS[kind]).singular);

const missingText = (kind: RefKind, id: string) => t("{kind}: “{id}” does not exist.", { kind: kindName(kind), id });

function checkRef(report: Report, known: Known, path: string, kind: RefKind, id: string) {
  const state = known[kind].get(id);
  if (state === undefined) {
    report.error(path, missingText(kind, id));
  } else if (!state) {
    report.warn(path, t("{kind}: “{id}” is switched off.", { kind: kindName(kind), id }));
  }
}

function checkConditions(
  report: Report,
  known: Known,
  path: string,
  conditions: readonly RuleCondition[],
  trigger: string,
) {
  if (conditions.length > RULE_LIMITS.conditionsPerRule) {
    report.error(path, t("A rule can have at most {count} conditions.", { count: RULE_LIMITS.conditionsPerRule }));
  }
  for (const { subject, op, value } of conditions) {
    const info = own(RULE_SUBJECTS, subject);
    if (!info) {
      report.error(path, t("Unknown condition: {id}.", { id: subject }));
      continue;
    }
    if (!(info.triggers as readonly string[]).includes(trigger)) {
      report.error(path, t("{name} cannot be checked at that moment.", { name: t(info.label) }));
    }
    if (!operatorsFor(info).includes(op)) {
      report.error(path, t("{name} cannot be compared that way.", { name: t(info.label) }));
    }
    if (info.kind === "ref" && info.ref) {
      if (typeof value === "string") checkRef(report, known, path, info.ref, value);
      else report.error(path, t("{name} needs a selection.", { name: t(info.label) }));
    } else if (info.kind === "number" || info.kind === "clock" || info.kind === "flag") {
      const every = op === "every";
      checkNumber(report, path, info.label, value, {
        min: every ? 1 : (info.min ?? 0),
        max: every ? 365 : (info.max ?? 1),
        unit: info.kind === "clock" ? "clock" : "count",
      });
    } else if (value === "") {
      report.error(path, t("{name} needs a value.", { name: t(info.label) }));
    }
  }
}

function checkEffects(
  report: Report,
  known: Known,
  path: string,
  effects: readonly RuleEffect[],
  trigger: string,
) {
  if (effects.length === 0) report.warn(path, t("This rule has no effects."));
  if (effects.length > RULE_LIMITS.effectsPerRule) {
    report.error(path, t("A rule can have at most {count} effects.", { count: RULE_LIMITS.effectsPerRule }));
  }
  for (const { target, op, value } of effects) {
    const info = own(RULE_TARGETS, target);
    if (!info) {
      report.error(path, t("Unknown effect: {id}.", { id: target }));
      continue;
    }
    if (!(info.triggers as readonly string[]).includes(trigger)) {
      report.error(path, t("{name} cannot be changed at that moment.", { name: t(info.label) }));
    }
    const range = op === "add" ? info.add : op === "multiply" ? info.multiply : undefined;
    if (range) checkNumber(report, path, info.label, value, range);
    else if (op === "unlock" && info.unlock && typeof value === "string") {
      checkRef(report, known, path, info.unlock, value);
    } else if (op === "notify" && info.notify) {
      if (typeof value !== "string" || value === "") report.error(path, t("The message is empty."));
    } else report.error(path, t("{name} does not support this kind of effect.", { name: t(info.label) }));
  }
}

function checkSkills(report: Report, path: string, skills: PlainRecord) {
  for (const [key, field] of Object.entries(SKILL_FIELDS)) {
    if (skills[key] !== undefined && field.kind === "number") {
      checkNumber(report, path, field.label, skills[key], field);
    }
  }
}

function checkNodes(report: Report, path: string, nodes: readonly ProgressionNode[], taken: Set<string>) {
  const ids = new Set(nodes.map((node) => node.id));
  for (const node of nodes) {
    if (taken.has(node.id)) report.error(path, t("The skill ID {id} is used twice.", { id: node.id }));
    taken.add(node.id);
    if (!node.name) report.error(path, t("{name} must not be empty.", { name: t("Name") }));
    const cost = NODE_FIELDS.cost;
    if (cost.kind === "number") checkNumber(report, path, cost.label, node.cost, cost);
    checkSkills(report, path, node.skills as PlainRecord);
    for (const required of node.requires) {
      if (!ids.has(required)) {
        report.error(path, t("{name} requires a skill that is not on this path.", { name: node.name }));
      }
    }
  }
  // A skill is reachable once everything it requires is. Leftovers form a loop.
  const reachable = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of nodes) {
      if (!reachable.has(node.id) && node.requires.every((id) => reachable.has(id) || !ids.has(id))) {
        reachable.add(node.id);
        grew = true;
      }
    }
  }
  if (reachable.size < ids.size) report.error(path, t("Some skills require each other and can never be learned."));
}

function checkField(
  report: Report,
  known: Known,
  field: FieldDefinition,
  path: string,
  value: unknown,
  entry: PlainRecord,
  nodeIds: Set<string>,
) {
  if (value === undefined) {
    if (!field.optional && field.kind !== "sprite") {
      report.error(path, t("{name} is missing.", { name: t(field.label) }));
    }
    return;
  }
  switch (field.kind) {
    case "number":
      checkNumber(report, path, field.label, value, field);
      break;
    case "text":
      if (!field.allowEmpty && value === "") {
        report.error(path, t("{name} must not be empty.", { name: t(field.label) }));
      }
      break;
    case "choice":
      if (!field.options.some((option) => option.value === value)) {
        report.error(path, t("{name} has an unknown value.", { name: t(field.label) }));
      }
      break;
    case "flavors":
    case "someFlavors":
      for (const key of FLAVOR_ORDER) {
        const amount = (value as Partial<Record<FlavorKey, number>>)[key];
        if (amount !== undefined) checkNumber(report, path, field.label, amount, field);
      }
      break;
    case "ref":
      if (value === "" && field.allowEmpty) break;
      if (value === "") report.error(path, t("{name} needs a selection.", { name: t(field.label) }));
      else checkRef(report, known, path, field.ref, value as string);
      break;
    case "refs": {
      const ids = value as string[];
      if (ids.length < field.min) {
        report.error(path, t("{name}: at least {count} entries are needed.", { name: t(field.label), count: field.min }));
      }
      for (const id of ids) {
        if (field.ref === "node") continue;
        if (field.ref === "ingredientOrCategory") {
          if (!known.ingredient.has(id) && !known.category.has(id)) {
            report.error(path, missingText("ingredient", id));
          }
        } else if (!known[field.ref].has(id)) {
          // A member that is only switched off does no harm: the list is just shorter.
          report.error(path, missingText(field.ref, id));
        }
      }
      break;
    }
    case "ranges":
      for (const range of Object.values(value as Record<string, { min: number; max: number }>)) {
        checkNumber(report, path, field.label, range.min, { min: 0, max: 5 });
        checkNumber(report, path, field.label, range.max, { min: 0, max: 5 });
        if (range.min > range.max) {
          report.error(path, t("{name}: the minimum is above the maximum.", { name: t(field.label) }));
        }
      }
      break;
    case "conditions":
    case "effects": {
      const trigger = field.trigger === "rule" ? String(entry.trigger) : field.trigger;
      if (field.kind === "conditions") {
        checkConditions(report, known, path, value as RuleCondition[], trigger);
      } else checkEffects(report, known, path, value as RuleEffect[], trigger);
      break;
    }
    case "skills":
      checkSkills(report, path, value as PlainRecord);
      break;
    case "weatherWeights":
      for (const [id, weight] of Object.entries(value as Record<string, number>)) {
        checkRef(report, known, path, "weather", id);
        checkNumber(report, path, field.label, weight, { min: 0, max: 100 });
      }
      break;
    case "eventReward": {
      const reward = value as { coins: number; reputation: number; ingredientId: string; quantity: number; minServed: number };
      checkNumber(report, path, "Reward coins", reward.coins, { min: 0, max: 10_000 });
      checkNumber(report, path, "Reward reputation", reward.reputation, { min: 0, max: 1000 });
      checkNumber(report, path, "Reward quantity", reward.quantity, { min: 0, max: 100, step: 1 });
      checkNumber(report, path, "Guests needed", reward.minServed, { min: 0, max: 1000, step: 1 });
      if (reward.ingredientId) checkRef(report, known, path, "ingredient", reward.ingredientId);
      break;
    }
    case "nodes":
      checkNodes(report, path, value as ProgressionNode[], nodeIds);
      break;
    default:
      break;
  }
}

function checkContent(report: Report, snapshot: RulesetSnapshot, known: Known) {
  const nodeIds = new Set<string>();
  for (const list of CONTENT_LISTS) {
    const type = contentType(list);
    const entries = snapshot.content[list] as unknown as PlainRecord[];
    const base = `content/${list}`;
    if (entries.filter((entry) => entry.enabled !== false).length > type.max) {
      report.error(base, t("{name}: at most {count} entries are allowed.", { name: t(type.plural), count: type.max }));
    }
    const seen = new Set<string>();
    for (const entry of entries) {
      const id = String(entry[type.idField]);
      if (seen.has(id)) report.error(`${base}/${id}`, t("The ID {id} is used twice.", { id }));
      seen.add(id);
      // A switched-off entry may be an unfinished draft. Its numbers still count:
      // the starting stock and team, and running games, can include it.
      const enabled = entry.enabled !== false || list === "flavors";
      for (const [name, field] of Object.entries(type.fields)) {
        if (field.kind === "id" || (!enabled && !NUMERIC_FIELDS.has(field.kind))) continue;
        checkField(report, known, field, `${base}/${id}/${name}`, entry[name], entry, nodeIds);
      }
    }
  }
  // Switching off a whole category would otherwise bury every other warning.
  const dormant = snapshot.content.synergies.filter(
    (entry) => entry.enabled !== false && entry.ingredients.some((id) => known.ingredient.get(id) === false),
  );
  for (const { id, label } of dormant.slice(0, 3)) {
    report.warn(
      `content/synergies/${id}/ingredients`,
      t("{name} cannot happen, because an ingredient is switched off.", { name: t(label) }),
    );
  }
  if (dormant.length > 3) {
    report.warn("content/synergies", t("More pairings with switched-off ingredients: {count}.", { count: dormant.length - 3 }));
  }
}

/** Two parameters where the first may not exceed the second. */
function checkOrder(report: Report, snapshot: RulesetSnapshot, low: string, high: string, strict = false) {
  const first = PARAM_BY_PATH.get(low);
  const second = PARAM_BY_PATH.get(high);
  if (!first || !second) return;
  const a = getParam(snapshot.params, first) as number;
  const b = getParam(snapshot.params, second) as number;
  if (strict ? a >= b : a > b) {
    report.error(
      low,
      t(strict ? "{a} must be below {b}." : "{a} must not be above {b}.", {
        a: t(first.definition.label),
        b: t(second.definition.label),
      }),
    );
  }
}

function checkClock(report: Report, snapshot: RulesetSnapshot) {
  const { time, arrivals, service, limits, difficulty } = snapshot.params;
  checkOrder(report, snapshot, "time.openMinute", "time.lastSeatingMinute", true);
  checkOrder(report, snapshot, "time.lastSeatingMinute", "time.closeMinute");
  checkOrder(report, snapshot, "arrivals.gapMin", "arrivals.gapMax");
  checkOrder(report, snapshot, "arrivals.lunchStart", "arrivals.lunchEnd");
  checkOrder(report, snapshot, "arrivals.dinnerStart", "arrivals.dinnerEnd");
  checkOrder(report, snapshot, "service.breakStart", "service.breakEnd");
  checkOrder(report, snapshot, "service.staffStart", "service.staffEnd");
  const seating = time.lastSeatingMinute - time.openMinute;
  if (time.firstArrivalDelay >= seating) {
    report.error("time.firstArrivalDelay", t("The first guest would arrive after the last seating."));
  }
  const pause = Math.max(
    0,
    Math.min(service.breakEnd, time.lastSeatingMinute) - Math.max(service.breakStart, time.openMinute),
  );
  if (seating > 0 && pause >= seating) {
    report.error("service.breakStart", t("The break covers the whole day, so no guest can be seated."));
  }
  if (arrivals.mode === "chance" && arrivals.chance <= 0) {
    report.error("arrivals.chance", t("With a chance of zero no guest ever arrives."));
  }

  const gap =
    arrivals.mode === "fixed"
      ? arrivals.fixedGap
      : arrivals.mode === "chance"
        ? arrivals.chanceEvery / Math.max(0.001, arrivals.chance)
        : (arrivals.gapMin + arrivals.gapMax) / 2;
  const guests = seating / Math.max(arrivals.minimumGap, gap / Math.max(0.01, difficulty.guestFrequency));
  if (guests > 1000) {
    report.error(
      "difficulty.guestFrequency",
      t("About {count} guests would arrive per day. The limit is {limit}.", { count: Math.round(guests), limit: 1000 }),
    );
  } else if (guests > 150) {
    report.warn(
      "difficulty.guestFrequency",
      t("About {count} guests would arrive per day, more than anyone can serve.", { count: Math.round(guests) }),
    );
  } else if (guests < 3) {
    report.warn("difficulty.guestFrequency", t("Fewer than three guests would arrive per day."));
  }
  const dayLength = (time.closeMinute - time.openMinute) / Math.max(0.01, time.minutesPerSecond);
  if (dayLength > 0 && dayLength < 45 && time.flow !== "turns" && time.flow !== "manual") {
    report.warn("time.minutesPerSecond", t("A whole day passes in {count} seconds.", { count: Math.round(dayLength) }));
  }
  if (time.closing === "continuous" && (time.flow === "manual" || time.flow === "turns")) {
    report.warn("time.closing", t("Days change without a report while time only moves on request."));
  }
  if (limits.queue > 0 && limits.queuePatience <= 0) {
    report.error("limits.queuePatience", t("Guests in line would leave at once."));
  }

  // Hours of single events and employees that never meet the opening hours.
  const meetsService = (from: number, to: number) =>
    Math.max(from, time.openMinute) <= Math.min(to, time.closeMinute);
  for (const event of snapshot.content.events) {
    if (event.enabled === false || meetsService(event.startMinute ?? 0, event.endMinute ?? 1440)) continue;
    report.warn(
      `content/events/${event.id}/startMinute`,
      t("{name} is never in effect during opening hours. Check when it starts and ends.", { name: t(event.title) }),
    );
  }
  for (const employee of snapshot.content.employees) {
    const from = Math.max(service.staffStart, employee.shiftStart ?? 0);
    const to = Math.min(service.staffEnd, employee.shiftEnd ?? 1440);
    if (employee.enabled === false || meetsService(from, to)) continue;
    report.warn(
      `content/employees/${employee.id}/shiftStart`,
      t("{name} is never at work during opening hours. Check the shift.", { name: t(employee.name) }),
    );
  }
}

function checkRestaurant(report: Report, snapshot: RulesetSnapshot) {
  const { restaurant, limits, quality, scoring, targets, flavor } = snapshot.params;
  const seats = restaurant.tables * restaurant.seatsPerTable;
  if (seats > restaurant.maxSeats) {
    report.error(
      "restaurant.maxSeats",
      t("{count} seats do not fit a room for {limit}.", { count: seats, limit: restaurant.maxSeats }),
    );
  }
  checkOrder(report, snapshot, "restaurant.stations", "restaurant.maxStations");
  if (limits.activeGuests < Math.min(seats, restaurant.maxSeats)) {
    report.warn("limits.activeGuests", t("Some seats stay empty because fewer guests are allowed at once."));
  }
  if (restaurant.staffCapacity === 0 && Object.keys(snapshot.content.start.staff).length > 0) {
    report.error("restaurant.staffCapacity", t("The starting team does not fit the staff limit."));
  }
  if (quality.minimum > quality.maximum) {
    report.error("quality.minimum", t("The lowest quality is above the highest."));
  }
  for (const [low, high] of [
    ["scoring.poor", "scoring.meh"],
    ["scoring.meh", "scoring.good"],
    ["scoring.good", "scoring.great"],
    ["scoring.great", "scoring.perfect"],
  ]) {
    checkOrder(report, snapshot, low, high, true);
  }
  if (scoring.headlineWeight > Math.max(targets.weightBeginner, targets.weightIntermediate, targets.weightAdvanced)) {
    report.warn("scoring.headlineWeight", t("No flavor reaches this weight, so nothing counts as a headline."));
  }
  if (targets.minimum > targets.maximum) {
    report.error("targets.minimum", t("The lowest craving is above the highest."));
  }
  const steps = [flavor.quantity1, flavor.quantity2, flavor.quantity3, flavor.quantity4, flavor.quantity5, flavor.quantity6];
  const used = steps.slice(0, limits.unitsPerIngredient);
  if (used.some((value, index) => index > 0 && value < used[index - 1])) {
    report.warn("flavor.quantity2", t("A larger quantity adds less flavor than a smaller one."));
  }
  if (flavor.contributionCap < 1) {
    report.warn("flavor.contributionCap", t("Ingredients barely add any flavor."));
  }
}

function checkFlavors(report: Report, snapshot: RulesetSnapshot) {
  const { flavors, customers } = snapshot.content;
  const enabled = new Set(flavors.filter((entry) => entry.enabled).map((entry) => entry.key));
  for (const key of FLAVOR_ORDER) {
    const entry = flavors.find((item) => item.key === key);
    if (!entry) {
      report.error("content/flavors", t("The flavor {name} is missing.", { name: key }));
      continue;
    }
    const path = `content/flavors/${key}`;
    if (entry.min >= entry.max) report.error(`${path}/min`, t("{a} must be below {b}.", { a: t("Minimum value"), b: t("Maximum value") }));
    if (entry.base < entry.min || entry.base > entry.max) {
      report.error(`${path}/base`, t("The default value of {name} is outside its range.", { name: entry.label }));
    }
    if (!entry.enabled) {
      report.warn(
        `${path}/enabled`,
        t("{name} is switched off. Its weight is shared by the remaining flavors.", { name: entry.label }),
      );
    } else if (entry.importance === 0) {
      report.warn(`${path}/importance`, t("{name} does not count toward any score.", { name: entry.label }));
    }
  }
  if (enabled.size < 2) {
    report.error("content/flavors", t("At least two flavors must stay switched on."));
  }
  if (flavors.every((entry) => !entry.enabled || entry.importance === 0)) {
    report.error("content/flavors", t("No flavor counts toward the score."));
  }
  for (const guest of customers) {
    if (guest.enabled === false) continue;
    const path = `content/customers/${guest.id}`;
    const favorites = guest.favorites.filter((key) => enabled.has(key));
    if (guest.favorites.length === 0) {
      report.warn(`${path}/favorites`, t("{name} has no favorite flavor, so cravings are random.", { name: guest.name }));
    } else if (favorites.length === 0) {
      report.warn(`${path}/favorites`, t("Every favorite flavor of {name} is switched off.", { name: guest.name }));
    }
    if (guest.favorites.some((key) => guest.disliked.includes(key))) {
      report.error(`${path}/disliked`, t("{name} likes and dislikes the same flavor.", { name: guest.name }));
    }
    if (enabled.size > 0 && [...enabled].every((key) => guest.disliked.includes(key))) {
      report.error(`${path}/disliked`, t("{name} dislikes every flavor.", { name: guest.name }));
    }
  }
}

function checkProgression(report: Report, snapshot: RulesetSnapshot, known: Known) {
  const { params, content } = snapshot;
  const { progression, seasons, economy, limits } = params;
  for (let level = 3; level <= 8; level++) {
    checkOrder(report, snapshot, `progression.level${level - 1}`, `progression.level${level}`, true);
  }
  for (let star = 3; star <= 5; star++) {
    checkOrder(report, snapshot, `progression.star${star - 1}`, `progression.star${star}`, true);
  }
  const start = progression.unlockEverything ? 8 : progression.startingLevel;
  const ingredients = content.ingredients.filter((entry) => entry.enabled !== false);
  const guests = content.customers.filter((entry) => entry.enabled !== false);
  if (ingredients.length === 0) {
    report.error("content/ingredients", t("There are no ingredients to cook with."));
  } else if (!ingredients.some((entry) => entry.unlockLevel <= start)) {
    report.error("content/ingredients", t("No ingredient is available at the starting level."));
  }
  if (guests.length === 0) {
    report.error("content/customers", t("There are no guests."));
  } else if (!guests.some((entry) => entry.unlockLevel <= start)) {
    report.error("content/customers", t("No guest visits at the starting level."));
  } else if (!guests.some((entry) => entry.unlockLevel <= start && !entry.special)) {
    report.error("content/customers", t("Only special guests visit at the starting level, and they come once a day."));
  }
  const firstLevel = params.difficulty.progressionSpeed * params.reputation.perfect;
  if (progression.startingLevel < 8 && firstLevel <= 0) {
    report.error("reputation.perfect", t("Dishes never earn reputation, so no level can be reached."));
  }

  const { stock, upgrades, staff } = content.start;
  for (const { ingredientId, quantity } of stock) {
    checkRef(report, known, "content/start/stock", "ingredient", ingredientId);
    checkNumber(report, "content/start/stock", "Starting stock", quantity, { min: 0, max: 500, step: 1 });
  }
  for (const [id, level] of Object.entries(upgrades)) {
    const upgrade = content.upgrades.find((entry) => entry.id === id);
    if (!upgrade) checkRef(report, known, "content/start/upgrades", "upgrade", id);
    else checkNumber(report, "content/start/upgrades", upgrade.name, level, { min: 0, max: upgrade.maxLevel, step: 1 });
  }
  for (const [id, level] of Object.entries(staff)) {
    const employee = content.employees.find((entry) => entry.id === id);
    if (!employee) checkRef(report, known, "content/start/staff", "employee", id);
    else checkNumber(report, "content/start/staff", employee.name, level, { min: 1, max: employee.maxLevel, step: 1 });
  }
  if (Object.keys(staff).length > params.restaurant.staffCapacity) {
    report.error("restaurant.staffCapacity", t("The starting team does not fit the staff limit."));
  }
  const usable = stock.filter(({ ingredientId, quantity }) => {
    const entry = ingredients.find((item) => item.id === ingredientId);
    return entry && quantity > 0 && entry.unlockLevel <= start;
  });
  const cheapest = Math.min(
    ...ingredients.filter((entry) => entry.unlockLevel <= start).map((entry) => entry.cost * params.market.price * params.difficulty.ingredientCost),
  );
  if (usable.length === 0 && Number.isFinite(cheapest) && economy.startingCoins + economy.overdraft < cheapest) {
    report.error("economy.startingCoins", t("The restaurant starts without stock and cannot afford any ingredient."));
  }

  if (seasons.enabled) {
    const calendar = content.seasons.filter((entry) => entry.enabled !== false);
    if (calendar.length === 0) report.error("content/seasons", t("The season calendar is empty."));
    for (const season of calendar) {
      if (!ingredients.some((entry) => !entry.seasons?.length || entry.seasons.includes(season.id))) {
        report.error(`content/seasons/${season.id}`, t("No ingredient is sold in {name}.", { name: season.name }));
      }
    }
  }
  if (params.weather.enabled && !content.weather.some((entry) => entry.enabled !== false && entry.weight > 0)) {
    report.error("content/weather", t("No weather has a chance above zero."));
  }
  if (limits.dailyEvents > 0 && params.events.enabled && !content.events.some((entry) => entry.enabled !== false)) {
    report.warn("content/events", t("Events are on, but there are none."));
  }
}

function checkEconomy(report: Report, snapshot: RulesetSnapshot) {
  const { params, content } = snapshot;
  const { economy, upkeep, difficulty, market, restaurant } = params;
  const guests = content.customers.filter((entry) => entry.enabled !== false);
  if (guests.length === 0) return;
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const generosity = mean(guests.map((entry) => entry.tipMultiplier));
  const start = params.progression.unlockEverything ? 8 : params.progression.startingLevel;
  const prices = content.ingredients
    .filter((entry) => entry.enabled !== false && entry.unlockLevel <= start)
    .map((entry) => entry.cost);
  const plate = mean(prices) * 4;
  // Pay for a good three-ingredient dish, following the reward formula.
  const pay = (score: number) =>
    (economy.basePay + plate * economy.ingredientPay + economy.payBeginner) *
    Math.max(economy.scoreFloor, score / 100) *
    economy.revenue *
    economy.spending *
    generosity;
  const good = pay(85);
  if (!Number.isFinite(good) || good < 0) {
    report.error("economy.revenue", t("These settings produce negative or infinite payments."));
    return;
  }
  if (good < 1) {
    report.warn("economy.revenue", t("Guests pay almost nothing, so the restaurant cannot earn money."));
  } else if (good > 100_000) {
    report.error("economy.revenue", t("A single dish would earn about {count} coins.", { count: Math.round(good) }));
  } else if (good > 5000) {
    report.warn("economy.revenue", t("A single dish would earn about {count} coins.", { count: Math.round(good) }));
  }
  const cost = plate * market.price * difficulty.ingredientCost;
  if (good >= 1 && cost > good) {
    report.warn("market.price", t("The ingredients of a typical dish cost more than it earns."));
  }
  const fixed =
    (upkeep.rent + upkeep.utilities + upkeep.maintenance + upkeep.operating) * difficulty.dailyExpenses;
  if (good >= 1 && fixed > Math.max(1, good - cost) * restaurant.stations * 40) {
    report.warn("upkeep.rent", t("The daily costs are higher than a busy day can earn."));
  }
  const growth = Math.pow(1 + market.inflation, Math.min(200, 100 / Math.max(1, market.inflationDays)));
  if (growth > 20) {
    report.warn("market.inflation", t("Prices are {count} times higher after 100 days.", { count: Math.round(growth) }));
  }
}

/** Every problem in a ruleset, errors first. */
export function validateSnapshot(snapshot: RulesetSnapshot): ConfigIssue[] {
  const report = new Report();
  for (const entry of PARAM_ENTRIES) {
    const value = getParam(snapshot.params, entry);
    const { definition, path } = entry;
    if (value === undefined) {
      report.error(path, t("{name} is missing.", { name: t(definition.label) }));
    } else if (definition.kind === "number") {
      checkNumber(report, path, definition.label, value, definition);
    } else if (definition.kind === "choice" && own(definition.options as Record<string, string>, String(value)) === undefined) {
      report.error(path, t("{name} has an unknown value.", { name: t(definition.label) }));
    }
  }
  const known = collectIds(snapshot);
  checkContent(report, snapshot, known);
  // Cross-checks compare values that are only meaningful when each one is fine.
  checkClock(report, snapshot);
  checkRestaurant(report, snapshot);
  checkFlavors(report, snapshot);
  checkProgression(report, snapshot, known);
  checkEconomy(report, snapshot);
  return sortIssues(report.issues);
}

export function sortIssues(issues: readonly ConfigIssue[]): ConfigIssue[] {
  return [
    ...issues.filter((issue) => issue.severity === "error"),
    ...issues.filter((issue) => issue.severity === "warning"),
  ];
}

export const hasErrors = (issues: readonly ConfigIssue[]) =>
  issues.some((issue) => issue.severity === "error");

/** Studio section that holds the setting an issue points at. */
export function contentPath(path: string): { list: ContentListKey | "start"; id: string; field: string } | null {
  const [root, list, id = "", field = ""] = path.split("/");
  if (root !== "content") return null;
  if (list === "start") return { list, id, field };
  return CONTENT_LISTS.includes(list as ContentListKey) ? { list: list as ContentListKey, id, field } : null;
}

