import { useEffect, useMemo, useState } from "react";
import { useGameStore } from "../stores/gameStore";
import { useSettingsStore } from "../stores/settingsStore";
import {
  CATEGORIES,
  INGREDIENTS,
  INGREDIENTS_BY_ID,
} from "../domain/ingredients";
import { FLAVORS, FLAVOR_ORDER } from "../domain/flavors";
import { CUSTOMERS } from "../domain/customers";
import { OFFICIAL_RULES } from "../domain/configuration/configResolver";
import { generateFlavorTarget, generateRiddle } from "../domain/orders";
import { computeDish, evaluateDish, GRADE_COLORS, GRADE_LABELS } from "../domain/flavorEngine";
import { makeSeed, mulberry32 } from "../domain/rng";
import type {
  CustomerArchetype,
  DishEvaluation,
  FlavorTarget,
  IngredientCategory,
  Riddle,
  SlotIngredient,
} from "../domain/types";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { IngredientIcon, FlavorIcon, DishIcon } from "../sprites/food";
import { PixelIcon } from "../sprites/icons";
import { FlavorRows, MatchBadge, TargetFlavorChips } from "../components/ui/FlavorUI";
import { onDemand } from "../components/ui/onDemand";
import { playSfx } from "../services/audio";
import { scoreFlavorAgainstTarget } from "../domain/flavorEngine";
import { CustomerSprite } from "../sprites/sprites";
import { t } from "../i18n";

// Most visits only use the sandbox, so the laboratory loads on demand.
const LaboratoryPanel = onDemand("panel", () =>
  import("../components/flavor-laboratory/LaboratoryPanel").then((module) => module.LaboratoryPanel),
);

interface Practice {
  archetype: CustomerArchetype;
  target: FlavorTarget;
  riddle: Riddle;
}

function makePractice(): Practice {
  const archetype = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)];
  const rng = mulberry32(Math.floor(Math.random() * 2_000_000_000) + 1);
  const target = generateFlavorTarget(archetype, rng, 5, OFFICIAL_RULES);
  const riddle = generateRiddle(target, archetype, rng, OFFICIAL_RULES);
  return { archetype, target, riddle };
}

