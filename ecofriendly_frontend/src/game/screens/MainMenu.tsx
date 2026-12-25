import { useEffect, useMemo, useState } from "react";
import { useAccountStore } from "../stores/accountStore";
import { useGameStore } from "../stores/gameStore";
import { useSettingsStore } from "../stores/settingsStore";
import { CLOUD_ENABLED } from "../services/cloud";
import { getSaveSummaries } from "../services/saveService";
import { formatCoins, levelTitle } from "../domain/config";
import { OFFICIAL_RULES } from "../domain/configuration/configResolver";
import { CustomerSprite, PixelSprite, getIngredientSprite } from "../sprites/sprites";
import { DishIcon, IngredientIcon } from "../sprites/food";
import { INGREDIENTS_BY_ID } from "../domain/ingredients";
import { PixelIcon, StarRating } from "../sprites/icons";
import { playSfx } from "../services/audio";
import { useDocumentTitle } from "../hooks/useEnvironment";
import type { IconName } from "../sprites/icons";
import { AccountModal } from "../components/modals/AccountModal";
import { LeaderboardModal } from "../components/modals/LeaderboardModal";
import { LANGUAGES, languageInfo, t } from "../i18n";

function MenuFoodSpread() {
  const fish = INGREDIENTS_BY_ID.fish;
  const lemon = INGREDIENTS_BY_ID.lemon;
  const chili = INGREDIENTS_BY_ID.chili;
  const mushroom = INGREDIENTS_BY_ID.mushroom;
  return (
    <div
      className="relative mt-3 overflow-hidden border border-black/50 bg-[linear-gradient(180deg,#4a3022_0%,#2c1b15_55%,#1d120e_100%)] px-3 pb-1.5 pt-1 shadow-[inset_0_2px_0_rgba(255,255,255,0.07),inset_0_-5px_0_rgba(0,0,0,0.2)]"
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,200,120,0.14),transparent_65%)]" />
      <div className="relative flex items-center justify-between">
        <span className="font-arcade text-[0.34rem] uppercase tracking-[0.12em] text-ember-200/60">
          {t("tonight's plates")}
        </span>
        <span className="flex items-center gap-1 text-[0.45rem] text-cream-200/30">
          <PixelIcon name="flame" size={6} />
          {t("fresh from the pass")}
        </span>
      </div>
      <div className="relative mt-0.5 flex h-[4.45rem] items-end justify-center gap-1.5">
        <span className="absolute bottom-1 left-[18%] h-2 w-[68%] rounded-full bg-black/25 blur-[1px]" />
        <div className="absolute inset-x-2 bottom-1.5 h-[2px] bg-[#b07b50]/35" />
        {fish && (
          <span className="mb-[0.7rem] rotate-[-12deg] opacity-80">
            <IngredientIcon ingredient={fish} size={20} />
          </span>
        )}
        <div className="relative mb-1.5 flex flex-col items-center">
          <span className="anim-float absolute -top-2 left-1/3 h-2 w-[2px] bg-white/25" />
          <span className="anim-float absolute -top-3 left-2/3 h-1.5 w-[2px] bg-white/20" style={{ animationDelay: "0.7s" }} />
          <DishIcon flavor="umami" size={47} />
        </div>
        <div className="relative mb-1.5 flex flex-col items-center">
          <span className="anim-float absolute -top-1 left-1/2 h-1.5 w-[2px] bg-white/20" style={{ animationDelay: "0.35s" }} />
          <DishIcon flavor="spicy" size={38} />
        </div>
        <div className="mb-1.5">
          <DishIcon flavor="sweet" size={34} />
        </div>
        {chili && (
          <span className="mb-[0.55rem] rotate-[16deg] opacity-85">
            <IngredientIcon ingredient={chili} size={17} />
          </span>
        )}
        {lemon && (
          <span className="mb-[0.4rem] rotate-[24deg] opacity-75">
            <IngredientIcon ingredient={lemon} size={15} />
          </span>
        )}
        {mushroom && (
          <span className="mb-[0.5rem] rotate-[-18deg] opacity-75">
            <IngredientIcon ingredient={mushroom} size={16} />
          </span>
        )}
        <span className="absolute bottom-1 left-1/2 h-1 w-8 -translate-x-1/2 bg-black/20" />
        <span className="absolute bottom-[0.55rem] right-[22%] h-1 w-1 bg-ember-300/80 shadow-[0_0_8px_#ffb347]" />
      </div>
    </div>
  );
}

