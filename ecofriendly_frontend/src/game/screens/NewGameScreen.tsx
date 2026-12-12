import { useState } from "react";
import { useGameStore } from "../stores/gameStore";
import { useSettingsStore } from "../stores/settingsStore";
import { getSaveSummaries } from "../services/saveService";
import {
  DIFFICULTY_DESCRIPTIONS,
  DIFFICULTY_LABELS,
  GAME_CONFIG,
} from "../domain/config";
import { INITIAL_INGREDIENT_IDS, INGREDIENTS_BY_ID } from "../domain/ingredients";
import type { GameDifficulty } from "../domain/types";
import { CustomerSprite } from "../sprites/sprites";
import { IngredientIcon } from "../sprites/food";
import { PixelIcon } from "../sprites/icons";
import { playSfx } from "../services/audio";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { t } from "../i18n";

const CHEF_NAMES = ["Chef Rowan", "Chef Mira", "Chef Juniper", "Chef Basil", "Chef Nico"];
const RESTAURANT_NAMES = [
  "The Copper Ladle",
  "Honey & Smoke",
  "The Night Market",
  "Little Ember",
  "The Salted Pear",
];

const DIFFICULTY_ICONS: Record<GameDifficulty, "heart" | "star" | "flame"> = {
  cozy: "heart",
  classic: "star",
  chaotic: "flame",
};

