import type {
  CustomerArchetype,
  DialogueStyle,
  FlavorKey,
  FlavorRange,
  FlavorTarget,
  FlavorVector,
  Riddle,
  RiddleHint,
} from "./types";
import { OFFICIAL_RULES } from "./configuration/configResolver";
import type { Ruleset } from "./configuration/configTypes";
import { dialogueStyle } from "./customers";
import { FLAVOR_ORDER, clamp } from "./flavors";
import { getLanguage, t, type Language } from "../i18n";
import { chance, pick, randInt, shuffle, type Rng } from "./rng";

/** A target that accepts anything a disabled flavor could be. */
const IGNORED_RANGE: FlavorRange = { min: 0, max: 5, weight: 0 };

export function makeEmptyTarget(rules: Ruleset): FlavorTarget {
  rules ??= OFFICIAL_RULES;
  const { backgroundMaximum, backgroundWeight } = rules.params.targets;
  return FLAVOR_ORDER.reduce((target, flavor) => {
    target[flavor] = rules.flavors[flavor].enabled
      ? { min: 0, max: backgroundMaximum, weight: backgroundWeight }
      : { ...IGNORED_RANGE };
    return target;
  }, {} as FlavorTarget);
}

/**
 * Generate a customer's internal target profile.
 *
 * Important: the riddle is generated from this exact structure, so the words a
 * customer uses always correspond to the actual scoring target.
 */
export function generateFlavorTarget(
  archetype: CustomerArchetype,
  rng: Rng,
  level: number,
  rules: Ruleset,
  /** Flavors the current season makes more likely. */
  cravings: readonly FlavorKey[] = [],
): FlavorTarget {
  rules ??= OFFICIAL_RULES;
  const { targets, difficulty, seasons } = rules.params;
  const tier = archetype.targetDifficulty ?? archetype.difficulty;
  const target = makeEmptyTarget(rules);
  const allFlavors = rules.flavorOrder.filter((flavor) => !archetype.disliked.includes(flavor));
  const tierCount =
    tier === "beginner"
      ? 2
      : tier === "intermediate"
        ? rng() < targets.pairChance
          ? 2
          : 3
        : 3;
  const focusCount = clamp(
    (archetype.focusCount || tierCount) + difficulty.expectations,
    1,
    Math.max(1, allFlavors.length),
  );

  const favoritePool = archetype.favorites.filter((flavor) => allFlavors.includes(flavor));
  const focus: FlavorKey[] = [];

  // Always include at least one personal favorite.
  if (favoritePool.length > 0) {
    const first = pick(rng, favoritePool);
    focus.push(first);
  }
  const seasonal = cravings.filter((flavor) => allFlavors.includes(flavor) && !focus.includes(flavor));
  if (seasonal.length > 0 && focus.length < focusCount && chance(rng, seasons.cravingChance)) {
    focus.push(pick(rng, seasonal));
  }

  const candidates = shuffle(
    rng,
    allFlavors.filter((flavor) => !focus.includes(flavor)),
  );
  for (const flavor of candidates) {
    if (focus.length >= focusCount) break;
    focus.push(flavor);
  }

  const centerMin = tier === "beginner" ? targets.beginnerMinimum : targets.minimum;
  const centerMax = targets.maximum;
  const weight =
    tier === "beginner"
      ? targets.weightBeginner
      : tier === "intermediate"
        ? targets.weightIntermediate
        : targets.weightAdvanced;

  for (const flavor of focus) {
    const limits = rules.flavors[flavor];
    const center = randInt(rng, centerMin, centerMax);
    const halfWidth = randInt(rng, 0, targets.spread);
    const fixed = archetype.ranges?.[flavor];
    target[flavor] = {
      min: clamp(fixed?.min ?? center - halfWidth, limits.min, limits.max),
      max: clamp(fixed?.max ?? center + halfWidth, limits.min, limits.max),
      weight: weight + (level >= targets.lateLevel ? targets.lateWeight : 0),
    };
  }

  // Disliked flavors become avoid-notes with a small-but-real penalty.
  for (const flavor of archetype.disliked) {
    if (rules.flavors[flavor].enabled) {
      target[flavor] = { min: 0, max: 0, weight: targets.avoidWeight };
    }
  }

  // A small, optional fifth "balance" note for advanced guests so dishes that
  // only chase the headline flavors still miss a little nuance.
  if (tier === "advanced") {
    const spare = allFlavors.filter((flavor) => !focus.includes(flavor));
    if (spare.length > 0) {
      const echo = pick(rng, spare);
      target[echo] = { min: 0, max: targets.echoMaximum, weight: targets.echoWeight };
    }
  }

  return target;
}

