import type {
  CustomerArchetype,
  FlavorKey,
  FlavorRange,
  FlavorTarget,
  FlavorVector,
  Riddle,
  RiddleHint,
} from "./types";
import { FLAVORS, FLAVOR_ORDER, clamp } from "./flavors";
import { getLanguage, t, type Language } from "../i18n";
import { pick, randInt, shuffle, type Rng } from "./rng";

const BASE_RANGE: FlavorRange = { min: 0, max: 1, weight: 0.1 };
const AVOID_WEIGHT = 0.42;

export function makeEmptyTarget(): FlavorTarget {
  return FLAVOR_ORDER.reduce((target, flavor) => {
    target[flavor] = { ...BASE_RANGE };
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
): FlavorTarget {
  const target = makeEmptyTarget();
  const focusCount =
    archetype.difficulty === "beginner"
      ? 2
      : archetype.difficulty === "intermediate"
        ? rng() < 0.55
          ? 2
          : 3
        : 3;

  const favoritePool = archetype.favorites.filter((flavor) => !archetype.disliked.includes(flavor));
  const allFlavors = FLAVOR_ORDER.filter((flavor) => !archetype.disliked.includes(flavor));
  const focus: FlavorKey[] = [];

  // Always include at least one personal favorite.
  if (favoritePool.length > 0) {
    const first = pick(rng, favoritePool);
    focus.push(first);
  }

  const candidates = shuffle(
    rng,
    allFlavors.filter((flavor) => !focus.includes(flavor)),
  );
  for (const flavor of candidates) {
    if (focus.length >= focusCount) break;
    focus.push(flavor);
  }

  const centerMin = archetype.difficulty === "beginner" ? 2 : 3;
  const centerMax = 4;

  for (const flavor of focus) {
    const center = randInt(rng, centerMin, centerMax);
    const halfWidth =
      archetype.difficulty === "advanced" ? randInt(rng, 0, 1) : randInt(rng, 0, 1);
    const weight =
      archetype.difficulty === "beginner"
        ? 1.3
        : archetype.difficulty === "intermediate"
          ? 1.5
          : 1.65;
    target[flavor] = {
      min: clamp(center - halfWidth, 0, 5),
      max: clamp(center + halfWidth, 0, 5),
      weight: weight + (level >= 5 ? 0.05 : 0),
    };
  }

  // Disliked flavors become avoid-notes with a small-but-real penalty.
  for (const flavor of archetype.disliked) {
    target[flavor] = { min: 0, max: 0, weight: AVOID_WEIGHT };
  }

  // A small, optional fifth "balance" note for advanced guests so dishes that
  // only chase the headline flavors still miss a little nuance.
  if (archetype.difficulty === "advanced") {
    const spare = FLAVOR_ORDER.filter(
      (flavor) => !focus.includes(flavor) && !archetype.disliked.includes(flavor),
    );
    if (spare.length > 0) {
      const echo = pick(rng, spare);
      target[echo] = { min: 0, max: 2, weight: 0.18 };
    }
  }

  return target;
}

export function targetMidpoint(range: FlavorRange): number {
  return (range.min + range.max) / 2;
}

export function targetFocusFlavors(target: FlavorTarget, minWeight = 0.6): FlavorKey[] {
  return [...FLAVOR_ORDER]
    .filter((flavor) => target[flavor].weight >= minWeight)
    .sort((a, b) => target[b].weight - target[a].weight);
}

export function formatTargetRange(range: FlavorRange): string {
  return range.min === range.max ? `${range.min}` : `${range.min}–${range.max}`;
}

export function targetToText(target: FlavorTarget): string {
  const focus = targetFocusFlavors(target);
  return focus
    .map((flavor) => `${FLAVORS[flavor].label} ${formatTargetRange(target[flavor])}`)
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

function phraseFor(flavor: FlavorKey, range: FlavorRange, rng: Rng): string {
  const strength = strengthForRange(range);
  return pick(rng, PHRASES[flavor][strength]);
}

function joinPhrases(phrases: string[], rng: Rng): string {
  if (phrases.length === 1) return phrases[0];
  if (phrases.length === 2) {
    const connector = pick(rng, ["with", "and", "balanced by"]);
    return `${phrases[0]}, ${connector} ${phrases[1]}`;
  }
  const connectorA = pick(rng, ["with", "then", "balanced by"]);
  const connectorB = pick(rng, ["and", "with", "plus"]);
  return `${phrases[0]}, ${connectorA} ${phrases[1]}, ${connectorB} ${phrases[2]}`;
}

type RiddleStrength = "light" | "medium" | "strong";
type NonEnglishLanguage = Exclude<Language, "en">;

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
  flavor: FlavorKey,
  strength: RiddleStrength,
): string {
  const noun = FLAVORS[flavor].noun;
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

function localizedAvoid(language: NonEnglishLanguage, flavor: FlavorKey): string {
  const noun = FLAVORS[flavor].noun;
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

function localizedMysteryIntro(language: NonEnglishLanguage, rng: Rng): string {
  const options: Record<NonEnglishLanguage, string[]> = {
    es: ["Un acertijo, entonces.", "El antojo habla en acertijos:", "Escucha con atención:"],
    id: ["Sebuah teka-teki, kalau begitu.", "Hasratnya berbicara dalam teka-teki:", "Dengarkan baik-baik:"],
    ja: ["では、なぞなぞです。", "食欲がなぞなぞで語りかけています：", "よく聞いてください："],
    zh: ["那就猜个谜吧。", "这份渴望在用谜语说话：", "仔细听："],
    hi: ["तो एक पहेली सुनिए।", "यह चाहत पहेली में बोलती है:", "ध्यान से सुनिए:"],
  };
  return pick(rng, options[language]);
}

function generateLocalizedRiddle(
  target: FlavorTarget,
  archetype: CustomerArchetype,
  rng: Rng,
  language: NonEnglishLanguage,
): Riddle {
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = focus.slice(0, 3);
  const hints: RiddleHint[] = [];

  const flavored = chosen.map((flavor) => {
    const strength = strengthForRange(target[flavor]);
    return {
      flavor,
      strength,
      text: localizedDescriptor(language, flavor, strength),
    };
  });

  if (flavored.length < 2) {
    const extra = FLAVOR_ORDER.find(
      (flavor) =>
        !chosen.includes(flavor) &&
        target[flavor].weight > 0.05 &&
        target[flavor].weight < 0.8,
    );
    if (extra) {
      flavored.push({
        flavor: extra,
        strength: "light",
        text: localizedDescriptor(language, extra, "light"),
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

  let text = localizedBody(
    language,
    archetype,
    flavored.map((item) => item.text),
    rng,
  );

  if (avoidFlavor) {
    const avoid = localizedAvoid(language, avoidFlavor);
    text += ` ${avoid}`;
    hints.push({ flavor: avoidFlavor, strength: "avoid", text: avoid });
  }

  if (archetype.id === "mystery_veil") {
    text = `${localizedMysteryIntro(language, rng)} ${text}`;
  }

  return { text, hints };
}

export function generateRiddle(
  target: FlavorTarget,
  archetype: CustomerArchetype,
  rng: Rng,
): Riddle {
  const language = getLanguage();
  if (language !== "en") {
    return generateLocalizedRiddle(target, archetype, rng, language);
  }
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = focus.slice(0, 3);
  const hints: RiddleHint[] = [];

  const flavored = chosen.map((flavor) => ({
    flavor,
    strength: strengthForRange(target[flavor]),
    phrase: phraseFor(flavor, target[flavor], rng),
  }));

  // If the customer mentioned fewer than two flavors, add a light note from
  // the next-highest weighted dimension so the request still feels rich.
  if (flavored.length < 2) {
    const extra = FLAVOR_ORDER.find(
      (flavor) =>
        !chosen.includes(flavor) &&
        target[flavor].weight > 0.05 &&
        target[flavor].weight < 0.8,
    );
    if (extra) {
      flavored.push({
        flavor: extra,
        strength: "light",
        phrase: phraseFor(extra, target[extra], rng),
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

  if (avoidFlavor) {
    const avoid = pick(rng, AVOID_PHRASES[avoidFlavor]);
    text += ` Please, ${avoid}.`;
    hints.push({
      flavor: avoidFlavor,
      strength: "avoid",
      text: avoid,
    });
  }

  if (archetype.id === "mystery_veil") {
    text = `${pick(rng, [
      "A riddle, then.",
      "The craving speaks in riddles:",
      "Listen closely:",
    ])} ${text}`;
  }

  return { text, hints };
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

export function riddleHintForFlavor(riddle: Riddle, flavor: FlavorKey): RiddleHint | null {
  return riddle.hints.find((hint) => hint.flavor === flavor) ?? null;
}