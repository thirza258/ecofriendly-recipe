import { useGameStore } from "../../stores/gameStore";
import { CustomerSprite } from "../../sprites/sprites";
import { PixelIcon } from "../../sprites/icons";
import { Modal } from "../ui/Modal";

export function CreditsModal() {
  const open = useGameStore((state) => state.creditsOpen);
  const setOpen = useGameStore((state) => state.setCreditsOpen);
  return (
    <Modal
      open={open}
      title="Credits"
      subtitle="A little kitchen with a lot of heart."
      icon="heart"
      onClose={() => setOpen(false)}
      size="md"
      accent="#ffb3cf"
      footer={
        <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => setOpen(false)}>
          Back to the restaurant
        </button>
      }
    >
      <div className="flex items-center gap-3 border-b border-white/8 pb-3">
        <div className="flex gap-1">
          <CustomerSprite variant="chef" size={38} alt="Chef" />
          <CustomerSprite variant="grandma" size={38} alt="Mabel" />
          <CustomerSprite variant="student" size={38} alt="Theo" />
        </div>
        <div>
          <div className="font-arcade text-[0.7rem] text-cream-100 text-glow">DINNERBITS</div>
          <div className="mt-1 text-[0.62rem] text-cream-300/45">
            A cozy pixel-art flavor-deduction restaurant game.
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2 text-[0.65rem] leading-relaxed text-cream-300/55">
        <p>
          <span className="font-bold text-cream-200/85">Design & code:</span> the DinnerBits
          team. Built as a complete transformation of an earlier eco-friendly recipe search
          project, preserving its care for fresh ingredients and food waste while turning the
          experience into a game.
        </p>
        <p>
          <span className="font-bold text-cream-200/85">Engine:</span> React 19, TypeScript,
          Vite, Tailwind CSS, and Zustand. The flavor engine is a deterministic domain module,
          independent of rendering, with unit tests for flavor math, pairings, conflicts,
          scoring, riddles, and restaurant simulation.
        </p>
        <p>
          <span className="font-bold text-cream-200/85">Art & sound:</span> every character and
          ingredient sprite is generated in code from a central pixel-art registry. Music and
          sound effects are synthesized live with the Web Audio API. No external art assets are
          required to play.
        </p>
        <p>
          <span className="font-bold text-cream-200/85">Inspiration:</span> cozy restaurant
          simulators, flavor-pairing notebooks, and every cook who has ever tasted a sauce and
          said “it needs something.”
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-2 text-[0.55rem] text-cream-300/30">
        <span className="flex items-center gap-1">
          <PixelIcon name="pot" size={8} />
          DinnerBits v1.0.0
        </span>
        <span>Made with care, salt, and a little honey.</span>
      </div>
    </Modal>
  );
}