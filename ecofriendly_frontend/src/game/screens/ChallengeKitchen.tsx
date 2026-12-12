import { useMemo, useState } from "react";
import { useGameStore } from "../stores/gameStore";
import { useSettingsStore } from "../stores/settingsStore";
import {
  INGREDIENTS,
  INGREDIENTS_BY_ID,
} from "../domain/ingredients";
import { FLAVORS, FLAVOR_ORDER } from "../domain/flavors";
import { CUSTOMER_BY_ID, CUSTOMERS } from "../domain/customers";
import {
  generateFlavorTarget,
  generateRiddle,
  targetFocusFlavors,
} from "../domain/orders";
import {
  computeDish,
  evaluateDish,
  GRADE_COLORS,
  scoreFlavorAgainstTarget,
} from "../domain/flavorEngine";
import { hashString, mulberry32, pick, shuffle } from "../domain/rng";
import type {
  CustomerArchetype,
  DishEvaluation,
  FlavorKey,
  FlavorRange,
  FlavorTarget,
  Riddle,
  SlotIngredient,
} from "../domain/types";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { CustomerSprite } from "../sprites/sprites";
import { FlavorIcon, IngredientIcon } from "../sprites/food";
import { PixelIcon } from "../sprites/icons";
import { FlavorRows, GradeStamp, MatchBadge } from "../components/ui/FlavorUI";
import { playSfx } from "../services/audio";
import { t } from "../i18n";

interface ChallengeDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  archetypeId: string;
  pantryIds: string[];
  target: FlavorTarget;
  riddle: Riddle;
  accent: string;
  isDaily?: boolean;
  dateKey?: string;
}

const BASE_RANGE: FlavorRange = { min: 0, max: 1, weight: 0.1 };

function makeTarget(parts: Partial<Record<FlavorKey, FlavorRange>>): FlavorTarget {
  const target = FLAVOR_ORDER.reduce((result, flavor) => {
    result[flavor] = { ...BASE_RANGE };
    return result;
  }, {} as FlavorTarget);
  for (const [flavor, range] of Object.entries(parts) as Array<[FlavorKey, FlavorRange]>) {
    target[flavor] = range;
  }
  return target;
}

function curatedChallenges(): ChallengeDef[] {
  const heatTarget = makeTarget({
    spicy: { min: 3, max: 5, weight: 1.65 },
    umami: { min: 3, max: 5, weight: 1.5 },
    sour: { min: 1, max: 2, weight: 0.8 },
    sweet: { min: 0, max: 1, weight: 0.45 },
  });
  const gardenTarget = makeTarget({
    bitter: { min: 3, max: 4, weight: 1.55 },
    umami: { min: 3, max: 4, weight: 1.55 },
    sweet: { min: 1, max: 2, weight: 0.7 },
    sour: { min: 0, max: 2, weight: 0.25 },
    spicy: { min: 0, max: 0, weight: 0.42 },
  });
  const dessertTarget = makeTarget({
    sweet: { min: 3, max: 5, weight: 1.7 },
    sour: { min: 2, max: 3, weight: 1.45 },
    bitter: { min: 0, max: 1, weight: 0.5 },
    umami: { min: 0, max: 2, weight: 0.2 },
    salty: { min: 0, max: 1, weight: 0.18 },
    spicy: { min: 0, max: 0, weight: 0.35 },
  });
  const oceanTarget = makeTarget({
    umami: { min: 3, max: 5, weight: 1.6 },
    salty: { min: 2, max: 3, weight: 1.4 },
    sour: { min: 1, max: 2, weight: 0.9 },
    sweet: { min: 0, max: 1, weight: 0.25 },
    bitter: { min: 0, max: 1, weight: 0.15 },
  });
  const definitions: Array<Omit<ChallengeDef, "riddle">> = [
    {
      id: "heatwave",
      name: "The Heatwave",
      tagline: "Enzo's three-note fire",
      description:
        "A dish with a bold burn, deep savor, and one bright note of acid. Sweets should stay in the background.",
      archetypeId: "spice_enzo",
      pantryIds: ["chili", "garlic", "shrimp", "soy_sauce", "ginger", "coconut_milk", "lime", "honey"],
      target: heatTarget,
      accent: "#ff7a59",
    },
    {
      id: "garden",
      name: "The Garden Table",
      tagline: "Mabel's green craving",
      description:
        "Earthy, green, and gently sweet. Build something that tastes like a warm afternoon in a vegetable garden.",
      archetypeId: "grandma_mabel",
      pantryIds: ["spinach", "mushroom", "garlic", "tomato", "basil", "butter", "salt", "lemon"],
      target: gardenTarget,
      accent: "#8fbf7f",
    },
    {
      id: "midnight",
      name: "Midnight Dessert",
      tagline: "Poppy's bittersweet mood",
      description:
        "Sweetness with a tart edge and only a whisper of bitterness. A dish for the end of the night.",
      archetypeId: "sweet_poppy",
      pantryIds: ["dark_chocolate", "honey", "passionfruit", "mango", "lemon", "coconut_milk", "butter", "sugar"],
      target: dessertTarget,
      accent: "#ffb3cf",
    },
    {
      id: "ocean",
      name: "Ocean's Edge",
      tagline: "Ravi's tide line",
      description:
        "Deep sea savor with a clean salt note and a squeeze of brightness. Keep it focused and elegant.",
      archetypeId: "traveler_ravi",
      pantryIds: ["fish", "salmon", "shrimp", "soy_sauce", "lemon", "lime", "ginger", "scallion"],
      target: oceanTarget,
      accent: "#6cc7c3",
    },
  ];

  return definitions.map((definition, index) => {
    const archetype = CUSTOMER_BY_ID[definition.archetypeId];
    const riddle = generateRiddle(
      definition.target,
      archetype,
      mulberry32(hashString(`${definition.id}-riddle-${index}`)),
    );
    return { ...definition, riddle };
  });
}

function localDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

function makeDailyChallenge(dateKey: string): ChallengeDef {
  const rng = mulberry32(hashString(`dinnerbits-daily-${dateKey}`));
  const archetype = pick(rng, CUSTOMERS);
  const target = generateFlavorTarget(archetype, rng, 5);
  const riddle = generateRiddle(target, archetype, rng);
  const focus = targetFocusFlavors(target, 0.8);
  const chosen = new Set<string>();

  for (const flavor of focus) {
    const candidates = INGREDIENTS.filter(
      (ingredient) => ingredient.flavors[flavor] >= 3,
    );
    if (candidates.length > 0) chosen.add(pick(rng, candidates).id);
  }

  const filler = shuffle(
    rng,
    INGREDIENTS.filter((ingredient) => !chosen.has(ingredient.id)),
  );
  for (const ingredient of filler) {
    if (chosen.size >= 8) break;
    chosen.add(ingredient.id);
  }

  return {
    id: `daily-${dateKey}`,
    name: "Daily Craving",
    tagline: `${new Date().toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
    })} · a fresh puzzle`,
    description:
      "One seeded craving, one limited pantry, one plate. The same puzzle for everyone today.",
    archetypeId: archetype.id,
    pantryIds: [...chosen].slice(0, 8),
    target,
    riddle,
    accent: "#ffc857",
    isDaily: true,
    dateKey,
  };
}

const BEST_KEY = "dinnerbits.challenge-bests.v1";

function loadBests(): Record<string, number> {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}

function saveBest(id: string, score: number) {
  const bests = loadBests();
  if ((bests[id] ?? -1) >= score) return bests;
  bests[id] = score;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // Best scores are a convenience; a full browser storage should not break play.
  }
  return bests;
}