export function targetMidpoint(range: FlavorRange): number {
  return (range.min + range.max) / 2;
}

/** Flavors the guest actively wants. An avoided flavor has a maximum of zero. */
export function targetFocusFlavors(target: FlavorTarget, minWeight = 0.6): FlavorKey[] {
  return [...FLAVOR_ORDER]
    .filter((flavor) => target[flavor].weight >= minWeight && target[flavor].max > 0)
    .sort((a, b) => target[b].weight - target[a].weight);
}

export function formatTargetRange(range: FlavorRange): string {
  return range.min === range.max ? `${range.min}` : `${range.min}–${range.max}`;
}

export function targetToText(target: FlavorTarget, rules: Ruleset): string {
  rules ??= OFFICIAL_RULES;
  const focus = targetFocusFlavors(target);
  return focus
    .map((flavor) => `${rules.flavors[flavor].label} ${formatTargetRange(target[flavor])}`)
    .join(" · ");
}

export function targetToVector(target: FlavorTarget): FlavorVector {
  return FLAVOR_ORDER.reduce((vector, flavor) => {
    vector[flavor] = targetMidpoint(target[flavor]);
    return vector;
  }, {} as FlavorVector);
}

const PHRASES: Record<FlavorKey, Record<"light" | "medium" | "strong", string[]>> = {
  salty: {
    light: ["lightly salted", "with just a hint of brine", "a gentle ocean note"],
    medium: ["properly salty", "with a clean, seasoned edge", "savory and salt-kissed"],
    strong: ["boldly seasoned", "deeply briny", "with a strong ocean saltiness"],
  },
  sweet: {
    light: ["a little sweet", "with a faint honeyed note", "a touch sugary"],
    medium: ["pleasantly sweet", "with a rounded honeyed warmth", "gently sugary"],
    strong: ["lusciously sweet", "deeply honeyed", "boldly sugary"],
  },
  sour: {
    light: ["a little tangy", "with a faint citrus edge", "a touch of acidity"],
    medium: ["brightly tangy", "with a clean citrus snap", "pleasantly sour"],
    strong: ["boldly sour", "puckeringly tart", "with a bracing citrus bite"],
  },
  spicy: {
    light: ["gently spicy", "with a little warmth", "a soft peppery tingle"],
    medium: ["warm and spicy", "with a proper fiery kick", "pleasantly hot"],
    strong: ["fiercely spicy", "with a bold, fiery burn", "seriously hot"],
  },
  bitter: {
    light: ["faintly bitter", "with a herbal whisper", "a touch earthy"],
    medium: ["pleasantly bitter", "with a green, earthy edge", "herbal and grounded"],
    strong: ["boldly bitter", "deeply earthy", "with an intense green bitterness"],
  },
  umami: {
    light: ["a subtle savoriness", "with a faint deep note", "a whisper of richness"],
    medium: ["richly savory", "with a deep, rounded savor", "properly umami"],
    strong: ["deeply savory", "intensely umami", "with a profound meaty depth"],
  },
};

const AVOID_PHRASES: Record<FlavorKey, string[]> = {
  salty: ["nothing too salty", "easy on the salt", "not too briny"],
  sweet: ["nothing too sweet", "not too sugary", "easy on the sweetness"],
  sour: ["nothing too sour", "not too acidic", "easy on the citrus"],
  spicy: ["nothing too spicy", "not too hot", "keep the heat gentle"],
  bitter: ["nothing too bitter", "not too earthy", "easy on the bitterness"],
  umami: ["nothing too rich", "not too heavy on the savor", "keep it light on umami"],
};

function strengthForRange(range: FlavorRange): "light" | "medium" | "strong" {
  const mid = targetMidpoint(range);
  if (mid >= 3.75) return "strong";
  if (mid >= 2.5) return "medium";
  return "light";
}