export function NewGameScreen() {
  useDocumentTitle(t("New Restaurant — DinnerBits"));
  const startNewGame = useGameStore((state) => state.startNewGame);
  const goToScreen = useGameStore((state) => state.goToScreen);
  const defaultDifficulty = useSettingsStore((state) => state.gameplayDifficulty);
  const [chefName, setChefName] = useState("Chef Rowan");
  const [restaurantName, setRestaurantName] = useState("The Copper Ladle");
  const [difficulty, setDifficulty] = useState<GameDifficulty>(defaultDifficulty);
  const summaries = getSaveSummaries();
  const hasSave = Boolean(summaries.auto || summaries.backup);
  const previewIngredients = INITIAL_INGREDIENT_IDS.slice(0, 7)
    .map((id) => INGREDIENTS_BY_ID[id])
    .filter(Boolean);

  const surprise = () => {
    setChefName(CHEF_NAMES[Math.floor(Math.random() * CHEF_NAMES.length)]);
    setRestaurantName(
      RESTAURANT_NAMES[Math.floor(Math.random() * RESTAURANT_NAMES.length)],
    );
    playSfx("pop");
  };

  const start = () => {
    playSfx("click");
    startNewGame({
      chefName: chefName.trim() || "Chef",
      restaurantName: restaurantName.trim() || "The Little Ladle",
      difficulty,
    });
  };

  return (
    <div className="app-bg relative min-h-screen w-full overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_20%,rgba(255,200,87,0.09),transparent_50%),radial-gradient(ellipse_at_10%_90%,rgba(108,199,195,0.07),transparent_50%)]" />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[72rem] flex-col px-3 py-3 sm:px-6 sm:py-5">
        <header className="flex items-center gap-2">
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
          <div className="ml-auto flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 bg-sage-400" />
            <span className="text-[0.55rem] text-cream-300/35">{t("New restaurant")}</span>
          </div>
        </header>

        <div className="flex flex-1 items-center py-4">
          <div className="w-full">
            <div className="mb-3">
              <div className="flex items-center gap-2 text-[0.55rem] uppercase tracking-[0.2em] text-ember-300/70">
                <span className="h-1 w-1 bg-ember-400" />
                {t("Day one begins with a small kitchen and a big appetite")}
              </div>
              <h1 className="mt-1.5 font-arcade text-[clamp(1.25rem,3vw,1.75rem)] leading-relaxed text-cream-100 text-shadow-pixel">
                {t("Open Your Restaurant")}
              </h1>
              <p className="mt-1 max-w-xl text-[0.76rem] leading-relaxed text-cream-300/55">
                {t("Choose a name, a mood, and a difficulty. The flavor engine and your save live in this browser, so you can keep cooking offline.")}
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
              <form
                className="pixel-panel p-3 sm:p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  start();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="micro-label mb-1 block text-cream-300/50">{t("Chef name")}</span>
                    <input
                      className="pixel-input"
                      value={chefName}
                      maxLength={24}
                      onChange={(event) => setChefName(event.target.value)}
                      placeholder={t("Chef")}
                      autoFocus
                    />
                  </label>
                  <label className="block">
                    <span className="micro-label mb-1 block text-cream-300/50">{t("Restaurant name")}</span>
                    <input
                      className="pixel-input"
                      value={restaurantName}
                      maxLength={28}
                      onChange={(event) => setRestaurantName(event.target.value)}
                      placeholder={t("The Little Ladle")}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={surprise}
                  className="mt-1.5 inline-flex items-center gap-1 text-[0.58rem] text-cream-300/35 hover:text-ember-300"
                >
                  <PixelIcon name="sparkle" size={8} />
                  {t("Surprise me")}
                </button>

                <div className="mt-4">
                  <span className="micro-label mb-1.5 block text-cream-300/50">
                    {t("Service difficulty")}
                  </span>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    {(["cozy", "classic", "chaotic"] as GameDifficulty[]).map((option) => {
                      const active = difficulty === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => {
                            setDifficulty(option);
                            playSfx("click");
                          }}
                          className={`flex flex-col items-start gap-1 border-2 p-2 text-left transition ${
                            active
                              ? "border-ember-400/70 bg-ember-400/[0.09] shadow-[0_0_0_1px_rgba(255,200,87,0.12)]"
                              : "border-black/50 bg-black/15 hover:border-white/20"
                          }`}
                          aria-pressed={active}
                        >
                          <span
                            className={`flex items-center gap-1 text-[0.74rem] font-bold ${
                              active ? "text-ember-300" : "text-cream-200/75"
                            }`}
                          >
                            <PixelIcon name={DIFFICULTY_ICONS[option]} size={11} />
                            {DIFFICULTY_LABELS[option]}
                          </span>
                          <span className="text-[0.56rem] leading-snug text-cream-300/40">
                            {DIFFICULTY_DESCRIPTIONS[option]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[
                    { label: t("Starting coins"), value: `${GAME_CONFIG.startingCoins}` },
                    { label: t("Seats"), value: `${GAME_CONFIG.baseSeats}` },
                    { label: t("Cooking stations"), value: `${GAME_CONFIG.baseCookingStations}` },
                    { label: t("Opening hours"), value: "08:00–22:00" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="border border-white/10 bg-black/15 px-2 py-1.5"
                    >
                      <div className="text-[0.46rem] uppercase tracking-wide text-cream-300/35">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[0.78rem] font-bold text-cream-100/85">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                {hasSave && (
                  <p className="mt-2 border border-tomato-400/20 bg-tomato-500/[0.07] px-2 py-1 text-[0.58rem] leading-snug text-cream-300/50">
                    {t("A save already exists. Starting a new restaurant replaces the autosave; the previous autosave is kept in the backup slot.")}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="submit" className="pixel-btn pixel-btn-primary pixel-btn-lg">
                    <PixelIcon name="pot" size={12} />
                    {t("Start Day One")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSfx("click");
                      goToScreen("menu");
                    }}
                    className="pixel-btn pixel-btn-ghost"
                  >
                    {t("Back")}
                  </button>
                </div>
              </form>

              <aside className="relative overflow-hidden border-2 border-black/60 bg-[#2b1f3a]/80 p-3 shadow-[0_4px_0_rgba(0,0,0,0.4)]">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,200,87,0.1),transparent_60%)]" />
                <div className="relative flex h-full flex-col">
                  <div className="flex items-center gap-2">
                    <div className="flex h-12 w-12 items-center justify-center border-2 border-black/50 bg-[#1b1225]">
                      <CustomerSprite variant="chef" size={38} alt={t("Your chef")} />
                    </div>
                    <div>
                      <div className="font-arcade text-[0.46rem] text-ember-300/70">
                        {t("YOUR KITCHEN")}
                      </div>
                      <div className="mt-0.5 text-[0.7rem] font-bold text-cream-100/85">
                        {restaurantName || "The Little Ladle"}
                      </div>
                      <div className="text-[0.52rem] text-cream-300/35">
                        {t("{chef} · opening day", { chef: chefName || t("Chef") })}
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-3 border-2 border-black/40 bg-[#f6e7c8] px-3 py-2 text-[#2a1a1d] shadow-[0_3px_0_rgba(0,0,0,0.3)]">
                    <div className="font-arcade text-[0.42rem] uppercase text-[#8f3a2c]">
                      {t("Tonight's pantry")}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {previewIngredients.map((ingredient) => (
                        <span key={ingredient.id} title={ingredient.name}>
                          <IngredientIcon ingredient={ingredient} size={18} />
                        </span>
                      ))}
                      <span className="self-center text-[0.55rem] text-[#2a1a1d]/50">
                        {t("+{count} more", {
                          count:
                            INITIAL_INGREDIENT_IDS.length - previewIngredients.length,
                        })}
                      </span>
                    </div>
                    <div className="mt-1.5 border-t border-[#2a1a1d]/10 pt-1 text-[0.55rem] leading-snug text-[#2a1a1d]/65">
                      {t("A small pantry, a big world of flavor. Guests will describe cravings rather than dishes — the rest is up to your palate.")}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    {[
                      { icon: "people" as const, text: t("8 seats and up to 8 guests at once.") },
                      { icon: "clock" as const, text: t("Serve before the patience bar runs dry.") },
                      { icon: "star" as const, text: t("Perfect dishes build reputation and stars.") },
                    ].map((tip) => (
                      <div
                        key={tip.text}
                        className="flex items-center gap-1.5 border border-white/8 bg-white/[0.02] px-2 py-1 text-[0.58rem] text-cream-300/45"
                      >
                        <PixelIcon name={tip.icon} size={9} className="flex-none text-ember-300/60" />
                        {tip.text}
                      </div>
                    ))}
                  </div>

                  <div className="mt-auto pt-3 text-[0.5rem] text-cream-300/25">
                    {t("Tip: ingredients have quantities. A little goes a long way — and a heavy hand can drown the flavor you were chasing.")}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}