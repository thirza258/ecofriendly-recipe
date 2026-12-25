import { useEffect, useRef, useState } from "react";
import {
  createAutopilot,
  summarizeDays,
  type AutopilotDay,
  type CookSkill,
} from "../../domain/autopilot";
import { formatCoins } from "../../domain/config";
import type { RulesetSnapshot } from "../../domain/configuration/configTypes";
import type { PreviewRow } from "../../domain/preview";
import type { StartRunOptions } from "../../domain/runs";
import { activePackages } from "../../services/modService";
import { ruleSourceOf } from "../../services/ruleSource";
import { t } from "../../i18n";
import { ChoiceControl } from "./controls";
import { useEditor } from "./editor";
import { PreviewTable } from "./PreviewTable";
import { LineChart } from "../ui/charts";
import { SERIES_COLORS } from "../ui/chartScale";

const SKILLS: ReadonlyArray<{ id: CookSkill; label: string }> = [
  { id: "beginner", label: "A beginner" },
  { id: "average", label: "An average player" },
  { id: "expert", label: "An expert" },
];
const LENGTHS = [7, 14, 30];

interface Results {
  seed: number;
  edited: AutopilotDay[];
  original: AutopilotDay[];
  outcome: string;
}

function summaryRows({ edited, original }: Results): PreviewRow[] {
  const now = summarizeDays(edited);
  const before = summarizeDays(original);
  if (!now) return [];
  type Summary = NonNullable<ReturnType<typeof summarizeDays>>;
  const row = (label: string, read: (summary: Summary) => string): PreviewRow => ({
    label,
    before: before ? read(before) : "–",
    after: read(now),
  });
  const decimal = (value: number) => String(Number(value.toFixed(1)));
  return [
    row(t("Guests served per day"), (summary) => decimal(summary.servedPerDay)),
    row(t("Guests lost per day"), (summary) => decimal(summary.lostPerDay)),
    row(t("Satisfaction"), (summary) => `${Math.round(summary.satisfaction)}%`),
    row(t("Income per day"), (summary) => formatCoins(Math.round(summary.incomePerDay))),
    row(t("Profit per day"), (summary) => formatCoins(Math.round(summary.profitPerDay))),
    row(t("Coins at the end"), (summary) => formatCoins(Math.round(summary.coins))),
    row(t("Level at the end"), (summary) => String(summary.level)),
  ];
}

/**
 * Plays the rules with the automatic cook, one day at a time so the page stays
 * responsive. The same rules, seed, and skill always give the same result.
 */
export function SimulationPanel({ scenario }: { scenario?: StartRunOptions["scenario"] }) {
  const { snapshot, original, issues } = useEditor();
  const [skill, setSkill] = useState<CookSkill>("average");
  const [length, setLength] = useState(14);
  const [seed, setSeed] = useState(1);
  const [results, setResults] = useState<Results | null>(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef(0);
  // A game started from a profile uses these as well; a scenario does not.
  const [packages] = useState(() => (scenario ? [] : activePackages()));
  const blocked = issues.some((issue) => issue.severity === "error");

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const stop = () => {
    window.clearTimeout(timer.current);
    setRunning(false);
  };

  const start = () => {
    window.clearTimeout(timer.current);
    setFailed(false);
    setRunning(true);
    const pilotFor = (rules: RulesetSnapshot, goals?: StartRunOptions["scenario"]) =>
      createAutopilot({
        ...ruleSourceOf("preview", "", rules, packages),
        seedMode: "fixed",
        seed,
        eventSeed: 0,
        skill,
        ...(goals ? { scenario: goals } : {}),
      });
    const next: Results = { seed, edited: [], original: [], outcome: "playing" };
    try {
      const pilots = { edited: pilotFor(snapshot, scenario), original: pilotFor(original) };
      const step = () => {
        try {
          const target = next.edited.length <= next.original.length ? "edited" : "original";
          const day = pilots[target].playDay();
          if (day) next[target].push(day);
          next.outcome = pilots.edited.outcome;
          setResults({ ...next, edited: [...next.edited], original: [...next.original] });
          const done = !day || (next.edited.length >= length && next.original.length >= length);
          if (done) setRunning(false);
          else timer.current = window.setTimeout(step, 0);
        } catch {
          setFailed(true);
          setRunning(false);
        }
      };
      timer.current = window.setTimeout(step, 0);
    } catch {
      setFailed(true);
      setRunning(false);
    }
  };

  const days = Math.max(results?.edited.length ?? 0, results?.original.length ?? 0);
  return (
    <div className="space-y-3">
      <p className="text-[0.74rem] leading-snug text-cream-200/80">
        {t("An automatic cook plays your rules and the original ones, so you can compare them before you start a game. It is a rough guide, not a promise.")}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[0.7rem] text-cream-300/75">
          {t("Played by")}
          <ChoiceControl
            value={skill}
            options={SKILLS.map((item) => ({ value: item.id, label: t(item.label) }))}
            label={t("Played by")}
            className="mt-0.5 block w-44"
            onChange={(value) => setSkill(value as CookSkill)}
          />
        </label>
        <label className="text-[0.7rem] text-cream-300/75">
          {t("Length")}
          <ChoiceControl
            value={String(length)}
            options={LENGTHS.map((count) => ({ value: String(count), label: t("{count} days", { count }) }))}
            label={t("Length")}
            className="mt-0.5 block w-28"
            onChange={(value) => setLength(Number(value))}
          />
        </label>
        <button type="button" className="pixel-btn pixel-btn-primary" disabled={blocked} onClick={running ? stop : start}>
          {running ? t("Stop") : t("Run simulation")}
        </button>
        <button type="button" className="pixel-btn" disabled={running || !results} onClick={() => setSeed(seed + 1)}>
          {t("Next seed ({seed})", { seed: seed + 1 })}
        </button>
      </div>
      {packages.length > 0 && (
        <p className="text-[0.7rem] text-cream-300/75">
          {t("With content packages: {names}", { names: packages.map(({ manifest }) => manifest.name).join(", ") })}
        </p>
      )}
      {blocked && <p className="text-[0.74rem] text-tomato-400">{t("Fix the errors in these rules first.")}</p>}
      {failed && <p className="text-[0.74rem] text-tomato-400">{t("The simulation stopped. Check the list of problems.")}</p>}
      {results && results.edited.length > 0 && (
        <div className="space-y-4" aria-busy={running}>
          <p className="text-[0.7rem] text-cream-300/70" aria-live="polite">
            {running
              ? t("Day {day} of {count}…", { day: results.edited.length, count: length })
              : t("{count} days played with seed {seed}.", { count: results.edited.length, seed: results.seed })}
            {scenario && results.outcome !== "playing" && (
              <strong className="ml-2 text-cream-100">
                {results.outcome === "won" ? t("The automatic cook won.") : t("The automatic cook lost.")}
              </strong>
            )}
          </p>
          <LineChart
            title={t("Coins at the end of each day")}
            labels={Array.from({ length: days }, (_, index) => t("Day {day}", { day: index + 1 }))}
            format={(value) => formatCoins(Math.round(value))}
            series={[
              { label: t("Your rules"), color: SERIES_COLORS.first, values: results.edited.map((day) => day.coins) },
              { label: t("Original"), color: SERIES_COLORS.second, values: results.original.map((day) => day.coins) },
            ]}
          />
          <PreviewTable title={t("On average")} rows={summaryRows(results)} />
        </div>
      )}
    </div>
  );
}