/** Descriptions for a flavor the player renamed, where the written phrases no longer fit. */
function renamedPhrases(label: string): Record<"light" | "medium" | "strong" | "avoid", string[]> {
  const name = label.toLowerCase();
  return {
    light: [`with a hint of ${name}`, `a little ${name}`],
    medium: [`with a clear note of ${name}`, `properly ${name}`],
    strong: [`with plenty of ${name}`, `boldly ${name}`],
    avoid: [`nothing too ${name}`, `easy on the ${name}`],
  };
}

function phraseFor(flavor: FlavorKey, range: FlavorRange, rng: Rng, rules: Ruleset): string {
  const strength = strengthForRange(range);
  const { renamed, label } = rules.flavors[flavor];
  return pick(rng, (renamed ? renamedPhrases(label) : PHRASES[flavor])[strength]);
}

/** What a guest says when no flavor matters to them. */
const NO_CRAVING: Record<Language, string> = {
  en: "Surprise me with anything you like.",
  es: "Sorpréndeme con lo que quieras.",
  id: "Terserah Anda, kejutkan saya.",
  ja: "おまかせでお願いします。",
  zh: "随你发挥，给我个惊喜吧。",
  hi: "अपनी पसंद से कुछ भी बना दीजिए।",
};

function joinPhrases(phrases: string[], rng: Rng): string {
  if (phrases.length === 1) return phrases[0];
  if (phrases.length === 2) {
    const connector = pick(rng, ["with", "and", "balanced by"]);
    return `${phrases[0]}, ${connector} ${phrases[1]}`;
  }
  const connectorA = pick(rng, ["with", "then", "balanced by"]);
  const connectorB = pick(rng, ["and", "with", "plus"]);
  const middle = phrases.slice(1, -1).join(", ");
  return `${phrases[0]}, ${connectorA} ${middle}, ${connectorB} ${phrases[phrases.length - 1]}`;
}

type RiddleStrength = "light" | "medium" | "strong";
type NonEnglishLanguage = Exclude<Language, "en">;

type SpokenStyle = Exclude<DialogueStyle, "default">;

/** Opening lines that give a guest their manner of speaking. */
const STYLE_OPENERS: Record<Language, Record<SpokenStyle, string[]>> = {
  en: {
    riddle: ["A riddle, then.", "The craving speaks in riddles:", "Listen closely:"],
    blunt: ["Short on time.", "No small talk.", "Simple order."],
    poetic: ["The evening hums, and so do I.", "There is a song in my appetite.", "Picture it with me."],
    formal: ["Good evening.", "If I may.", "With your permission."],
  },
  es: {
    riddle: ["Un acertijo, entonces.", "El antojo habla en acertijos:", "Escucha con atención:"],
    blunt: ["Voy con prisa.", "Sin rodeos.", "Pedido sencillo."],
    poetic: ["La noche canta, y yo con ella.", "Hay una canción en mi apetito.", "Imagínalo conmigo."],
    formal: ["Buenas noches.", "Si me lo permite.", "Con su permiso."],
  },
  id: {
    riddle: ["Sebuah teka-teki, kalau begitu.", "Hasratnya berbicara dalam teka-teki:", "Dengarkan baik-baik:"],
    blunt: ["Saya buru-buru.", "Tanpa basa-basi.", "Pesanan sederhana."],
    poetic: ["Malam bersenandung, begitu juga saya.", "Ada lagu dalam selera saya.", "Bayangkan bersama saya."],
    formal: ["Selamat malam.", "Jika boleh.", "Dengan izin Anda."],
  },
  ja: {
    riddle: ["では、なぞなぞです。", "食欲がなぞなぞで語りかけています：", "よく聞いてください："],
    blunt: ["急いでいます。", "前置きは抜きで。", "注文は簡単です。"],
    poetic: ["夜が歌い、私も歌う。", "食欲の中に歌があります。", "一緒に思い描いてください。"],
    formal: ["こんばんは。", "恐れ入りますが。", "よろしければ。"],
  },
  zh: {
    riddle: ["那就猜个谜吧。", "这份渴望在用谜语说话：", "仔细听："],
    blunt: ["我赶时间。", "不说客套话。", "点单很简单。"],
    poetic: ["夜色在哼唱，我也一样。", "我的胃口里有一首歌。", "请与我一同想象。"],
    formal: ["晚上好。", "恕我冒昧。", "若您允许。"],
  },
  hi: {
    riddle: ["तो एक पहेली सुनिए।", "यह चाहत पहेली में बोलती है:", "ध्यान से सुनिए:"],
    blunt: ["मैं जल्दी में हूँ।", "सीधी बात।", "ऑर्डर आसान है।"],
    poetic: ["शाम गुनगुना रही है, और मैं भी।", "मेरी भूख में एक गीत है।", "मेरे साथ कल्पना कीजिए।"],
    formal: ["शुभ संध्या।", "यदि अनुमति हो।", "आपकी आज्ञा से।"],
  },
};

