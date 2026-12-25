import { useMemo } from "react";
import { contentPath } from "../../domain/configuration/configValidation";
import { LIST_SECTIONS, titleOf } from "../../domain/configuration/configDiff";
import { contentType } from "../../domain/configuration/contentSchema";
import { PARAM_BY_PATH, type SectionId } from "../../domain/configuration/paramRegistry";
import { TOPIC_TITLES, compareEntry, comparePreview, topicOf, type PreviewTopic } from "../../domain/preview";
import { formatParam } from "../../domain/configuration/paramFormat";
import { getParam } from "../../domain/configuration/paramRegistry";
import { signedChange } from "../../domain/configuration/configDiff";
import { PixelIcon } from "../../sprites/icons";
import { useTextMemo } from "../../hooks/useTexts";
import { t } from "../../i18n";
import { ChallengeMeter } from "./DifficultyPanel";
import { entriesOf, useEditor } from "./editor";
import { EntryIcon } from "./EntryIcon";
import { PreviewTable } from "./PreviewTable";

/** What to show before the player touches anything in a section. */
const SECTION_TOPICS: Partial<Record<SectionId, PreviewTopic[]>> = {
  gameplay: ["clock", "arrivals"],
  restaurant: ["capacity", "upgrades"],
  cooking: ["cooking", "contribution"],
  flavor: ["contribution", "scoring"],
  ingredients: ["eco", "market"],
  customers: ["patience", "cravings"],
  economy: ["income", "costs"],
  progression: ["levels", "reputation"],
  events: ["events", "stars"],
  environment: ["calendar"],
};

/** Incomplete rules can break a calculation. The issue list explains why. */
function attempt<T>(run: () => T): T | null {
  try {
    return run();
  } catch {
    return null;
  }
}

function SettingSummary({ path }: { path: string }) {
  const { snapshot, original } = useEditor();
  const entry = PARAM_BY_PATH.get(path);
  if (!entry) return null;
  const { definition } = entry;
  const now = getParam(snapshot.params, entry);
  const before = getParam(original.params, entry);
  const changed = now !== before;
  return (
    <section className="space-y-1" aria-label={t("Selected setting")}>
      <h3 className="font-pixel text-[0.92rem] font-bold leading-tight text-cream-100">{t(definition.label)}</h3>
      <p className="text-[0.68rem] text-cream-300/65">{t("Affects: {system}", { system: t(entry.system) })}</p>
      <dl className="grid grid-cols-2 gap-1.5 pt-1 text-[0.7rem]">
        <div className="pixel-inset px-2 py-1">
          <dt className="text-cream-300/65">{t("Original")}</dt>
          <dd className="truncate font-bold text-cream-100/90">{formatParam(definition, before)}</dd>
        </div>
        <div className="pixel-inset px-2 py-1">
          <dt className="text-cream-300/65">{t("Now")}</dt>
          <dd className={`truncate font-bold ${changed ? "text-ember-300" : "text-cream-100/90"}`}>
            {formatParam(definition, now)}
            {changed && definition.kind === "number" && (
              <span className="ml-1 font-normal text-cream-300/70">
                ({signedChange(before as number, now as number, definition.unit)})
              </span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** What the current selection means in play, compared with the original rules. */
export function PreviewPanel({ section }: { section: SectionId | null }) {
  const { snapshot, focus, issues, jump, compiled } = useEditor();
  const { before, after } = compiled;
  const place = contentPath(focus);
  const topics = useMemo<PreviewTopic[]>(() => {
    const topic = PARAM_BY_PATH.has(focus) ? topicOf(focus) : null;
    if (topic) return [topic];
    return place || !section ? [] : (SECTION_TOPICS[section] ?? []);
  }, [focus, place, section]);

  const tables = useTextMemo(
    () => topics.map((topic) => ({ topic, rows: attempt(() => comparePreview(topic, before, after)) })),
    [topics, before, after],
  );
  const entryRows = useTextMemo(
    () => (place && place.list !== "start" && place.id ? attempt(() => compareEntry(place.list as never, place.id, before, after)) : null),
    [place?.list, place?.id, before, after],
  );
  const entry =
    place && place.list !== "start" && place.id
      ? entriesOf(snapshot, place.list).find((item) => item[contentType(place.list as never).idField] === place.id)
      : undefined;
  const nearby = issues
    .filter((issue) => {
      if (place) return issue.path.startsWith(`content/${place.list}/${place.id}`);
      const owner = PARAM_BY_PATH.get(issue.path)?.section ?? LIST_SECTIONS[contentPath(issue.path)?.list ?? "start"];
      return section !== null && owner === section;
    })
    .slice(0, 5);

  return (
    <div className="space-y-4 p-3">
      <SettingSummary path={focus} />
      {place && entry && (
        <section className="flex items-center gap-2">
          <EntryIcon list={place.list as never} entry={entry} content={snapshot.content} size={44} />
          <div className="min-w-0">
            <h3 className="truncate font-pixel text-[0.98rem] font-bold text-cream-100">{t(titleOf(entry))}</h3>
            {typeof entry.description === "string" && (
              <p className="line-clamp-3 text-[0.68rem] leading-snug text-cream-300/70">{t(entry.description)}</p>
            )}
          </div>
        </section>
      )}
      {entryRows && <PreviewTable title={t("In the game")} rows={entryRows} />}
      {tables.map(({ topic, rows }) =>
        rows ? (
          <PreviewTable key={topic} title={t(TOPIC_TITLES[topic])} rows={rows} />
        ) : (
          <p key={topic} className="text-[0.7rem] text-cream-300/70">
            {t("The preview returns once the problems below are fixed.")}
          </p>
        ),
      )}
      {!place && topics.length === 0 && (
        <p className="text-[0.72rem] leading-snug text-cream-300/70">
          {t("Select a setting to see what it changes in play.")}
        </p>
      )}
      {nearby.length > 0 && (
        <section aria-label={t("Problems here")}>
          <h3 className="mb-1 text-[0.74rem] font-bold text-cream-100/90">{t("Problems here")}</h3>
          <ul className="space-y-1">
            {nearby.map((issue, index) => (
              <li key={`${issue.path}-${index}`}>
                <button
                  type="button"
                  className="focus-ring flex w-full items-start gap-1.5 text-left text-[0.7rem] leading-snug text-cream-200/85 hover:text-cream-100"
                  onClick={() => jump(issue.path)}
                >
                  <PixelIcon
                    name={issue.severity === "error" ? "close" : "bell"}
                    size={8}
                    className={`mt-1 ${issue.severity === "error" ? "text-tomato-400" : "text-ember-400"}`}
                    alt={issue.severity === "error" ? t("Error") : t("Warning")}
                  />
                  {issue.message}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ChallengeMeter />
    </div>
  );
}