function MenuButton({
  icon,
  title,
  subtitle,
  onClick,
  variant = "default",
  meta,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onClick: () => void;
  variant?: "default" | "primary" | "ghost";
  meta?: string;
}) {
  const variantClass =
    variant === "primary"
      ? "pixel-btn-primary"
      : variant === "ghost"
        ? "pixel-btn-ghost"
        : "";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pixel-btn group w-full justify-start gap-2 px-2.5 py-2 text-left ${variantClass}`}
    >
      <span
        className={`flex h-7 w-7 flex-none items-center justify-center border ${
          variant === "primary"
            ? "border-black/25 bg-black/10"
            : "border-white/10 bg-white/[0.04]"
        }`}
      >
        <PixelIcon name={icon} size={13} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block whitespace-normal text-[0.88rem] leading-tight">{t(title)}</span>
        {subtitle && (
          <span
            className={`mt-0.5 block truncate text-[0.58rem] font-normal leading-tight ${
              variant === "primary" ? "text-ink-900/65" : "text-cream-300/45"
            }`}
          >
            {t(subtitle)}
          </span>
        )}
      </span>
      {meta && (
        <span
          className={`hidden flex-none border px-1.5 py-0.5 text-[0.5rem] font-normal sm:block ${
            variant === "primary"
              ? "border-black/20 text-ink-900/70"
              : "border-white/10 text-cream-300/40"
          }`}
        >
          {t(meta)}
        </span>
      )}
      <PixelIcon
        name="right"
        size={8}
        className={`flex-none transition group-hover:translate-x-0.5 ${
          variant === "primary" ? "text-ink-900/55" : "text-cream-300/25"
        }`}
      />
    </button>
  );
}

function MenuScene() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="wallpaper absolute inset-0" />
      <div
        className="absolute inset-x-0 bottom-0 h-[34%]"
        style={{
          background:
            "linear-gradient(180deg, #3b2730 0%, #261821 44%, #150e17 100%)",
          boxShadow: "inset 0 3px 0 #1b100c",
        }}
      >
        <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(0,0,0,0.16)_0px,rgba(0,0,0,0.16)_1px,transparent_1px,transparent_92px)] opacity-60" />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.025)_0px,rgba(255,255,255,0.025)_1px,transparent_1px,transparent_28px)]" />
      </div>
      <div className="absolute inset-x-0 bottom-[34%] h-1 bg-[#1d110d] shadow-[0_3px_0_rgba(0,0,0,0.25)]" />
      <div className="absolute inset-x-0 bottom-[34%] h-[7%] bg-[#253b39] bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.03)_0px,rgba(255,255,255,0.03)_1px,transparent_1px,transparent_26px)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,12,26,0.6),rgba(18,12,26,0.2)_40%,rgba(18,12,26,0.72))]" />

      <div
        className="absolute left-[56%] top-[8%] h-[46%] w-[30%] min-w-[18rem] border-4 border-[#1b100c]"
        style={{
          background: "linear-gradient(180deg, #191a38 0%, #443b66 55%, #b26e6a 100%)",
          boxShadow: "inset 0 0 0 5px rgba(0,0,0,0.18), 0 0 50px rgba(255,180,90,0.15)",
        }}
      >
        <div className="absolute inset-x-0 bottom-0 h-[35%] bg-[#2c2238]" />
        <div className="absolute inset-x-0 bottom-[34%] h-[30%] bg-[linear-gradient(180deg,transparent,#3f3359)] opacity-70" />
        {Array.from({ length: 16 }, (_, index) => (
          <span
            key={index}
            className="absolute h-[2px] w-[2px] bg-[#fff2cf]"
            style={{
              left: `${(index * 47) % 92 + 4}%`,
              top: `${(index * 29) % 48 + 6}%`,
              opacity: 0.35 + (index % 4) * 0.16,
            }}
          />
        ))}
        <div className="absolute right-[18%] top-[16%] h-8 w-8 rounded-full bg-[#f8edcf] shadow-[0_0_36px_rgba(248,237,207,0.45)]" />
        <div className="absolute right-[15%] top-[12%] h-8 w-8 rounded-full bg-[#191a38]" />
        <div className="absolute left-1/2 top-0 h-full w-2 -translate-x-1/2 bg-[#1b100c]" />
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 bg-[#1b100c]" />
        <div className="absolute -bottom-2 -left-3 h-[calc(100%+1rem)] w-3 bg-[#4a2f42]/80 shadow-[inset_-2px_0_0_rgba(0,0,0,0.2)]" />
        <div className="absolute -bottom-2 -right-3 h-[calc(100%+1rem)] w-3 bg-[#4a2f42]/80 shadow-[inset_2px_0_0_rgba(0,0,0,0.2)]" />
        <div className="absolute -bottom-3 -left-5 h-2 w-[calc(100%+2.5rem)] border-2 border-[#1b100c] bg-[#6c482f]" />
      </div>

      <div className="absolute left-[39%] top-[13%] w-[7%] min-w-[4.6rem] rotate-[-1deg] border-2 border-[#24150f] bg-[#211627]/95 p-1.5 shadow-[0_3px_0_rgba(0,0,0,0.35)]">
        <div className="font-arcade text-[0.34rem] text-ember-300/70">{t("TODAY")}</div>
        <div className="mt-1 space-y-1">
          <span className="block h-[2px] w-4/5 bg-cream-200/25" />
          <span className="block h-[2px] w-3/5 bg-cream-200/18" />
          <span className="block h-[2px] w-2/3 bg-cream-200/22" />
        </div>
        <div className="mt-1.5 flex gap-1">
          <span className="h-1.5 w-1.5 bg-tomato-500" />
          <span className="h-1.5 w-1.5 bg-ember-400" />
          <span className="h-1.5 w-1.5 bg-sage-400" />
        </div>
      </div>

      <div className="absolute right-[2%] top-[24%] flex h-[17%] w-[7%] min-w-[2.6rem] flex-col justify-end border-2 border-[#24150f] bg-[#38271c] p-1 shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)]">
        <div className="flex flex-1 items-end justify-around gap-0.5">
          <span className="h-4 w-1.5 bg-[#d9b878]" />
          <span className="h-5 w-1.5 bg-[#8a5b38]" />
          <span className="h-3 w-1.5 bg-[#6da160]" />
        </div>
        <div className="h-[2px] w-full bg-[#24150f]/70" />
        <div className="flex flex-1 items-end justify-around gap-0.5 pt-0.5">
          <span className="h-3 w-1.5 bg-[#b07acc]/80" />
          <span className="h-2 w-1.5 bg-[#f0a93b]/80" />
        </div>
        <div className="h-[2px] w-full bg-[#24150f]/70" />
      </div>

      <div className="absolute left-[67%] top-0 z-[2] flex flex-col items-center">
        <span className="h-[4.5rem] w-[2px] bg-[#24150f]" />
        <span className="relative h-0 w-0 border-x-[12px] border-t-[10px] border-x-transparent border-t-[#3a2a1b]">
          <span className="absolute -top-3 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#ffd27d] shadow-[0_0_18px_8px_rgba(255,179,71,0.18)]" />
        </span>
        <span className="absolute top-[4.8rem] h-24 w-24 rounded-full bg-ember-300/[0.05] blur-2xl" />
      </div>

      <div className="absolute left-[92%] top-[52%] rotate-[-3deg] border border-sage-400/25 bg-[#17241f]/80 px-1.5 py-0.5 text-[0.38rem] font-bold tracking-[0.18em] text-sage-300/70">
        {t("OPEN")}
      </div>

      {[10, 24, 38, 52, 66, 80, 94].map((left, index) => (
        <span
          key={left}
          className="absolute top-[7%] h-1.5 w-1.5 rounded-full bg-[#ffd27d] shadow-[0_0_10px_#ffb347]"
          style={{
            left: `${left}%`,
            animation: `flicker ${2.7 + (index % 3) * 0.8}s ease-in-out ${index * 0.3}s infinite`,
            opacity: 0.9,
          }}
        />
      ))}
      <div className="absolute inset-x-0 top-[6%] h-[1px] bg-[#3a2a1b]/80" style={{ transform: "rotate(0.6deg)" }} />

      <div className="absolute bottom-[10%] left-[52%] h-[20%] w-[42%]">
        <div className="absolute bottom-0 left-1/2 h-32 w-40 -translate-x-1/2 rounded-full bg-[#f0a93b]/[0.06] blur-2xl" />
        <div className="absolute bottom-[26%] right-[7%] z-[1]">
          <CustomerSprite variant="chef" size={64} alt="" />
        </div>
        <div className="absolute inset-x-0 bottom-0 z-[2] h-[38%] border-2 border-[#1e120d] bg-[linear-gradient(180deg,#5a3826,#301c13)] shadow-[inset_0_2px_0_rgba(255,255,255,0.07)]">
          <div className="absolute inset-x-2 top-2 bottom-2 bg-[repeating-linear-gradient(90deg,rgba(0,0,0,0.14)_0px,rgba(0,0,0,0.14)_2px,transparent_2px,transparent_42px)] opacity-60" />
          <div className="absolute inset-x-3 top-1/2 h-[2px] bg-[#20120d]/60" />
          <div className="absolute inset-x-4 bottom-2 h-1 bg-black/25" />
        </div>
        <div className="absolute inset-x-0 bottom-[38%] z-[3] h-3 border-y-2 border-[#1e120d] bg-[#8a5b38] shadow-[inset_0_2px_0_rgba(255,255,255,0.16)]" />
        <div className="absolute bottom-[43%] left-[10%] z-[3] flex h-11 w-11 items-end justify-center border-2 border-[#24150f] bg-[#33223f] shadow-[0_3px_0_rgba(0,0,0,0.3)]">
          <PixelIcon name="pot" size={21} className="mb-1 text-[#d8b07c]" />
          <span className="anim-float absolute left-1/2 top-0 h-4 w-1 -translate-x-1/2 bg-white/25" />
        </div>
        <div className="absolute bottom-[44%] left-[32%] z-[3] flex gap-0.5">
          <span className="h-4 w-1.5 border border-black/30 bg-[#d9b878]" />
          <span className="h-5 w-1.5 border border-black/30 bg-[#8a5b38]" />
          <span className="h-3 w-1.5 border border-black/30 bg-[#6da160]" />
        </div>
        <div className="absolute bottom-[44%] right-[30%] z-[3] h-2.5 w-9 border border-[#24150f] bg-[#d8b878] shadow-[0_2px_0_rgba(0,0,0,0.2)]" />
        <div className="absolute -bottom-2 left-[10%] h-5 w-10 border border-[#24150f] bg-[#3a2a1b]" />
        <div className="absolute -bottom-2 right-[30%] h-5 w-10 border border-[#24150f] bg-[#3a2a1b]" />
      </div>

      <div className="absolute bottom-[6%] left-[10%] hidden h-[25%] w-[36%] sm:block">
        <div className="absolute bottom-0 left-1/2 h-3 w-[85%] -translate-x-1/2 bg-[#4b2e22] shadow-[0_4px_0_rgba(0,0,0,0.4)]" />
        <div className="absolute bottom-3 left-1/2 h-10 w-[2px] -translate-x-1/2 bg-[#3a2419]" />
        <div className="absolute bottom-[0.7rem] left-[20%] -translate-x-1/2">
          <CustomerSprite variant="grandma" size={44} alt="" />
        </div>
        <div className="absolute bottom-[0.7rem] right-[20%] translate-x-1/2">
          <CustomerSprite variant="student" size={40} alt="" />
        </div>
        <div className="absolute -top-2 left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center border border-black/40 bg-[#2a1d36]">
          <span className="h-3 w-1 bg-[#ffd27d] shadow-[0_0_10px_#ffb347]" />
        </div>
        <span className="absolute -top-4 left-[43%] h-1.5 w-1.5 rounded-full bg-[#ffd27d]/80 shadow-[0_0_8px_#ffb347]" />
      </div>

      <div className="absolute bottom-[12%] left-[2%] opacity-80">
        <div className="relative h-16 w-12">
          <div className="absolute bottom-0 left-1/2 h-7 w-7 -translate-x-1/2 border-2 border-[#25160f] bg-[#7a4a2e]" />
          <div className="absolute bottom-[1.7rem] left-1/2 h-9 w-2 -translate-x-1/2 bg-[#4c6f3b]" />
          <div className="absolute bottom-[2.4rem] left-0 h-5 w-6 rotate-[-20deg] bg-[#4f7d40]" />
          <div className="absolute bottom-[2.6rem] right-0 h-6 w-6 rotate-[16deg] bg-[#5f8f4d]" />
          <div className="absolute bottom-[3.3rem] left-1/2 h-6 w-6 -translate-x-1/2 rotate-[6deg] bg-[#6da160]" />
        </div>
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_40%,transparent_20%,rgba(10,6,14,0.52)_100%)]" />
      {Array.from({ length: 12 }, (_, index) => (
        <span
          key={`dust-${index}`}
          className="absolute h-[2px] w-[2px] rounded-full bg-ember-300/40"
          style={{
            left: `${(index * 53) % 100}%`,
            top: `${20 + ((index * 31) % 70)}%`,
            animation: `float-up ${3.5 + (index % 4)}s ease-out ${index * 0.4}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

export function MainMenu() {
  useDocumentTitle(t("DinnerBits — A Cozy Flavor-Deduction Restaurant Game"));
  const goToScreen = useGameStore((state) => state.goToScreen);
  const continueGame = useGameStore((state) => state.continueGame);
  const setSettingsOpen = useGameStore((state) => state.setSettingsOpen);
  const setHelpOpen = useGameStore((state) => state.setHelpOpen);
  const setCreditsOpen = useGameStore((state) => state.setCreditsOpen);
  const setLoadOpen = useGameStore((state) => state.setLoadOpen);
  const settings = useSettingsStore();
  const username = useAccountStore((state) => state.username);
  const saveChanges = useAccountStore((state) => state.changes);
  const { check, setDialogOpen: setAccountOpen } = useAccountStore.getState();
  const summaries = useMemo(() => getSaveSummaries(), [saveChanges]); // eslint-disable-line react-hooks/exhaustive-deps
  const auto = summaries.auto ?? summaries.backup;
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);

  // Coming here is when to pick up what another device has saved.
  useEffect(() => void check(), [check, username, settings.cloudSync]);

  const click = (action: () => void) => {
    playSfx("click");
    action();
  };

  const toggleMute = () => {
    settings.setMasterVolume(settings.masterVolume > 0 ? 0 : 0.6);
  };

  const ingredientDots = [
    { shape: "chili" as const, colors: ["#e4574f", "#ff8b7c", "#912b28", "#5f8a45"] as [string, string, string, string] },
    { shape: "citrus" as const, colors: ["#f6d743", "#fff08a", "#a38b1d", "#eef5d4"] as [string, string, string, string] },
    { shape: "mushroom" as const, colors: ["#a97b5b", "#d4ad8a", "#5c3a28", "#f2e4cc"] as [string, string, string, string] },
  ];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#120c1a] text-cream-100">
      <MenuScene />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[98rem] flex-col px-3 py-3 sm:px-6 sm:py-5">
        <header className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 items-center justify-center border-2 border-black bg-ember-500 text-[#2a1a0d] shadow-[0_3px_0_rgba(0,0,0,0.4)]">
              <PixelIcon name="pot" size={15} />
            </span>
            <span className="hidden font-arcade text-[0.55rem] text-cream-100/90 min-[460px]:inline">
              DINNERBITS
            </span>
          </div>
          <span className="hidden border-l border-white/10 pl-2 text-[0.58rem] text-cream-300/40 sm:block">
            {t("a flavor-deduction restaurant game")}
          </span>
          <div className="ml-auto flex items-center gap-1">
            {CLOUD_ENABLED && (
              <button
                type="button"
                onClick={() => click(() => setAccountOpen(true))}
                className={`pixel-btn pixel-btn-sm px-1.5 ${username ? "pixel-btn-ghost" : "pixel-btn-tide"}`}
                title={username ? t("Your Account") : t("Sign In or Sign Up")}
                aria-label={username ? `${t("Your Account")}: ${username}` : undefined}
              >
                <PixelIcon name="user" size={11} />
                <span className="max-w-[7rem] truncate">{username ?? t("Sign in")}</span>
              </button>
            )}
            <select
              value={settings.language}
              onChange={(event) => {
                settings.setLanguage(event.target.value as typeof settings.language);
                playSfx("click");
              }}
              className="h-[1.85rem] max-w-[4.4rem] border-2 border-black/60 bg-[#2b1f3a] px-1 text-[0.58rem] font-bold text-cream-200/75 outline-none hover:bg-[#3a2b4b]"
              aria-label={t("Language")}
              title={`${t("Language")}: ${languageInfo(settings.language).native}`}
            >
              {LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.flag}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleMute}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
              title={t(settings.masterVolume > 0 ? "Mute audio" : "Unmute audio")}
              aria-label={t(settings.masterVolume > 0 ? "Mute audio" : "Unmute audio")}
            >
              <PixelIcon name={settings.masterVolume > 0 ? "sound" : "mute"} size={11} />
            </button>
            <button
              type="button"
              onClick={() => click(() => setHelpOpen(true))}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
              title={t("How to play")}
              aria-label={t("How to play")}
            >
              <PixelIcon name="help" size={11} />
            </button>
            <button
              type="button"
              onClick={() => click(() => setSettingsOpen(true))}
              className="pixel-btn pixel-btn-ghost pixel-btn-sm px-1.5"
              title={t("Settings")}
              aria-label={t("Settings")}
            >
              <PixelIcon name="gear" size={11} />
            </button>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center py-5 lg:justify-start">
          <div className="relative w-full max-w-[30rem] border-2 border-black/70 bg-[#1b1226]/92 p-3 shadow-[0_8px_0_rgba(0,0,0,0.45),0_0_80px_rgba(0,0,0,0.4)] backdrop-blur-md sm:p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,transparent,#ffc857,transparent)]" />
            <div className="pointer-events-none absolute -right-2 -top-2 flex gap-1">
              {ingredientDots.map((ingredient) => (
                <PixelSprite
                  key={ingredient.shape}
                  sprite={getIngredientSprite(ingredient.shape, ingredient.colors)}
                  size={18}
                  className="opacity-70"
                />
              ))}
            </div>

            <div className="flex items-center gap-2 text-[0.55rem] uppercase tracking-[0.2em] text-ember-300/70">
              <span className="h-1 w-1 bg-ember-400" />
              {t("The little kitchen where cravings live")}
            </div>

            <h1 className="mt-2 font-arcade leading-none text-shadow-pixel" aria-label="DinnerBits">
              <span className="block text-[clamp(2.1rem,5vw,3.1rem)] text-cream-100">DINNER</span>
              <span className="mt-1 flex items-center gap-2 text-[clamp(2.1rem,5vw,3.1rem)] text-ember-400">
                BITS
                <span className="mt-1 inline-block h-2 w-2 bg-sage-400 shadow-[0_0_12px_#8fbf7f]" />
              </span>
            </h1>
            <p className="mt-3 max-w-[24rem] text-[0.82rem] leading-relaxed text-cream-300/65">
              {t("Read the craving. Choose the ingredients. Balance six flavors before the plate hits the pass — and before your guest loses patience.")}
            </p>

            <MenuFoodSpread />

            {auto && (
              <div className="mt-3 border border-ember-400/20 bg-ember-400/[0.06] p-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 flex-none items-center justify-center border border-black/40 bg-black/20 text-ember-300">
                    <PixelIcon name="pot" size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.7rem] font-bold text-cream-100">
                      {auto.restaurantName}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[0.52rem] text-cream-300/45">
                      <span>{t("Chef {name}", { name: auto.chefName })}</span>
                      <span>{t("· Day {day}", { day: auto.day })}</span>
                      <span>· {levelTitle(auto.level, OFFICIAL_RULES)}</span>
                    </div>
                  </div>
                  <div className="flex flex-none flex-col items-end">
                    <div className="flex items-center gap-0.5 text-[0.65rem] font-bold text-ember-300">
                      <PixelIcon name="coin" size={8} />
                      {formatCoins(auto.coins)}
                    </div>
                    <StarRating stars={auto.stars} size={7} />
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 space-y-1.5">
              {auto ? (
                <MenuButton
                  icon="play"
                  title={t("Continue Day {day}", { day: auto.day })}
                  subtitle={`${auto.restaurantName} · ${auto.chefName}`}
                  meta="RESUME"
                  variant="primary"
                  onClick={() => click(() => continueGame())}
                />
              ) : (
                <MenuButton
                  icon="pot"
                  title={t("New Game")}
                  subtitle={t("Light the stove for the first time.")}
                  meta="START"
                  variant="primary"
                  onClick={() => click(() => goToScreen("newgame"))}
                />
              )}
              {auto && (
                <MenuButton
                  icon="plus"
                  title={t("New Game")}
                  subtitle={t("Open a fresh restaurant in another save.")}
                  onClick={() => click(() => goToScreen("newgame"))}
                />
              )}
              <MenuButton
                icon="save"
                title={t("Load Game")}
                subtitle={
                  summaries.backup
                    ? "Autosave and backup slots are available."
                    : "Load a local save or import one."
                }
                onClick={() => click(() => setLoadOpen(true))}
              />
              <div className="grid gap-1.5 sm:grid-cols-2">
                <MenuButton
                  icon="sparkle"
                  title={t("Creative Kitchen")}
                  subtitle={t("Unlimited ingredients, no clock.")}
                  variant="ghost"
                  onClick={() => click(() => goToScreen("creative"))}
                />
                <MenuButton
                  icon="star"
                  title={t("Challenges")}
                  subtitle={t("Daily riddle + scenarios.")}
                  variant="ghost"
                  onClick={() => click(() => goToScreen("challenge"))}
                />
                <MenuButton
                  icon="list"
                  title="Custom Games"
                  subtitle="Play with your own rules."
                  variant="ghost"
                  onClick={() => click(() => goToScreen("custom"))}
                />
                <MenuButton
                  icon="notebook"
                  title="Scenarios"
                  subtitle="Play goals or build your own."
                  variant="ghost"
                  onClick={() => click(() => goToScreen("scenarios"))}
                />
                <div className="sm:col-span-2">
                  <MenuButton
                    icon="gear"
                    title="Configuration Studio"
                    subtitle="Change almost everything."
                    variant="ghost"
                    onClick={() => click(() => goToScreen("studio"))}
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/8 pt-2 text-[0.56rem]">
              <button
                type="button"
                className="link-underline text-cream-300/45 hover:text-cream-100"
                onClick={() => click(() => setSettingsOpen(true))}
              >
                {t("Settings")}
              </button>
              <button
                type="button"
                className="link-underline text-cream-300/45 hover:text-cream-100"
                onClick={() => click(() => setHelpOpen(true))}
              >
                {t("How to play")}
              </button>
              <button
                type="button"
                className="link-underline text-cream-300/45 hover:text-cream-100"
                onClick={() => click(() => setLeaderboardOpen(true))}
              >
                {t("Community")}
              </button>
              <button
                type="button"
                className="link-underline text-cream-300/45 hover:text-cream-100"
                onClick={() => click(() => setCreditsOpen(true))}
              >
                {t("Credits")}
              </button>
              <a
                className="link-underline text-cream-300/45 hover:text-cream-100"
                href="./privacy.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Privacy")}
              </a>
              <a
                className="link-underline text-cream-300/45 hover:text-cream-100"
                href="./terms.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Terms")}
              </a>
              <span className="ml-auto flex items-center gap-1 text-cream-300/25">
                <span className="h-1 w-1 bg-sage-400/60" />
                {t("local-first saves · v1.0")}
              </span>
            </div>
          </div>
        </div>

        <footer className="hidden items-end justify-between text-[0.54rem] text-cream-300/30 sm:flex">
          <span className="max-w-md italic">
            {t("“A squeeze of lemon can save a heavy dish. A spoon of honey can save a harsh one.”")}
          </span>
          <span className="flex items-center gap-1.5">
            <PixelIcon name="heart" size={7} />
            {t("Best played with the sound on")}
          </span>
        </footer>
      </div>
      <AccountModal />
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
      />
    </div>
  );
}
