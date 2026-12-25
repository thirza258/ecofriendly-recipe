/** A restaurant with every optional system switched on. */
import type { RulesetSnapshot } from "../../src/game/domain/configuration/configTypes";
import { getParam, withParam, type ParamEntry, type ParamOverrides } from "../../src/game/domain/configuration/paramRegistry";
import type { FieldDefinition } from "../../src/game/domain/configuration/contentSchema";
import { rulesWith } from "./customGame";

/** Settings that only matter together with another one. */
export const PARAM_SETUPS: Record<string, ParamOverrides> = {
  "time.turnMinutes": { time: { flow: "turns" } },
  "arrivals.fixedGap": { arrivals: { mode: "fixed" } },
  "arrivals.chance": { arrivals: { mode: "chance" } },
  "arrivals.chanceEvery": { arrivals: { mode: "chance" } },
  "limits.activeGuests": { restaurant: { tables: 20, maxSeats: 20 }, limits: { activeGuests: 2 } },
  "limits.queue": { restaurant: { tables: 1, maxSeats: 1 }, limits: { queue: 1 }, difficulty: { guestFrequency: 3 } },
  "limits.queuePatience": { restaurant: { tables: 1, maxSeats: 1 } },
  "restaurant.tables": { restaurant: { maxSeats: 24 } },
  "restaurant.seatsPerTable": { restaurant: { maxSeats: 24 } },
  "restaurant.maxSeats": { restaurant: { tables: 20 } },
  "restaurant.maxStations": { restaurant: { stations: 4 } },
  "restaurant.coldCapacity": { restaurant: { coldCapacity: 25 } },
  "restaurant.staffCapacity": { restaurant: { staffCapacity: 4 } },
  "arrivals.levelSpeedupCap": { arrivals: { levelSpeedup: 0.05 } },
  "upgradeEffects.seats": { restaurant: { maxSeats: 24 } },
  "quality.maximum": { quality: { base: 0.9, maximum: 1 } },
  "flavor.contributionCap": { flavor: { contributionCap: 2 } },
  "synergy.limit": { synergy: { limit: 1 } },
  "synergy.qualityCap": { synergy: { qualityCap: 1 } },
  "scoring.favoriteCap": { scoring: { favoriteCap: 1 } },
  "scoring.dislikeCap": { scoring: { dislikeCap: 2 } },
  "scoring.loyaltyCap": { scoring: { loyaltyCap: 1 } },
};