function withStyle(text: string, archetype: CustomerArchetype, rng: Rng): string {
  const style = dialogueStyle(archetype);
  return style === "default" ? text : `${pick(rng, STYLE_OPENERS[getLanguage()][style])} ${text}`;
}

function localizedLead(
  language: NonEnglishLanguage,
  difficulty: CustomerArchetype["difficulty"],
  rng: Rng,
): string {
  const options: Record<NonEnglishLanguage, Record<string, string[]>> = {
    es: {
      beginner: ["Quiero algo", "Me apetece algo", "Busco algo"],
      intermediate: ["Busco algo", "Me gustaría algo", "Tengo antojo de algo"],
      advanced: ["Esta noche quiero algo", "Me encantaría algo", "Busco una experiencia"],
    },
    id: {
      beginner: ["Saya ingin sesuatu", "Saya sedang ingin sesuatu", "Tolong buatkan saya sesuatu"],
      intermediate: ["Saya mencari sesuatu", "Saya ingin mencoba sesuatu", "Saya sedang ngidam sesuatu"],
      advanced: ["Malam ini saya ingin sesuatu", "Saya ingin pengalaman rasa", "Tolong buatkan sesuatu yang istimewa"],
    },
    ja: {
      beginner: ["何か", "今日は何か", "少し何か"],
      intermediate: ["今日は何か", "何か少し", "気になっているのは"],
      advanced: ["今夜は何か", "特別に何か", "ぜひ何か"],
    },
    zh: {
      beginner: ["我想要一道", "来一道", "想吃一道"],
      intermediate: ["我想要一道", "今晚想吃一道", "请做一道"],
      advanced: ["今晚我想要一道", "请为我做一道", "我想尝一道"],
    },
    hi: {
      beginner: ["मुझे", "आज मुझे", "कुछ ऐसा चाहिए जो"],
      intermediate: ["मुझे", "आज मुझे", "मैं ढूंढ रहा हूँ"],
      advanced: ["आज शाम मुझे", "कुछ ख़ास चाहिए जो", "मैं चाहूँगा"],
    },
  };
  return pick(rng, options[language][difficulty] ?? options[language].beginner);
}

function localizedDescriptor(
  language: NonEnglishLanguage,
  noun: string,
  strength: RiddleStrength,
): string {
  switch (language) {
    case "es": {
      const prefix = strength === "light" ? "con apenas" : strength === "medium" ? "con suficiente" : "con bastante";
      return `${prefix} ${noun}`;
    }
    case "id": {
      const prefix = strength === "light" ? "dengan sedikit" : strength === "medium" ? "dengan cukup" : "dengan banyak";
      return `${prefix} ${noun}`;
    }
    case "ja": {
      const suffix = strength === "light" ? "控えめな" : strength === "medium" ? "ほどよい" : "しっかりした";
      return `${noun}が${suffix}`;
    }
    case "zh": {
      const suffix = strength === "light" ? "偏淡" : strength === "medium" ? "适中" : "偏重";
      return `${noun}${suffix}`;
    }
    case "hi": {
      const suffix = strength === "light" ? "कम" : strength === "medium" ? "संतुलित" : "ज़्यादा";
      return `${noun} ${suffix}`;
    }
  }
}

function localizedJoin(
  language: NonEnglishLanguage,
  parts: string[],
): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (language === "ja" || language === "zh") return parts.join("、");
  if (language === "hi") return parts.join(", ");
  const conjunction = language === "id" ? "dan" : "y";
  if (parts.length === 2) return `${parts[0]} ${conjunction} ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} ${conjunction} ${parts[parts.length - 1]}`;
}