export function CreativeKitchen() {
  useDocumentTitle(t("Creative Kitchen — DinnerBits"));
  const goToScreen = useGameStore((state) => state.goToScreen);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const notify = useGameStore((state) => state.notify);
  const showNumbers = useSettingsStore((state) => state.showFlavorNumbers);
  const language = useSettingsStore((state) => state.language);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<IngredientCategory | "all">("all");
  const [pot, setPot] = useState<SlotIngredient[]>([]);
  const [practice, setPractice] = useState<Practice>(() => makePractice());
  const [judged, setJudged] = useState<DishEvaluation | null>(null);
  const [view, setView] = useState<"sandbox" | "laboratory">("sandbox");

  useEffect(() => {
    setPractice((current) => ({
      ...current,
      riddle: generateRiddle(
        current.target,
        current.archetype,
        mulberry32(makeSeed(current.archetype.id, language, "practice")),
        OFFICIAL_RULES,
      ),
    }));
  }, [language]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return INGREDIENTS.filter((ingredient) => {
      if (category !== "all" && ingredient.category !== category) return false;
      if (!query) return true;
      return (
        ingredient.name.toLowerCase().includes(query) ||
        ingredient.category.includes(query) ||
        FLAVOR_ORDER.some(
          (flavor) =>
            ingredient.flavors[flavor] >= 2 &&
            FLAVORS[flavor].label.toLowerCase().includes(query),
        )
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [search, category]);

  const recipe = useMemo(
    () =>
      pot.map((item) => ({
        ingredientId: item.ingredientId,
        quantity: item.quantity,
        freshness: item.freshness,
      })),
    [pot],
  );
  const calculation = useMemo(() => computeDish(recipe, OFFICIAL_RULES), [recipe]);
  const match = scoreFlavorAgainstTarget(
    calculation.flavors,
    practice.target,
    OFFICIAL_RULES,
  ).score;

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

  const remove = (id: string) => {
    setPot((current) => current.filter((item) => item.ingredientId !== id));
    setJudged(null);
    playSfx("remove");
  };

  const clear = () => {
    setPot([]);
    setJudged(null);
    playSfx("remove");
  };

  const reroll = () => {
    setPractice(makePractice());
    setJudged(null);
    playSfx("click");
  };

  const randomDish = () => {
    const shuffled = [...INGREDIENTS].sort(() => Math.random() - 0.5).slice(0, 3);
    setPot(shuffled.map((ingredient) => ({ ingredientId: ingredient.id, quantity: 1, freshness: 100 })));
    setJudged(null);
    playSfx("pop");
  };

  const judge = () => {
    if (pot.length === 0) return;
    const evaluation = evaluateDish(
      recipe,
      {
        archetype: practice.archetype,
        target: practice.target,
        patienceRemaining: practice.archetype.patience,
        patienceMax: practice.archetype.patience,
        loyalty: 0,
        event: null,
        notebookLevel: 0,
        difficultyTolerance: 0,
        staffBonus: 0,
      },
      OFFICIAL_RULES,
    );
    setJudged(evaluation);
    playSfx(evaluation.grade === "perfect" ? "perfect" : "serve");
  };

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
          <div className="font-arcade text-[0.55rem] text-cream-100">
            {t("Creative Kitchen")}
          </div>
          <div className="text-[0.52rem] text-cream-300/35">
            {t("No clock. No penalties. Just flavor.")}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <div className="mr-1 flex gap-1" role="group" aria-label={t("Workspace")}>
            {(
              [
                ["sandbox", "Sandbox"],
                ["laboratory", "Laboratory"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                className={`pixel-chip ${view === id ? "pixel-chip-active" : ""}`}
                onClick={() => {
                  playSfx("click");
                  setView(id);
                }}
              >
                {t(label)}
              </button>
            ))}
          </div>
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

      {view === "laboratory" && <LaboratoryPanel />}
      <main
        className={`min-h-0 flex-1 gap-2 overflow-y-auto p-2 lg:grid-cols-[1.02fr_0.98fr] lg:overflow-hidden ${
          view === "sandbox" ? "grid" : "hidden"
        }`}
      >
        <section className="pane min-h-[22rem] lg:min-h-0">
          <header className="pane-header">
            <span className="text-sage-400">
              <PixelIcon name="pantry" size={12} />
            </span>
            <h2 className="pane-title">{t("Infinite Pantry")}</h2>
            <span className="ml-auto text-[0.55rem] text-cream-300/40">
              {filtered.length} {t("ingredients")}
            </span>
          </header>
          <div className="flex flex-none flex-col gap-1 px-2 pt-2">
            <div className="flex gap-1.5">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-cream-300/30">
                  <PixelIcon name="eye" size={9} />
                </span>
                <input
                  className="pixel-input h-7 min-h-0 pl-6 text-[0.68rem]"
                  placeholder={t("Search the endless shelves…")}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={randomDish}
                className="pixel-btn pixel-btn-ghost pixel-btn-sm"
                title={t("Put three random ingredients in the pot")}
              >
                <PixelIcon name="sparkle" size={9} />
                {t("Random dish")}
              </button>
            </div>
            <div className="hide-scrollbar flex gap-1 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategory("all")}
                className={`pixel-chip shrink-0 py-0.5 ${category === "all" ? "pixel-chip-active" : ""}`}
              >
                {t("All")}
              </button>
              {CATEGORIES.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setCategory(category === entry.key ? "all" : entry.key)}
                  className={`pixel-chip shrink-0 py-0.5 ${
                    category === entry.key ? "pixel-chip-active" : ""
                  }`}
                >
                  <span className="h-1.5 w-1.5" style={{ background: entry.color }} />
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
          <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
            <div
              className="grid gap-1.5"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(6.4rem, 1fr))" }}
            >
              {filtered.map((ingredient) => {
                const inPot = pot.find((item) => item.ingredientId === ingredient.id);
                const flavors = FLAVOR_ORDER.filter(
                  (flavor) => ingredient.flavors[flavor] > 0,
                ).sort((a, b) => ingredient.flavors[b] - ingredient.flavors[a]);
                return (
                  <button
                    key={ingredient.id}
                    type="button"
                    onClick={() => add(ingredient.id)}
                    className={`group relative flex flex-col items-start border p-1.5 text-left transition hover:-translate-y-0.5 hover:border-ember-400/40 ${
                      inPot
                        ? "border-ember-400/50 bg-ember-400/[0.07]"
                        : "border-white/10 bg-white/[0.025]"
                    }`}
                    title={ingredient.description}
                  >
                    <div className="flex w-full items-start justify-between">
                      <IngredientIcon ingredient={ingredient} size={26} />
                      {inPot && (
                        <span className="border border-black/40 bg-ember-500 px-1 text-[0.5rem] font-bold text-[#2a1a0d]">
                          ×{inPot.quantity}
                        </span>
                      )}
                    </div>
                    <span className="mt-1 w-full truncate text-[0.6rem] font-bold text-cream-100/85">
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
                    <span className="mt-1 flex items-center gap-0.5 text-[0.45rem] text-cream-300/25 group-hover:text-ember-300/60">
                      <PixelIcon name="plus" size={6} />
                      {t("tap to add")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="pane min-h-[26rem] lg:min-h-0">
          <header className="pane-header">
            <span className="text-ember-400">
              <PixelIcon name="pot" size={12} />
            </span>
            <h2 className="pane-title">{t("Tasting Lab")}</h2>
            <span className="ml-auto text-[0.55rem] text-cream-300/40">
              {pot.reduce((sum, item) => sum + item.quantity, 0)} {t("ingredients")}
            </span>
          </header>

          <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
            <div className="border border-plum-400/20 bg-plum-400/[0.05] p-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 flex-none items-center justify-center border border-black/40 bg-black/20">
                  <CustomerSprite
                    variant={practice.archetype.sprite}
                    size={23}
                    alt={practice.archetype.name}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-[0.62rem] font-bold text-cream-100/85">
                      {practice.archetype.name}
                    </span>
                    <span className="text-[0.5rem] text-cream-300/35">
                      {practice.archetype.title}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[0.6rem] leading-snug text-cream-300/55">
                    “{practice.riddle.text}”
                  </p>
                </div>
                <button
                  type="button"
                  onClick={reroll}
                  className="pixel-btn pixel-btn-ghost pixel-btn-xs flex-none"
                  title={t("New practice craving")}
                >
                  <PixelIcon name="sparkle" size={8} />
                  {t("Reroll")}
                </button>
              </div>
              <div className="mt-1.5">
                <TargetFlavorChips target={practice.target} limit={3} size={8} />
              </div>
            </div>

            <div className="mt-2 flex min-h-[6.5rem] items-center justify-center border border-black/40 bg-[#160f1f]/55">
              {pot.length === 0 ? (
                <div className="py-3 text-center">
                  <PixelIcon name="pot" size={30} className="mx-auto text-cream-300/20" />
                  <div className="mt-1 text-[0.65rem] text-cream-300/35">
                    {t("Tap ingredients on the left to start experimenting.")}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1.5 px-2 py-2">
                  {pot.map((item) => {
                    const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
                    return (
                      <span key={item.ingredientId} title={ingredient?.name} className="relative">
                        <IngredientIcon ingredient={ingredient} size={30} />
                        {item.quantity > 1 && (
                          <span className="absolute -bottom-1 -right-1 border border-black/50 bg-[#2a1c36] px-0.5 text-[0.5rem] font-bold">
                            ×{item.quantity}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {pot.length > 0 && (
              <>
                <div className="mt-1.5 space-y-1">
                  {pot.map((item) => {
                    const ingredient = INGREDIENTS_BY_ID[item.ingredientId];
                    return (
                      <div key={item.ingredientId} className="flex items-center gap-1 border-b border-white/5 pb-1">
                        <IngredientIcon ingredient={ingredient} size={14} />
                        <span className="min-w-0 flex-1 truncate text-[0.6rem] text-cream-200/70">
                          {ingredient.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => decrease(item.ingredientId)}
                          className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70"
                          aria-label={t("Reduce {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="minus" size={7} />
                        </button>
                        <span className="w-4 text-center text-[0.6rem] font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => add(item.ingredientId)}
                          className="flex h-4 w-4 items-center justify-center border border-white/10 bg-black/25 text-cream-200/70"
                          aria-label={t("Add {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="plus" size={7} />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(item.ingredientId)}
                          className="ml-1 text-cream-300/30 hover:text-tomato-400"
                          aria-label={t("Remove {ingredient}", { ingredient: ingredient.name })}
                        >
                          <PixelIcon name="close" size={7} />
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
                    target={practice.target}
                    showNumbers={showNumbers}
                    compact
                    className="grid-cols-2"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1 border-t border-white/5 pt-1">
                    {calculation.synergies.map((synergy) => (
                      <span
                        key={synergy.id}
                        className="border border-sage-400/20 bg-sage-400/10 px-1 py-0.5 text-[0.5rem] text-sage-300"
                        title={synergy.description}
                      >
                        {synergy.label}
                      </span>
                    ))}
                    {calculation.conflicts.map((conflict) => (
                      <span
                        key={conflict.id}
                        className="border border-tomato-400/25 bg-tomato-500/10 px-1 py-0.5 text-[0.5rem] text-tomato-400"
                        title={conflict.description}
                      >
                        {conflict.label}
                      </span>
                    ))}
                    <span className="ml-auto text-[0.5rem] text-cream-300/35">
                      {t("quality")} {Math.round(calculation.quality * 100)}%
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={judge}
                    className="pixel-btn pixel-btn-primary flex-1"
                  >
                    <PixelIcon name="sparkle" size={10} />
                    {t("Taste & Judge")}
                  </button>
                  <button type="button" onClick={clear} className="pixel-btn pixel-btn-ghost">
                    {t("Clear pot")}
                  </button>
                </div>
              </>
            )}

            {judged && (
              <div
                className="anim-bounce-in mt-2 border-2 bg-black/20 p-2"
                style={{ borderColor: `${GRADE_COLORS[judged.grade]}55` }}
              >
                <div className="flex items-center gap-2">
                  <DishIcon flavor={judged.calculation.dominantFlavor} size={34} />
                  <div className="min-w-0 flex-1">
                    <div
                      className="font-arcade text-[0.58rem]"
                      style={{ color: GRADE_COLORS[judged.grade] }}
                    >
                      {GRADE_LABELS[judged.grade]} · {judged.score}/100
                    </div>
                    <div className="text-[0.54rem] text-cream-300/40">
                      {t("{name}'s reaction", { name: practice.archetype.name })}
                    </div>
                  </div>
                </div>
                <p className="mt-1.5 text-[0.65rem] italic leading-snug text-cream-200/70">
                  “{judged.customerReaction}”
                </p>
                <p className="mt-1 text-[0.58rem] leading-snug text-cream-300/45">
                  {judged.feedback}
                </p>
              </div>
            )}

            <div className="mt-2 flex items-start gap-1 text-[0.52rem] leading-snug text-cream-300/25">
              <PixelIcon name="help" size={7} className="mt-0.5 flex-none" />
              {t("Creative Kitchen never touches your restaurant save. Use it to learn pairings, test quantities, and get a feel for the six flavor dimensions.")}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