export function busySnapshot(extra: ParamOverrides = {}): RulesetSnapshot {
  const base = rulesWith(
    {
      arrivals: { mode: "rush" },
      limits: { queue: 3, dailyEvents: 2, unitsPerIngredient: 6, dailyOrders: 14 },
      difficulty: { dynamic: true },
      restaurant: { pantryCapacity: 90, coldCapacity: 60, stations: 1 },
      service: { breakStart: 840, breakEnd: 870, staffStart: 600, staffEnd: 1200, workload: 0.1 },
      quality: { textureBonus: 0.02 },
      guests: { requestChance: 0.5, loyaltyTip: 0.05 },
      economy: { tipsPaid: true, startingCoins: 900 },
      market: { selling: true, inflation: 0.02, inflationDays: 1 },
      upkeep: { rent: 20, rentPerLevel: 5, utilities: 5, utilitiesPerDish: 1, maintenance: 5, operating: 3, tax: 0.1, finance: true },
      progression: { trees: true, startingLevel: 3, startingReputation: 200, dailyCoins: 5, dailyReputation: 2 },
      weather: { enabled: true },
      seasons: { enabled: true },
      sustainability: { impact: 2, local: 8 },
    },
    (content) => {
      const fish = content.ingredients[0];
      content.ingredients.push({
        ...structuredClone(fish),
        id: "probe",
        name: "Probe Root",
        flavors: { salty: 1, sweet: 2, sour: 0, spicy: 1, bitter: 2, umami: 3 },
        cost: 8,
        rarity: 2,
        unlockLevel: 1,
        sustainable: true,
        tags: ["probe"],
        intensity: 1.2,
        sellPrice: 3,
        rewardBonus: 4,
        rarityMultiplier: 1.5,
        stockCap: 12,
        bulkDiscount: true,
        initialFreshness: 90,
        maxFreshness: 95,
        decayRate: 9,
        spoilAt: 20,
        spoilEffect: "sour",
        refrigerated: true,
        storage: "cold",
        local: true,
        impact: 3,
        wasteClass: "landfill",
        cookTime: 1.4,
        quality: 0.04,
        texture: "crisp",
        avoidWith: ["lemon"],
        cookingEffect: "deepen",
      });
      const lemon = content.ingredients.find((entry) => entry.id === "lemon");
      if (lemon) lemon.texture = "juicy";
      const guest = content.customers[0];
      content.customers.push({
        ...structuredClone(guest),
        id: "probe_guest",
        name: "Probe",
        special: false,
        category: "Regulars",
        unlockLevel: 1,
        drain: 1.3,
        arrivalWeight: 3,
        budget: 60,
        returnRate: 2,
        loyaltyGrowth: 2,
        loyaltyDecay: 1,
        focusCount: 3,
        targetDifficulty: "advanced",
        ranges: { salty: { min: 2, max: 3 } },
        weights: { umami: 2 },
        strictAvoid: true,
        signature: ["probe"],
        traits: ["probe_trait"],
      });
      content.traits.push({
        id: "probe_trait",
        name: "Curious",
        description: "",
        patience: 1.2,
        tip: 1.5,
        tolerance: 3,
        reputation: 1.5,
        spending: 1.3,
        loyalty: 1.5,
        returnRate: 2,
        varietyBonus: 4,
        ecoBonus: 3,
        ecoPenalty: 5,
        signatureBonus: 4,
        perfectPay: 1.4,
        hidesCraving: false,
      });
      content.synergies.push({
        id: "probe_pair",
        label: "Probe Pair",
        description: "",
        ingredients: ["probe", "lemon"],
        bonus: { sweet: 1, umami: -1 },
        stacks: 1,
        priority: 0,
        minLevel: 1,
        hidden: false,
        rarity: "common",
        conditions: [{ subject: "dish.units", op: ">=", value: 2 }],
      });
      content.conflicts.push({
        id: "probe_conflict",
        name: "Probe Clash",
        description: "",
        trigger: "dish",
        match: "all",
        conditions: [
          { subject: "dish.tag", op: "==", value: "probe" },
          { subject: "dish.units", op: ">=", value: 9 },
        ],
        effects: [{ target: "dish.quality", op: "multiply", value: 0.9 }],
      });
      content.rules.push({
        id: "probe_rule",
        name: "Probe Rent",
        description: "",
        trigger: "dayEnd",
        match: "all",
        conditions: [
          { subject: "time.day", op: ">=", value: 2 },
          { subject: "restaurant.level", op: ">=", value: 1 },
        ],
        effects: [{ target: "cost.rent", op: "add", value: 25 }],
      });
      content.rules.push({
        id: "probe_regulars",
        name: "Regulars tip more",
        description: "",
        trigger: "order",
        match: "all",
        conditions: [{ subject: "customer.category", op: "==", value: "Regulars" }],
        effects: [{ target: "order.score", op: "add", value: 2 }],
      });
      content.events.push({
        id: "probe_event",
        title: "Probe Day",
        description: "",
        hint: "",
        icon: "star",
        accent: "#ffc857",
        weight: 3,
        days: [1],
        minLevel: 1,
        durationDays: 1,
        startMinute: 540,
        endMinute: 1200,
        conditions: [],
        spawnMultiplier: 1.3,
        patienceMultiplier: 0.9,
        drainMultiplier: 1.2,
        forceArchetype: "probe_guest",
        rewardMultiplier: 1.2,
        tipMultiplier: 1.3,
        priceMultiplier: 1.1,
        freshnessBonus: -6,
        decayMultiplier: 1.4,
        flavorScale: { sour: 1.2 },
        effect: "glow",
        reward: { coins: 30, reputation: 2, ingredientId: "probe", quantity: 2, minServed: 1 },
      });
      Object.assign(content.employees[0], {
        productivity: 1.2,
        trainingRate: 0.5,
        experienceDays: 3,
        specialty: "seafood",
        skills: { patienceDrain: 0.06, dishScore: 2 },
        shiftStart: 660,
        shiftEnd: 1440,
      });
      content.achievements.push({
        id: "probe_goal",
        name: "Probe Goal",
        description: "",
        icon: "star",
        metric: "served",
        target: 7,
      });
      content.start = {
        stock: [
          { ingredientId: "probe", quantity: 10 },
          { ingredientId: "fish", quantity: 10 },
          { ingredientId: "lemon", quantity: 10 },
        ],
        upgrades: Object.fromEntries(content.upgrades.map((entry) => [entry.id, 1])),
        staff: { waiter: 1, pantry_manager: 1, assistant_chef: 1, cleaner: 1 },
      };
    },
  );
  return Object.keys(extra).length === 0 ? base : { params: rulesWithParams(base, extra), content: base.content };
}