function localizedBody(
  language: NonEnglishLanguage,
  archetype: CustomerArchetype,
  descriptors: string[],
  rng: Rng,
): string {
  const lead = localizedLead(language, archetype.difficulty, rng);
  const joined = localizedJoin(language, descriptors);
  switch (language) {
    case "es":
      return `${lead} ${joined}.`;
    case "id":
      return `${lead} ${joined}.`;
    case "ja":
      return `${lead}${joined}料理が食べたいです。`;
    case "zh":
      return `${lead}${joined}的菜。`;
    case "hi":
      return `${lead} ${joined} वाली डिश चाहिए।`;
  }
}

function localizedAvoid(language: NonEnglishLanguage, noun: string): string {
  switch (language) {
    case "es":
      return `Pero, por favor, sin exceso de ${noun}.`;
    case "id":
      return `Tapi tolong, jangan terlalu banyak ${noun}.`;
    case "ja":
      return `ただし、${noun}は控えめにしてください。`;
    case "zh":
      return `不过请避免${noun}过重。`;
    case "hi":
      return `लेकिन ${noun} ज़्यादा न रखें।`;
  }
}

function generateLocalizedRiddle(
  target: FlavorTarget,
  archetype: CustomerArchetype,
  rng: Rng,
  language: NonEnglishLanguage,
  rules: Ruleset,
): Riddle {
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = focus;
  const hints: RiddleHint[] = [];

  const flavored = chosen.map((flavor) => {
    const strength = strengthForRange(target[flavor]);
    return {
      flavor,
      strength,
      text: localizedDescriptor(language, rules.flavors[flavor].noun, strength),
    };
  });

  if (flavored.length < 2) {
    const extra = FLAVOR_ORDER.find(
      (flavor) =>
        !chosen.includes(flavor) &&
        target[flavor].max > 0 &&
        target[flavor].weight > 0.05 &&
        target[flavor].weight < 0.8,
    );
    if (extra) {
      flavored.push({
        flavor: extra,
        strength: "light",
        text: localizedDescriptor(language, rules.flavors[extra].noun, "light"),
      });
    }
  }

  for (const item of flavored) {
    hints.push({ flavor: item.flavor, strength: item.strength, text: item.text });
  }

  const avoided = FLAVOR_ORDER.filter(
    (flavor) => target[flavor].weight >= 0.3 && target[flavor].max <= 1,
  );
  const avoidFlavor = avoided.length > 0 ? pick(rng, avoided) : null;

  let text =
    flavored.length > 0
      ? localizedBody(
          language,
          archetype,
          flavored.map((item) => item.text),
          rng,
        )
      : NO_CRAVING[language];

  if (avoidFlavor) {
    const avoid = localizedAvoid(language, rules.flavors[avoidFlavor].noun);
    text += ` ${avoid}`;
    hints.push({ flavor: avoidFlavor, strength: "avoid", text: avoid });
  }

  return { text: withStyle(text, archetype, rng), hints };
}

