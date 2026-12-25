/**
 * A scene with a star guest, who steps in front of the whole screen and talks.
 *
 * Only star guests do this. Ordinary guests keep to their table in the dining
 * room. The clock of the game stands still while a scene is open.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SCENE_TEXTS, STAR_TEXTS, type StoryLine } from "../../domain/content/storyTexts";
import { sceneById, sceneTarget, storyReward } from "../../domain/stories";
import type { OpenStory, StarKey, StoryReward } from "../../domain/types";
import { useRules } from "../../hooks/useRules";
import { playSfx } from "../../services/audio";
import { IngredientIcon } from "../../sprites/food";
import { PixelIcon, type IconName } from "../../sprites/icons";
import { useGameStore } from "../../stores/gameStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { t } from "../../i18n";
import { TargetFlavorChips } from "../ui/FlavorUI";
import { useDialogKeyboard } from "../ui/useDialogKeyboard";
import { StarPortrait } from "./StarPortrait";
import { useTypewriter } from "./useTypewriter";

type Choice = "accept" | "raise" | "decline";

/** Buttons that appear under a tapping finger wait this long before they react. */
const CALM_MS = 350;

export function StoryScene({ onClose }: { onClose?: () => void }) {
  const open = useGameStore((state) => state.progress?.stories?.open);
  const pushModal = useGameStore((state) => state.pushModal);
  const popModal = useGameStore((state) => state.popModal);
  const unknown = open && !sceneById(open.scene);
  useEffect(() => {
    pushModal();
    return () => popModal();
  }, [pushModal, popModal]);
  useEffect(() => {
    if (unknown) onClose?.();
  }, [unknown, onClose]);
  return open && !unknown ? <Scene key={`${open.scene} ${open.stage}`} open={open} /> : null;
}

const voiceOf = (star: string) => 0.8 + ([...star].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 9) / 10;

