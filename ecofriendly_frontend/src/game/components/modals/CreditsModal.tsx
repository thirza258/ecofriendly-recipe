import { useGameStore } from "../../stores/gameStore";
import { CustomerSprite } from "../../sprites/sprites";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { t } from "../../i18n";

export function CreditsModal() {
  const open = useGameStore((state) => state.creditsOpen);
  const setOpen = useGameStore((state) => state.setCreditsOpen);
  return (
    <Modal
      open={open}
      title={t("Credits")}
      subtitle={t("A little kitchen with a lot of heart.")}
      icon="heart"
      onClose={() => setOpen(false)}
      size="md"
      accent="#ffb3cf"
      footer={
        <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => setOpen(false)}>
          {t("Back to the restaurant")}
        </button>
      }
    >
      <div className="flex items-center gap-3 border-b border-white/8 pb-3">
        <div className="flex gap-1">
          <CustomerSprite variant="chef" size={38} alt={t("Chef")} />
          <CustomerSprite variant="grandma" size={38} alt={t("Mabel")} />
          <CustomerSprite variant="student" size={38} alt={t("Theo")} />
        </div>
        <div>
          <div className="font-arcade text-[0.7rem] text-cream-100 text-glow">DINNERBITS</div>
          <div className="mt-1 text-[0.62rem] text-cream-300/45">
            {t("A cozy pixel-art flavor-deduction restaurant game.")}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2 text-[0.65rem] leading-relaxed text-cream-300/55">
        <p>
          <span className="font-bold text-cream-200/85">{t("Design & code:")}</span> {t("the DinnerBits team. Built as a complete transformation of an earlier eco-friendly recipe search project, preserving its care for fresh ingredients and food waste while turning the experience into a game.")}
        </p>
        <p>
          <span className="font-bold text-cream-200/85">{t("Engine:")}</span> {t("React 19, TypeScript, Vite, Tailwind CSS, and Zustand. The flavor engine is a deterministic domain module, independent of rendering, with unit tests for flavor math, pairings, conflicts, scoring, riddles, and restaurant simulation.")}
        </p>
        <p>
          <span className="font-bold text-cream-200/85">{t("Art & sound:")}</span> {t("every character and ingredient sprite is generated in code from a central pixel-art registry. Sound effects are synthesized live with the Web Audio API. The background waltz,")}
          <span className="text-ember-300"> {t("“Cozy Ember”")}</span>{t(", was composed and synthesized specifically for DinnerBits using felt piano, celesta, upright bass, brushed waltz accompaniment, and a warm room tail. All included art and music are original and bundled with the game; no third-party assets are required.")}
        </p>
        <p>
          <span className="font-bold text-cream-200/85">{t("Inspiration:")}</span> {t("cozy restaurant simulators, flavor-pairing notebooks, and every cook who has ever tasted a sauce and said “it needs something.”")}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-2 text-[0.55rem] text-cream-300/30">
        <span className="flex items-center gap-1">
          <PixelIcon name="pot" size={8} />
          {t("DinnerBits v1.0.0")}
        </span>
        <span>{t("Made with care, salt, and a little honey.")}</span>
      </div>
    </Modal>
  );
}