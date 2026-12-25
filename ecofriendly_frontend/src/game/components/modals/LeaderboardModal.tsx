import { useCallback, useEffect, useState } from "react";
import {
  fetchLeaderboard,
  type LeaderboardEntry,
} from "../../services/cloud";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { t } from "../../i18n";

export function LeaderboardModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchLeaderboard();
      setEntries(data);
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch {
      setEntries(null);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  const medalColor = (rank: number) =>
    rank === 1
      ? "#ffc857"
      : rank === 2
        ? "#c8d3df"
        : rank === 3
          ? "#d99760"
          : "#6f6478";

  return (
    <Modal
      open={open}
      title={t("Community Board")}
      subtitle={t("Server-verified scores from chefs around the DinnerBits kitchen.")}
      icon="trophy"
      onClose={onClose}
      size="lg"
      accent="#ffc857"
      footer={
        <>
          <span className="mr-auto text-[0.55rem] text-cream-300/30">
            {updatedAt
              ? t("Updated {time}", { time: updatedAt })
              : t("Scores are recalculated by the API from synced orders.")}
          </span>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => void load()}>
            <PixelIcon name="speed" size={9} />
            {t("Refresh")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={onClose}>
            {t("Back to the kitchen")}
          </button>
        </>
      }
    >
      {loading && (
        <div className="flex min-h-[12rem] flex-col items-center justify-center text-center">
          <span className="anim-spin-slow h-6 w-6 border-2 border-ember-400 border-t-transparent" />
          <p className="mt-2 text-[0.68rem] text-cream-300/45">
            {t("Contacting the DinnerBits kitchen…")}
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="flex min-h-[12rem] flex-col items-center justify-center text-center">
          <div className="flex h-12 w-12 items-center justify-center border-2 border-dashed border-white/10 text-cream-300/25">
            <PixelIcon name="chart" size={24} />
          </div>
          <div className="mt-2 font-bold text-cream-200/70">{t("The board is offline.")}</div>
          <p className="mt-1 max-w-[20rem] text-[0.64rem] leading-relaxed text-cream-300/40">
            {t("The DinnerBits API is not reachable from this browser. The entire game still works offline; start the Docker stack or Django API to see server-verified standings.")}
          </p>
        </div>
      )}

      {!loading && !error && entries && (
        <>
          {entries.length === 0 ? (
            <div className="flex min-h-[10rem] flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center border-2 border-dashed border-white/10 text-cream-300/25">
                <PixelIcon name="trophy" size={24} />
              </div>
              <div className="mt-2 font-bold text-cream-200/70">
                {t("No one has synced a dish yet.")}
              </div>
              <p className="mt-1 max-w-[19rem] text-[0.64rem] leading-relaxed text-cream-300/40">
                {t("Serve a dish with cloud sync enabled and be the first name on the board.")}
              </p>
            </div>
          ) : (
            <div className="border border-white/10">
              <div className="grid grid-cols-[2.2rem_minmax(0,1fr)_4.2rem_3.2rem] items-center gap-1 bg-black/25 px-2 py-1 text-[0.48rem] uppercase tracking-wide text-cream-300/35 sm:grid-cols-[2.2rem_minmax(0,1fr)_4.5rem_4rem_4rem_4.5rem]">
                <span>{t("Rank")}</span>
                <span>{t("Chef")}</span>
                <span className="text-right">{t("Avg score")}</span>
                <span className="text-right">{t("Orders")}</span>
                <span className="hidden text-right sm:block">{t("Perfect")}</span>
                <span className="hidden text-right sm:block">{t("Coins")}</span>
              </div>
              {entries.map((entry) => (
                <div
                  key={`${entry.rank}-${entry.display_name}`}
                  className="grid grid-cols-[2.2rem_minmax(0,1fr)_4.2rem_3.2rem] items-center gap-1 border-t border-white/5 px-2 py-1.5 text-[0.66rem] sm:grid-cols-[2.2rem_minmax(0,1fr)_4.5rem_4rem_4rem_4.5rem]"
                  style={{
                    background:
                      entry.rank <= 3
                        ? `linear-gradient(90deg, ${medalColor(entry.rank)}0e, transparent 70%)`
                        : undefined,
                  }}
                >
                  <span
                    className="flex items-center gap-1 font-arcade text-[0.55rem]"
                    style={{ color: medalColor(entry.rank) }}
                  >
                    <PixelIcon name={entry.rank <= 3 ? "trophy" : "star"} size={10} />
                    {entry.rank}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-cream-100/85">
                      {entry.display_name}
                    </span>
                    <span className="flex items-center gap-1 text-[0.5rem] text-cream-300/35">
                      {t("Lv")} {entry.level}
                      <StarRating stars={entry.stars} size={6} />
                    </span>
                  </span>
                  <span className="text-right font-bold text-ember-300">
                    {entry.average_score}
                  </span>
                  <span className="text-right tabular-nums text-cream-200/65">
                    {entry.orders}
                  </span>
                  <span className="hidden text-right tabular-nums text-cream-200/65 sm:block">
                    {entry.perfects}
                  </span>
                  <span className="hidden items-center justify-end gap-0.5 text-right text-cream-200/55 sm:flex">
                    <PixelIcon name="coin" size={7} className="text-ember-400/70" />
                    {entry.total_coins}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[0.55rem] leading-relaxed text-cream-300/25">
            {t("Leaderboard scores are computed by the server from the ingredients in each synced order; client-submitted scores are ignored. Display names come from saved chef names. Usernames are never shown here, and nobody is asked for an email or a password.")}
          </p>
        </>
      )}
    </Modal>
  );
}