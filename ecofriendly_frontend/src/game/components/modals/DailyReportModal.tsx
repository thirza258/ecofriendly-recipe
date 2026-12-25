import { useState } from "react";
import { useGameStore } from "../../stores/gameStore";
import { formatCoins, formatDay, levelTitle } from "../../domain/config";
import { PixelIcon, StarRating } from "../../sprites/icons";
import { Modal } from "../ui/Modal";
import { clockText } from "../../domain/configuration/paramFormat";
import { useRules } from "../../hooks/useRules";
import { ProfitLines } from "../run/ProfitLines";
import { t } from "../../i18n";

export function DailyReportModal() {
  const progress = useGameStore((state) => state.progress);
  const nextDay = useGameStore((state) => state.nextDay);
  const quitToMenu = useGameStore((state) => state.quitToMenu);
  const notify = useGameStore((state) => state.notify);
  const report = progress?.pendingReport ?? null;
  const rules = useRules();
  const [confirmMenu, setConfirmMenu] = useState(false);
  if (!progress || !report) return null;

  const profitColor = report.profit >= 0 ? "#8fbf7f" : "#e4574f";
  const repColor =
    report.reputationChange > 0
      ? "#8fbf7f"
      : report.reputationChange < 0
        ? "#e4574f"
        : "#cbb894";

  const copySummary = async () => {
    const lines = [
      t("DinnerBits — Day {day} at {restaurant}", {
        day: report.day,
        restaurant: progress.restaurantName,
      }),
      t("{star}★ · {served} served · {perfect} perfect · {failed} missed", {
        star: report.star,
        served: report.served,
        perfect: report.perfect,
        failed: report.failed,
      }),
      t("Revenue {revenue}c · Expenses {expenses}c · Profit {profit}c", {
        revenue: report.revenue,
        expenses: report.expenses,
        profit: report.profit,
      }),
      t("Reputation {delta} · Eco score {eco}", {
        delta: `${report.reputationChange >= 0 ? "+" : ""}${report.reputationChange}`,
        eco: report.ecoScore,
      }),
      ...report.notes,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      notify(t("Day summary copied"), t("Paste it wherever you like."), "success", "list");
    } catch {
      notify(t("Could not copy"), t("Your browser blocked clipboard access."), "error");
    }
  };

  return (
    <>
      <Modal
        open
        dismissible={false}
        title={t("Day {day} Complete", { day: formatDay(report.day) })}
        subtitle={`${rules.text(report.eventTitle)} · ${levelTitle(progress.level, rules)}`}
        icon="moon"
        size="lg"
        accent="#ffc857"
        footer={
          <>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost"
              onClick={() => setConfirmMenu(true)}
            >
              {t("Main Menu")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost"
              onClick={() => void copySummary()}
            >
              <PixelIcon name="list" size={9} />
              {t("Copy summary")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-primary" onClick={nextDay}>
              {t("Open Day {day}", { day: report.day + 1 })}
              <PixelIcon name="right" size={10} />
            </button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1.15fr_0.85fr]">
          <div className="pixel-panel-soft relative overflow-hidden p-3">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_0%,rgba(255,200,87,0.12),transparent_60%)]" />
            <div className="relative">
              <div className="text-[0.6rem] uppercase tracking-[0.18em] text-cream-300/45">
                {t("Tonight's rating")}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <StarRating stars={report.star} size={20} />
                <span className="font-arcade text-[0.85rem] text-ember-300">
                  {report.avgSatisfaction || 0}%
                </span>
              </div>
              <div className="mt-1 text-[0.62rem] text-cream-300/45">
                {t("average guest happiness")}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-1.5 text-[0.62rem]">
                <div className="border border-white/10 bg-black/15 px-2 py-1.5">
                  <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">
                    {t("Served")}
                  </div>
                  <div className="mt-0.5 text-[0.88rem] font-bold text-tide-300">
                    {report.served}
                  </div>
                </div>
                <div className="border border-white/10 bg-black/15 px-2 py-1.5">
                  <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">
                    {t("Perfect")}
                  </div>
                  <div className="mt-0.5 text-[0.88rem] font-bold text-ember-300">
                    {report.perfect}
                  </div>
                </div>
                <div className="border border-white/10 bg-black/15 px-2 py-1.5">
                  <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">
                    {t("Missed")}
                  </div>
                  <div className="mt-0.5 text-[0.88rem] font-bold text-tomato-400">
                    {report.failed}
                  </div>
                </div>
                <div className="border border-white/10 bg-black/15 px-2 py-1.5">
                  <div className="text-[0.48rem] uppercase tracking-wide text-cream-300/35">
                    {t("Waste")}
                  </div>
                  <div className="mt-0.5 text-[0.88rem] font-bold text-sage-300">
                    {report.waste}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pixel-panel-soft p-3">
            <div className="text-[0.6rem] uppercase tracking-[0.18em] text-cream-300/45">
              {t("The till")}
            </div>
            <div className="mt-2 space-y-1 text-[0.68rem]">
              {report.finance ? (
                <ProfitLines entry={report.finance} />
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-cream-300/50">{t("Revenue")}</span>
                    <span className="font-bold text-ember-300">+{formatCoins(report.revenue)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-cream-300/50">{t("Ingredients")}</span>
                    <span className="font-bold text-tomato-400">−{formatCoins(report.ingredientExpenses)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-cream-300/50">{t("Staff salaries")}</span>
                    <span className="font-bold text-tomato-400">−{formatCoins(report.salaries)}</span>
                  </div>
                </>
              )}
              <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-1.5">
                <span className="font-bold text-cream-200/75">{t("Profit")}</span>
                <span className="font-arcade text-[0.65rem]" style={{ color: profitColor }}>
                  {report.profit >= 0 ? "+" : ""}
                  {formatCoins(report.profit)}
                </span>
              </div>
            </div>
            <div className="mt-2 border-t border-white/5 pt-1.5 text-[0.62rem]">
              <div className="flex items-center justify-between">
                <span className="text-cream-300/45">{t("Reputation")}</span>
                <span className="font-bold" style={{ color: repColor }}>
                  {report.reputationChange >= 0 ? "+" : ""}
                  {report.reputationChange}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-cream-300/45">{t("Coins now")}</span>
                <span className="flex items-center gap-1 font-bold text-ember-300">
                  <PixelIcon name="coin" size={8} />
                  {formatCoins(progress.coins)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2 border border-sage-400/15 bg-sage-400/[0.05] px-2 py-1.5">
          <PixelIcon name="leaf" size={11} className="text-sage-300" />
          <span className="text-[0.64rem] font-bold text-sage-300">
            {t("Eco score")} {report.ecoScore}/100
          </span>
          <div className="h-1 flex-1 bg-black/30">
            <div
              className="h-full bg-sage-400"
              style={{ width: `${report.ecoScore}%` }}
            />
          </div>
          <span className="text-[0.52rem] text-cream-300/35">
            {report.ecoScore >= 85
              ? t("Clean kitchen")
              : report.ecoScore >= 60
                ? t("Room to improve")
                : t("Watch the waste")}
          </span>
        </div>

        <div className="mt-2">
          <div className="micro-label mb-1 text-cream-300/45">{t("Chef's notes")}</div>
          <div className="space-y-1">
            {report.notes.length > 0 ? (
              report.notes.map((note) => (
                <div
                  key={note}
                  className="flex items-start gap-1.5 border border-white/5 bg-white/[0.02] px-2 py-1 text-[0.62rem] leading-snug text-cream-300/55"
                >
                  <PixelIcon name="sparkle" size={7} className="mt-0.5 flex-none text-ember-400/70" />
                  {note}
                </div>
              ))
            ) : (
              <div className="border border-white/5 bg-white/[0.02] px-2 py-1 text-[0.62rem] text-cream-300/45">
                {t("A quiet, ordinary day. The kitchen is still standing.")}
              </div>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[0.55rem] text-cream-300/25">
          {rules.params.time.openMinute === 480
            ? t("Tomorrow begins at 08:00. Fresh ingredients will decay overnight unless your fridge protects them.")
            : t("Tomorrow begins at {time}.", { time: clockText(rules.params.time.openMinute) })}
        </p>
      </Modal>

      <Modal
        open={confirmMenu}
        title={t("Return to the main menu?")}
        icon="moon"
        size="sm"
        onClose={() => setConfirmMenu(false)}
        footer={
          <>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost"
              onClick={() => setConfirmMenu(false)}
            >
              {t("Stay here")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={() => {
                setConfirmMenu(false);
                quitToMenu();
              }}
            >
              {t("Main Menu")}
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-cream-200/80">
          {t("Your day report is saved. You can continue this restaurant from the main menu.")}
        </p>
      </Modal>
    </>
  );
}