export function ChallengeKitchen() {
  useDocumentTitle(t("Challenges — DinnerBits"));
  const goToScreen = useGameStore((state) => state.goToScreen);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const notify = useGameStore((state) => state.notify);
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const language = useSettingsStore((state) => state.language);
  const dateKey = useMemo(() => localDateKey(), []);
  const curated = useMemo(() => curatedChallenges(), [language]);
  const daily = useMemo(() => makeDailyChallenge(dateKey), [dateKey, language]);
  const challenges = useMemo(() => [daily, ...curated], [daily, curated]);
  const [selectedId, setSelectedId] = useState(challenges[0].id);
  const selected = challenges.find((challenge) => challenge.id === selectedId) ?? challenges[0];
  const archetype: CustomerArchetype = CUSTOMER_BY_ID[selected.archetypeId] ?? CUSTOMERS[0];
  const [pot, setPot] = useState<SlotIngredient[]>([]);
  const [judged, setJudged] = useState<DishEvaluation | null>(null);
  const [bests, setBests] = useState<Record<string, number>>(() => loadBests());

  const pantry = selected.pantryIds
    .map((id) => INGREDIENTS_BY_ID[id])
    .filter(Boolean);
  const recipe = useMemo(
    () =>
      pot.map((item) => ({
        ingredientId: item.ingredientId,
        quantity: item.quantity,
        freshness: 100,
      })),
    [pot],
  );
  const calculation = useMemo(() => computeDish(recipe), [recipe]);
  const match = scoreFlavorAgainstTarget(calculation.flavors, selected.target).score;

  const selectChallenge = (id: string) => {
    setSelectedId(id);
    setPot([]);
    setJudged(null);
    playSfx("click");
  };

  const add = (id: string) => {
    const existing = pot.find((item) => item.ingredientId === id);
    if (existing && existing.quantity >= 3) {
      notify(t("That is plenty"), t("Maximum quantity is 3."), "info");
      return;
    }
    if (!existing && pot.length >= 6) {
      notify(t("Six is the limit"), t("Too many ingredients muddle the flavor."), "info", "flame");
      return;
    }
    setPot((current) =>
      existing
        ? current.map((item) =>
            item.ingredientId === id ? { ...item, quantity: item.quantity + 1 } : item,
          )
        : [...current, { ingredientId: id, quantity: 1, freshness: 100 }],
    );
    setJudged(null);
    playSfx("pop");
  };

  const decrease = (id: string) => {
    setPot((current) =>
      current
        .map((item) =>
          item.ingredientId === id ? { ...item, quantity: item.quantity - 1 } : item,
        )
        .filter((item) => item.quantity > 0),
    );
    setJudged(null);
    playSfx("remove");
  };

  const clear = () => {
    setPot([]);
    setJudged(null);
    playSfx("remove");
  };

  const judge = () => {
    if (pot.length === 0) {
      notify(t("Empty plate"), t("Add ingredients before plating your answer."), "error");
      return;
    }
    const evaluation = evaluateDish(recipe, {
      archetype,
      target: selected.target,
      patienceRemaining: archetype.patience,
      patienceMax: archetype.patience,
      loyalty: 0,
      event: null,
      notebookLevel: 0,
      difficultyTolerance: 0,
      staffBonus: 0,
    });
    setJudged(evaluation);
    const updated = saveBest(selected.id, evaluation.score);
    setBests(updated);
    playSfx(evaluation.grade === "perfect" ? "perfect" : "serve");
    if (evaluation.grade === "perfect") {
      notify(
        t("Perfect score in the challenge"),
        t("{challenge} · {score}/100", {
          challenge: t(selected.name),
          score: evaluation.score,
        }),
        "achievement",
        "trophy",
      );
    }
  };

  const best = bests[selected.id];

  return (
    <div className="app-bg flex min-h-[100dvh] w-full flex-col lg:h-[100dvh] lg:overflow-hidden">
      <header className="flex flex-none items-center gap-2 border-b-2 border-black/60 bg-[#1a1125]/90 px-2 py-1.5 sm:px-3">
        <button
          type="button"
          onClick={() => {
            playSfx("click");
            goToScreen("menu");
          }}
          className="pixel-btn pixel-btn-ghost pixel-btn-sm"
        >
          <PixelIcon name="left" size={9} />
          {t("Main menu")}
        </button>
        <div className="ml-1 hidden sm:block">
          <div className="font-arcade text-[0.55rem] text-cream-100">{t("Challenges")}</div>
          <div className="text-[0.52rem] text-cream-300/35">
            {t("One riddle, one plate, your palate against the clock-free.")}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <span className="hidden items-center gap-1 border border-ember-400/25 bg-ember-400/10 px-1.5 py-0.5 text-[0.52rem] text-ember-300 sm:flex">
            <PixelIcon name="star" size={7} />
            {bests[selected.id] !== undefined
              ? t("Best {score}", { score: bests[selected.id] })
              : t("No record yet")}
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
            title={t("Settings")}
          >
            <PixelIcon name="gear" size={10} />
          </button>
        </div>
      </header>

      <main className="custom-scroll grid min-h-0 flex-1 gap-2 overflow-y-auto p-2 lg:overflow-hidden">
        <div className="hide-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {challenges.map((challenge) => {
            const active = challenge.id === selected.id;
            const challengeArchetype = CUSTOMER_BY_ID[challenge.archetypeId];
            return (
              <button
                key={challenge.id}
                type="button"
                onClick={() => selectChallenge(challenge.id)}
                className={`flex min-w-[10.5rem] flex-1 items-center gap-1.5 border-2 p-1.5 text-left transition ${
                  active
                    ? "border-ember-400/60 bg-ember-400/[0.08]"
                    : "border-white/10 bg-white/[0.02] hover:border-white/25"
                }`}
                style={{ borderLeft: `3px solid ${challenge.accent}` }}
              >
                <div className="flex h-8 w-8 flex-none items-center justify-center border border-black/40 bg-black/20">
                  {challengeArchetype && (
                    <CustomerSprite
                      variant={challengeArchetype.sprite}
                      size={22}
                      alt={challengeArchetype.name}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-[0.68rem] font-bold text-cream-100/85">
                      {t(challenge.name)}
                    </span>
                    {challenge.isDaily && (
                      <span className="border border-ember-400/30 bg-ember-400/10 px-0.5 text-[0.42rem] text-ember-300">
                        {t("DAILY")}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[0.5rem] text-cream-300/35">
                    {t(challenge.tagline)}
                  </div>
                  {bests[challenge.id] !== undefined && (
                    <div className="text-[0.45rem] text-ember-300/60">
                      {t("best {score}", { score: bests[challenge.id] })}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid min-h-0 gap-2 lg:grid-cols-[0.98fr_1.02fr]">
          <div className="flex min-h-0 flex-col gap-2">
            <section className="pixel-panel flex-none p-2.5">
              <div className="flex items-start gap-2">
                <div
                  className="flex h-11 w-11 flex-none items-center justify-center border-2 border-black/40"
                  style={{ background: `${selected.accent}12` }}
                >
                  <CustomerSprite variant={archetype.sprite} size={34} alt={archetype.name} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <h2 className="font-arcade text-[0.68rem] text-cream-100">
                      {t(selected.name)}
                    </h2>
                    <span className="text-[0.5rem] uppercase tracking-wide text-cream-300/35">
                      {archetype.name} · {archetype.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.58rem] leading-snug text-cream-300/40">
                    {t(selected.description)}
                  </p>
                </div>
                <div className="flex flex-none flex-col items-end text-right">
                  <span className="text-[0.5rem] text-cream-300/35">{t("BEST")}</span>
                  <span className="font-arcade text-[0.62rem] text-ember-300">
                    {best ?? "—"}
                  </span>
                </div>
              </div>
              <div className="relative mt-2 border border-black/40 bg-[#f6e7c8] px-2.5 py-2 text-[#2a1a1d] shadow-[0_3px_0_rgba(0,0,0,0.3)]">
                <div className="font-arcade text-[0.4rem] uppercase text-[#8f3a2c]">
                  {t("THE CRAVING")}
                </div>
                <p className="mt-1 text-[0.78rem] leading-snug">“{selected.riddle.text}”</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {targetFocusFlavors(selected.target, 0.8).map((flavor) => (
                    <span
                      key={flavor}
                      className="inline-flex items-center gap-0.5 border border-[#2a1a1d]/15 px-1 py-0.5 text-[0.55rem]"
                      style={{ color: FLAVORS[flavor].dark }}
                    >
                      <FlavorIcon flavor={flavor} size={7} />
                      {FLAVORS[flavor].label}
                    </span>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-[0.5rem] text-cream-300/30">
                {t("Limited pantry · up to six ingredients · no timer. Judge when you are ready.")}
              </p>
            </section>

            <section className="pane min-h-[15rem] flex-1">
              <header className="pane-header">
                <span className="text-sage-400">
                  <PixelIcon name="pantry" size={11} />
                </span>
                <h3 className="pane-title">{t("Challenge Pantry")}</h3>
                <span className="ml-auto text-[0.52rem] text-cream-300/35">
                  {t("{count} ingredients", { count: pantry.length })}
                </span>
              </header>
              <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: "repeat(auto-fill, minmax(6.2rem, 1fr))" }}
                >
                  {pantry.map((ingredient) => {
                    const inPot = pot.find((item) => item.ingredientId === ingredient.id);
                    const flavors = FLAVOR_ORDER.filter(
                      (flavor) => ingredient.flavors[flavor] > 0,
                    ).sort((a, b) => ingredient.flavors[b] - ingredient.flavors[a]);
                    return (
                      <button
                        key={ingredient.id}
                        type="button"
                        onClick={() => add(ingredient.id)}
                        className={`group flex flex-col border p-1.5 text-left transition hover:-translate-y-0.5 ${
                          inPot
                            ? "border-ember-400/50 bg-ember-400/[0.07]"
                            : "border-white/10 bg-white/[0.025] hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <IngredientIcon ingredient={ingredient} size={26} />
                          {inPot && (
                            <span className="border border-black/40 bg-ember-500 px-1 text-[0.5rem] font-bold text-[#2a1a0d]">
                              ×{inPot.quantity}
                            </span>
                          )}
                        </div>
                        <span className="mt-1 truncate text-[0.6rem] font-bold text-cream-100/85">
                          {ingredient.name}
                        </span>
                        <div className="mt-0.5 flex flex-wrap gap-0.5">
                          {flavors.slice(0, 3).map((flavor) => (
                            <span
                              key={flavor}
                              className="inline-flex items-center gap-0.5 text-[0.46rem]"
                              style={{ color: FLAVORS[flavor].color }}
                            >
                              <FlavorIcon flavor={flavor} size={6} />
                              {ingredient.flavors[flavor]}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          <section className="pane min-h-[22rem]">
            <header className="pane-header">
              <span className="text-ember-400">
                <PixelIcon name="pot" size={11} />
              </span>
              <h3 className="pane-title">{t("Your Answer")}</h3>
              <span className="ml-auto text-[0.52rem] text-cream-300/35">
                {selected.isDaily ? "resets at midnight" : "scenario"}
              </span>
            </header>
            <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
              <div className="flex min-h-[5.5rem] flex-wrap items-center justify-center gap-1.5 border border-black/40 bg-[#160f1f]/55 p-2">
                {pot.length === 0 ? (
                  <div className="text-center">
                    <PixelIcon name="pot" size={27} className="mx-auto text-cream-300/20" />
                    <div className="mt-1 text-[0.6rem] text-cream-300/35">
                      {t("Build a plate from the challenge pantry.")}
                    </div>
                  </div>
                ) : (
                  pot.map((item) => {
                    const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
                    return (
                      <span key={item.ingredientId} title={ingredient.name} className="relative">
                        <IngredientIcon ingredient={ingredient} size={28} />
                        {item.quantity > 1 && (
                          <span className="absolute -bottom-1 -right-1 border border-black/50 bg-[#2a1c36] px-0.5 text-[0.46rem] font-bold">
                            ×{item.quantity}
                          </span>
                        )}
                      </span>
                    );
                  })
                )}
              </div>

              {pot.length > 0 && (
                <>
                  <div className="mt-1.5 space-y-1">
                    {pot.map((item) => {
                      const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
                      return (
                        <div key={item.ingredientId} className="flex items-center gap-1 border-b border-white/5 pb-1">
                          <IngredientIcon ingredient={ingredient} size={13} />
                          <span className="min-w-0 flex-1 truncate text-[0.58rem] text-cream-200/70">
                            {ingredient.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => decrease(item.ingredientId)}
                            className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70"
                            aria-label={t("Reduce {ingredient}", { ingredient: ingredient.name })}
                          >
                            <PixelIcon name="minus" size={6} />
                          </button>
                          <span className="w-3 text-center text-[0.56rem] font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => add(item.ingredientId)}
                            className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70"
                            aria-label={t("Add {ingredient}", { ingredient: ingredient.name })}
                          >
                            <PixelIcon name="plus" size={6} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 border border-white/5 bg-black/10 p-2">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="micro-label text-cream-300/45">{t("Flavor profile")}</span>
                      <MatchBadge score={match} />
                    </div>
                    <FlavorRows
                      flavors={calculation.flavors}
                      target={selected.target}
                      showNumbers={showNumbers}
                      compact
                      className="grid-cols-2"
                    />
                  </div>
                </>
              )}

              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={judge}
                  disabled={pot.length === 0}
                  className="pixel-btn pixel-btn-primary flex-1"
                >
                  <PixelIcon name="bell" size={10} />
                  {t("Judge this plate")}
                </button>
                <button type="button" onClick={clear} className="pixel-btn pixel-btn-ghost">
                  {t("Reset")}
                </button>
              </div>

              {judged && (
                <div
                  className="anim-bounce-in mt-2 border-2 bg-black/20 p-2"
                  style={{ borderColor: `${GRADE_COLORS[judged.grade]}55` }}
                >
                  <div className="flex items-center gap-2">
                    <GradeStamp grade={judged.grade} score={judged.score} size="md" />
                    <div className="ml-auto text-right">
                      <div className="text-[0.5rem] text-cream-300/35">{t("personal best")}</div>
                      <div className="font-arcade text-[0.6rem] text-ember-300">
                        {bests[selected.id] ?? judged.score}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[0.64rem] italic leading-snug text-cream-200/70">
                    “{judged.customerReaction}”
                  </p>
                  <p className="mt-1 text-[0.56rem] leading-snug text-cream-300/45">
                    {judged.feedback}
                  </p>
                </div>
              )}

              <div className="mt-2 border-t border-white/5 pt-1.5 text-[0.52rem] leading-relaxed text-cream-300/25">
                {t("Challenges do not affect your restaurant save. They are here to sharpen your palate. The daily puzzle is seeded from today's date, so everyone gets the same craving.")}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}