function rulesWithParams(base: RulesetSnapshot, extra: ParamOverrides) {
  const params = structuredClone(base.params) as unknown as Record<string, Record<string, unknown>>;
  for (const [group, values] of Object.entries(extra)) Object.assign(params[group], values);
  return params as unknown as RulesetSnapshot["params"];
}

/** The same rules with one setting moved to a clearly different valid value. */
export function changedParam(snapshot: RulesetSnapshot, entry: ParamEntry): RulesetSnapshot {
  const current = getParam(snapshot.params, entry);
  const { definition } = entry;
  let next: unknown;
  if (definition.kind === "toggle") next = !current;
  else if (definition.kind === "choice") next = Object.keys(definition.options).find((key) => key !== current);
  else if (definition.kind === "text") next = `${String(current)} two`;
  else {
    const value = current as number;
    const room = Math.max(definition.step, (definition.max - definition.min) * 0.25);
    const raw = value + room <= definition.max ? value + room : value - room;
    next = Math.max(definition.min, Math.min(definition.max, definition.min + Math.round((raw - definition.min) / definition.step) * definition.step));
  }
  return { params: withParam(snapshot.params, entry, next as never), content: snapshot.content };
}

/** A clearly different valid value for one content field. */
export function changedField(field: FieldDefinition, current: unknown, name: string): unknown {
  switch (field.kind) {
    case "toggle":
      return !(current ?? field.default);
    case "choice":
      return field.options.find((option) => option.value !== (current ?? field.default))?.value;
    case "text":
      // The same texture as the lemon, so the two no longer contrast.
      return name === "texture" ? "juicy" : `${String(current ?? "")} two`.trim().slice(0, field.max);
    case "number": {
      const value = (current as number | undefined) ?? field.default;
      // Small scales such as levels move by half their range, wide ones by the current value.
      const span = field.max - field.min;
      const room = Math.max(field.step, span <= 10 ? span / 2 : Math.min(span / 4, Math.max(4 * field.step, value)));
      const raw = value + room <= field.max ? value + room : value - room;
      return Math.max(field.min, Math.min(field.max, field.min + Math.round((raw - field.min) / field.step) * field.step));
    }
    case "flavors":
      return { ...(current as Record<string, number>), bitter: 5, sweet: 0 };
    case "someFlavors":
      return { spicy: name === "flavorScale" ? 0.5 : 2 };
    case "flavorList":
      return name === "disliked" ? ["sweet"] : ["bitter"];
    case "ranges":
      return { umami: { min: 5, max: 5 } };
    case "tags":
      return ["other"];
    case "days":
      return [2, 3];
    case "ref":
      return name === "specialty" ? "spices" : name === "category" ? "spices" : "spice_enzo";
    case "refs":
      return name === "traits" ? ["generous"] : name === "avoidWith" ? ["salt"] : name === "seasons" ? ["winter"] : ["fish", "salt"];
    case "conditions":
      return [{ subject: "restaurant.level", op: ">=", value: 8 }];
    case "effects":
      return name === "effects" ? [{ target: "cost.utilities", op: "add", value: 11 }, { target: "flavor.sour", op: "add", value: 1 }] : [];
    case "skills":
      return { reward: 0.4 };
    case "weatherWeights":
      return { snowy: 50 };
    case "eventReward":
      return { coins: 90, reputation: 9, ingredientId: "", quantity: 0, minServed: 0 };
    case "reactions":
      return Object.fromEntries(["perfect", "great", "good", "meh", "poor", "terrible"].map((grade) => [grade, ["Changed."]]));
    case "nodes":
      return (current as Array<Record<string, unknown>>).map((node) => ({ ...node, cost: 9 }));
    default:
      return undefined;
  }
}