function Scene({ open }: { open: OpenStory }) {
  const rules = useRules();
  const progress = useGameStore((state) => state.progress);
  const answer = useGameStore((state) => state.answerStory);
  const finish = useGameStore((state) => state.finishStory);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [index, setIndex] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  const scene = sceneById(open.scene);
  const star = scene && rules.customerById[scene.guest];
  const key = (star?.sprite ?? "gordo") as StarKey;
  const offer = open.stage === "offer";
  const lines = scene ? linesOf(open, key, choice, progress?.stories?.met[scene.guest]?.won ?? 0) : [];
  const [mood, source, second = false] = lines[Math.min(index, lines.length - 1)] ?? ["calm", ""];
  const partner = offer && scene?.partner ? rules.customerById[scene.partner] : undefined;
  const speaker = (second && partner) || star;
  const voice = voiceOf(speaker?.sprite ?? "");
  const text = t(source);
  const { shown, rest, count, finished, showAll } = useTypewriter(text, reducedMotion);
  const last = index >= lines.length - 1;
  const settled = last && finished;
  const asking = offer && choice === null && settled;

  const next = () => {
    if (!finished) showAll();
    else if (!last) setIndex(index + 1);
    else if (choice) answer(choice);
    else if (!offer) finish();
    else return;
    playSfx("click");
  };
  const skip = () => {
    setIndex(lines.length - 1);
    showAll();
  };

  useDialogKeyboard(panel, true, settled ? (asking ? undefined : next) : skip);
  // The button that led to the answers, or away from them, is gone, and the focus with it.
  useEffect(() => panel.current?.focus({ preventScroll: true }), [asking]);

  useEffect(() => {
    if (!finished && count % 3 === 1) playSfx("talk", voice);
  }, [count, finished, voice]);
  useEffect(() => {
    if (offer) return;
    playSfx(open.stage === "won" ? "perfect" : open.stage === "close" ? "serve" : "error");
  }, [offer, open.stage]);

  if (!scene || !star || !speaker || !progress) return null;
  const texts = SCENE_TEXTS[scene.id];
  const wanted = scene.ingredient ? rules.ingredientById[scene.ingredient] : undefined;
  const choose = (picked: Choice) => {
    setChoice(picked);
    setIndex(0);
    playSfx("pop");
  };

  return createPortal(
    <div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t("Star guest: {name}", { name: star.name })}
      className="story-scene fixed inset-0 z-[70] flex cursor-pointer select-none flex-col overflow-hidden outline-none"
      onClick={next}
      onKeyDown={(event) => {
        // Buttons answer these keys themselves.
        if (event.target !== event.currentTarget || event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        next();
      }}
    >
      <Stage accent={speaker.accent} celebrate={open.stage === "won"} />

      <header className="relative z-10 flex flex-none items-center gap-2 px-3 pt-3 sm:px-6 sm:pt-5">
        <span className="inline-flex items-center gap-1.5 border-2 border-black/60 bg-ember-400 px-2 py-1 font-arcade text-[0.5rem] text-ink-900">
          <PixelIcon name="star" size={9} />
          {t("Star guest")}
        </span>
        <h2 className="line-clamp-2 min-w-0 flex-1 font-pixel text-[1rem] leading-tight text-cream-100 sm:text-[1.25rem]">{t(texts.title)}</h2>
        {!settled && (
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost pixel-btn-sm"
            onClick={(event) => {
              event.stopPropagation();
              skip();
            }}
          >
            {t("Skip")}
            <PixelIcon name="right" size={8} />
          </button>
        )}
      </header>

      <div className="story-cast pointer-events-none relative z-10 flex min-h-0 flex-1 items-end justify-center gap-[4%]">
        {[star, ...(partner ? [partner] : [])].map((guest) => {
          const speaks = guest === speaker;
          const face = speaks ? mood : "calm";
          return (
            <div
              key={guest.id}
              className={`h-full max-h-[31rem] min-w-0 transition-[filter] duration-300 ${guest === star ? "story-enter" : "story-enter-right"}`}
              style={{ filter: speaks ? undefined : "brightness(0.42)", maxWidth: partner ? "48%" : undefined, zIndex: speaks ? 1 : 0 }}
            >
              <div key={face} className={`flex h-full items-end ${face === "angry" || face === "shock" ? "anim-shake" : ""}`}>
                <StarPortrait
                  star={guest.sprite as StarKey}
                  mood={face}
                  talking={speaks && !finished && Math.floor(count / 3) % 2 === 0}
                  still={reducedMotion}
                  mirrored={guest !== star}
                  alt={guest.name}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="story-words relative z-20 mx-auto max-h-[88dvh] w-full max-w-4xl flex-none px-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        <div className="pixel-panel relative" style={{ boxShadow: `0 6px 0 rgba(0,0,0,0.5), 0 0 0 1px ${speaker.accent}55, 0 0 46px ${speaker.accent}2e` }}>
          <div
            className="absolute -top-4 left-3 flex max-w-[92%] items-center gap-2 border-2 border-black/70 px-2.5 py-1.5 sm:left-5"
            style={{ background: speaker.accent }}
          >
            <span className="truncate font-arcade text-[0.62rem] leading-normal text-ink-900 sm:text-[0.72rem]">{speaker.name}</span>
            <span className="hidden truncate text-[0.66rem] font-bold text-ink-900/75 sm:inline">{speaker.title}</span>
          </div>

          <div className="custom-scroll max-h-[calc(88dvh-1rem)] overflow-y-auto px-3 pb-3 pt-6 sm:px-6 sm:pb-5 sm:pt-7">
            <p className="sr-only" aria-live="polite">{speaker.name}: {text}</p>
            <p aria-hidden="true" className="min-h-[4.5rem] text-[1.02rem] font-semibold leading-[1.45] text-cream-100 sm:min-h-[3.6rem] sm:text-[1.2rem]">
              {shown}
              <span className="invisible">{rest}</span>
            </p>

            {asking && (
              <Calm>
                <Card>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <TargetFlavorChips target={sceneTarget(scene, rules)} size={11} />
                    {wanted && (
                      <span className="inline-flex items-center gap-1.5 text-[0.72rem] font-bold text-cream-100">
                        <IngredientIcon ingredient={wanted} size={18} />
                        {t("Has to contain {ingredient}", { ingredient: wanted.name })}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[0.72rem] font-bold text-ember-300">
                      <PixelIcon name="trophy" size={11} />
                      {t("At least {count} points", { count: open.need })}
                    </span>
                  </div>
                  <Rewards reward={storyReward(scene, "won", false, progress.level, rules)} />
                  {open.tip && open.tip.length > 0 && (
                    <p className="mt-2 border-l-2 border-sage-400 pl-2 text-[0.74rem] italic text-sage-300">
                      {t("“Between us: {names} will take you a long way.”", {
                        names: open.tip.map((id) => rules.ingredientById[id]?.name ?? id).join(" + "),
                      })}
                    </p>
                  )}
                </Card>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5" role="group" aria-label={t("Your answer")}>
                  <Answer wide icon="pot" tone="pixel-btn-primary" label={t("I will cook for you")} onClick={() => choose("accept")} />
                  {open.stake && (
                    <Answer
                      wide
                      icon="flame"
                      tone="pixel-btn-danger"
                      label={t("Raise the stakes")}
                      note={t("{count} points for double the reward. Fail, and your reputation suffers.", { count: open.stake })}
                      onClick={() => choose("raise")}
                    />
                  )}
                  {!open.tip && <Answer icon="book" tone="" label={t("Ask for a tip")} onClick={() => answer("tip")} />}
                  <Answer icon="close" tone="pixel-btn-ghost" label={t("Not today")} onClick={() => choose("decline")} />
                </div>
              </Calm>
            )}

            {!offer && settled && (
              <Calm>
                <Card>
                  {open.score !== undefined && (
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className={`font-arcade text-[1.05rem] ${open.stage === "won" ? "text-ember-400" : "text-cream-200"}`}>{Math.round(open.score)}</span>
                      <span className="text-[0.74rem] text-cream-300/70">{t("points. {need} were asked for.", { need: open.need })}</span>
                      {open.feedback && <span className="basis-full text-[0.74rem] italic text-cream-200/80">{open.feedback}</span>}
                    </div>
                  )}
                  {open.reward && <Rewards reward={open.reward} />}
                </Card>
              </Calm>
            )}

            {!asking && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  className="pixel-btn pixel-btn-primary"
                  onClick={(event) => {
                    event.stopPropagation();
                    next();
                  }}
                >
                  {settled && !offer ? t("Back to the kitchen") : t("Next")}
                  <PixelIcon name="right" size={9} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The lines of this part of the story, ending with the answer to the player's choice. */
function linesOf({ scene, stage }: OpenStory, star: StarKey, choice: Choice | null, won: number): readonly StoryLine[] {
  const texts = STAR_TEXTS[star];
  if (stage === "offer") {
    if (choice) return [choice === "decline" ? texts.no : texts.yes];
    return SCENE_TEXTS[scene].lines;
  }
  return [stage === "won" ? texts.won[(won - 1) % 2] ?? texts.won[0] : texts[stage]];
}

/** The dimmed restaurant, with two spotlights on the guest. */
function Stage({ accent, celebrate }: { accent: string; celebrate: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0b0612]/80 backdrop-blur-[2px]">
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse 55% 60% at 50% 42%, ${accent}38, transparent 70%)` }} />
      {[-1, 1].map((side) => (
        <div
          key={side}
          className="story-light absolute -top-10 h-[95%] w-[46%]"
          style={{
            left: side < 0 ? "2%" : "52%",
            background: "linear-gradient(180deg, rgba(255,236,190,0.20), transparent 78%)",
            clipPath: side < 0 ? "polygon(8% 0, 18% 0, 100% 100%, 46% 100%)" : "polygon(82% 0, 92% 0, 54% 100%, 0 100%)",
            animationDelay: side < 0 ? "0s" : "-3s",
          }}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: "linear-gradient(0deg, #0b0612, transparent)" }} />
      {celebrate &&
        Array.from({ length: 36 }, (_, index) => (
          <span
            key={index}
            className="story-confetti absolute -top-3 block h-2 w-2"
            style={{
              left: `${(index * 37) % 100}%`,
              background: ["#ffc857", "#8fbf7f", "#6cc7c3", "#ffb3cf", accent][index % 5],
              animationDelay: `${(index % 12) * 0.22}s`,
              animationDuration: `${3 + (index % 4) * 0.5}s`,
            }}
          />
        ))}
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="mt-2 border-2 border-black/40 bg-black/25 px-3 py-2">{children}</div>;
}

/** Holds back what just appeared, so that the tap for the next line does not choose an answer. */
function Calm({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), CALM_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className={`anim-slide-up cursor-default ${ready ? "" : "pointer-events-none"}`} onClick={(event) => event.stopPropagation()}>
      {children}
    </div>
  );
}

function Answer({
  icon,
  tone,
  label,
  note,
  wide = false,
  onClick,
}: {
  icon: IconName;
  tone: string;
  label: string;
  note?: string;
  /** Takes the whole row on small screens. */
  wide?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`pixel-btn ${tone} min-w-0 justify-start whitespace-normal text-left ${wide ? "col-span-2 sm:col-span-1" : ""}`}
      onClick={onClick}
    >
      <PixelIcon name={icon} size={12} />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {note && <span className="block text-[0.58rem] font-normal normal-case leading-snug opacity-80">{note}</span>}
      </span>
    </button>
  );
}

function Rewards({ reward }: { reward: StoryReward }) {
  const rules = useRules();
  const gift = reward.gift && rules.ingredientById[reward.gift.ingredientId];
  if (reward.coins === 0 && reward.reputation === 0 && !gift) return null;
  const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-[0.74rem] font-bold">
      <span className="text-[0.6rem] uppercase tracking-wide text-cream-300/60">{t("Reward")}</span>
      {reward.coins !== 0 && (
        <span className="inline-flex items-center gap-1 text-ember-300">
          <PixelIcon name="coin" size={11} />
          {t("{count} coins", { count: signed(reward.coins) })}
        </span>
      )}
      {reward.reputation !== 0 && (
        <span className={`inline-flex items-center gap-1 ${reward.reputation > 0 ? "text-tide-300" : "text-tomato-400"}`}>
          <PixelIcon name="heart" size={11} />
          {t("{count} reputation", { count: signed(reward.reputation) })}
        </span>
      )}
      {gift && (
        <span className="inline-flex items-center gap-1 text-cream-100">
          <IngredientIcon ingredient={gift} size={16} />
          {reward.gift?.quantity}× {gift.name}
        </span>
      )}
    </div>
  );
}
