import { STAR_GUESTS } from "../../domain/content/storyData";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { CustomerSprite } from "../../sprites/sprites";
import { useRules } from "../../hooks/useRules";
import { t } from "../../i18n";

/** Every star guest who has looked in so far, like the signed photos on a restaurant wall. */
export function StarWall() {
  const met = useGameStore((state) => state.progress?.stories?.met);
  const rules = useRules();
  if (!met) return null;
  const guests = STAR_GUESTS.filter(({ id }) => met[id]);
  return (
    <details className="mt-1.5 border border-white/10 bg-black/10">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1.5 text-[0.64rem] font-bold text-cream-100/80 hover:bg-white/[0.03]">
        <PixelIcon name="star" size={10} className="text-ember-400" />
        {t("Star guests")}
        <span className="ml-auto text-[0.5rem] font-normal text-cream-300/35">
          {t("{met} of {total} met", { met: guests.length, total: STAR_GUESTS.length })}
        </span>
      </summary>
      <ul className="grid grid-cols-3 gap-1 border-t border-white/5 p-1.5">
        {guests.map(({ id }) => {
          const guest = rules.customerById[id];
          const { visits, won, best } = met[id];
          return (
            <li
              key={id}
              className={`flex min-w-0 flex-col items-center border px-1 py-1.5 text-center ${
                won > 0 ? "border-ember-400/40 bg-ember-400/[0.07]" : "border-white/10 bg-black/15"
              }`}
              title={guest.description}
            >
              <CustomerSprite variant={guest.sprite} size={30} alt="" />
              <span className="mt-1 w-full truncate text-[0.56rem] font-bold text-cream-100/85">{guest.name}</span>
              <span className="text-[0.48rem] text-cream-300/50">
                {best > 0
                  ? t("Best dish: {score}", { score: Math.round(best) })
                  : t("Visits: {count}", { count: visits })}
              </span>
              {won > 0 && (
                <span className="mt-0.5 inline-flex items-center gap-1 text-[0.48rem] font-bold text-ember-300">
                  <PixelIcon name="trophy" size={7} />
                  {t("Impressed")}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