export function generateRiddle(
  target: FlavorTarget,
  archetype: CustomerArchetype,
  rng: Rng,
  rules: Ruleset,
): Riddle {
  rules ??= OFFICIAL_RULES;
  const language = getLanguage();
  if (language !== "en") {
    return generateLocalizedRiddle(target, archetype, rng, language, rules);
  }
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = focus;
  const hints: RiddleHint[] = [];

  const flavored = chosen.map((flavor) => ({
    flavor,
    strength: strengthForRange(target[flavor]),
    phrase: phraseFor(flavor, target[flavor], rng, rules),
  }));

  // If the customer mentioned fewer than two flavors, add a light note from
  // the next-highest weighted dimension so the request still feels rich.
  if (flavored.length < 2) {
    const extra = FLAVOR_ORDER.find(
      (flavor) =>
        !chosen.includes(flavor) &&
        target[flavor].max > 0 &&
        target[flavor].weight > 0.05 &&
        target[flavor].weight < 0.8,
    );
    if (extra) {
      flavored.push({
        flavor: extra,
        strength: "light",
        phrase: phraseFor(extra, target[extra], rng, rules),
      });
    }
  }

  for (const item of flavored) {
    hints.push({ flavor: item.flavor, strength: item.strength, text: item.phrase });
  }

  const avoided = FLAVOR_ORDER.filter(
    (flavor) => target[flavor].weight >= 0.3 && target[flavor].max <= 1,
  );
  const avoidFlavor = avoided.length > 0 ? pick(rng, avoided) : null;

  if (flavored.length === 0) {
    const text = avoidFlavor
      ? `${NO_CRAVING.en} ${englishAvoid(avoidFlavor, rng, rules, hints)}`
      : NO_CRAVING.en;
    return { text: withStyle(text, archetype, rng), hints };
  }

  let body = joinPhrases(
    flavored.map((item) => item.phrase),
    rng,
  );

  // Keep the sentence grammatical: some light phrases start with "a".
  body = body.replace(/^a /, "a ");
  const lead =
    archetype.difficulty === "advanced"
      ? pick(rng, [
          "I am looking for something",
          "Tonight I want something",
          "I would love something",
        ])
      : archetype.difficulty === "intermediate"
        ? pick(rng, [
            "I am craving something",
            "Could I get something",
            "I feel like something",
          ])
        : pick(rng, [
            "I want something",
            "Can I get something",
            "I am craving something",
          ]);

  let text = `${lead} ${body}.`;

  if (avoidFlavor) text += ` ${englishAvoid(avoidFlavor, rng, rules, hints)}`;

  return { text: withStyle(text, archetype, rng), hints };
}

/** The sentence about a flavor to stay away from. Adds the matching hint. */
function englishAvoid(flavor: FlavorKey, rng: Rng, rules: Ruleset, hints: RiddleHint[]): string {
  const { renamed, label } = rules.flavors[flavor];
  const avoid = pick(rng, renamed ? renamedPhrases(label).avoid : AVOID_PHRASES[flavor]);
  hints.push({ flavor, strength: "avoid", text: avoid });
  return `Please, ${avoid}.`;
}

export function relationshipGreeting(
  _archetype: CustomerArchetype,
  lastScore: number,
  lastDish: string | undefined,
  rng: Rng,
): string {
  if (lastScore >= 85) {
    return pick(rng, [
      lastDish
        ? `The ${lastDish} you made last time was wonderful. I could not stay away.`
        : "Last time was wonderful. I could not stay away.",
      lastDish
        ? `I am still thinking about that ${lastDish}. Let's see what you do today.`
        : "I am still thinking about my last meal here.",
      "You have set a dangerously high bar. I am back anyway.",
    ]);
  }
  if (lastScore >= 65) {
    return pick(rng, [
      "Last time was lovely. I am curious what you will make today.",
      lastDish
        ? `That ${lastDish} had promise. Let's see how today goes.`
        : "I enjoyed myself last time. Surprise me again.",
      "Back for another try. I have a good feeling about today.",
    ]);
  }
  return pick(rng, [
    "Last time was... interesting. I am giving you another chance.",
    lastDish
      ? `The ${lastDish} was not quite my craving. I hope today is different.`
      : "I did not love my last dish. But everyone deserves a second chance.",
    "I came back because I believe in second chances. Do not make me regret it.",
  ]);
}

export function generateDishNameFromIngredients(names: string[]): string {
  if (names.length === 0) return t("Mystery Plate");
  if (names.length === 1) return names[0];
  return `${names.slice(0, 2).join(" & ")}${names.length > 2 ? ` ${t("Medley")}` : ""}`;
}

/**
 * Language-independent key for a dish, matching how dishes are named: the first
 * two ingredients, and whether there were more.
 */
export function dishKey(ingredientIds: readonly string[]): string {
  return ingredientIds.slice(0, 2).join("+") + (ingredientIds.length > 2 ? "+*" : "");
}

export function dishNameFromKey(key: string, rules: Ruleset): string {
  const names = key
    .split("+")
    .filter(Boolean)
    .map((id) => rules.ingredientById[id]?.name ?? id);
  return generateDishNameFromIngredients(names);
}

export function riddleHintForFlavor(riddle: Riddle, flavor: FlavorKey): RiddleHint | null {
  return riddle.hints.find((hint) => hint.flavor === flavor) ?? null;
}
