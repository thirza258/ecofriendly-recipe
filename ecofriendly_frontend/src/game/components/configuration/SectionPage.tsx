import type { ReactNode } from "react";
import type { ContentListKey } from "../../domain/configuration/contentSchema";
import { PARAM_ENTRIES, SECTIONS, type SectionId } from "../../domain/configuration/paramRegistry";
import { withSectionReset } from "../../domain/configuration/rulesetEdits";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { CollectionTools } from "./CollectionTools";
import { ContentManager } from "./ContentManager";
import { DifficultyPanel } from "./DifficultyPanel";
import { useEditor } from "./editor";
import { ParamGroups } from "./ParamFields";
import { SECTION_ICONS, tabsOf, type TabId } from "./sections";
import {
  AccessibilitySettings,
  AudioSettings,
  DataPanel,
  RoomPreview,
  TranslationsPanel,
} from "./SectionExtras";
import { StartingState } from "./StartingState";

/** Notes shown above a tab, where the list alone does not explain itself. */
const TAB_NOTES: Partial<Record<TabId, string>> = {
  conflicts: "The six built-in conflicts are under Settings. Rules here are checked after them, on the flavors before rounding.",
  rules: "Rules run at a fixed moment, check their conditions, and change one or more values. The order of the list does not matter.",
  trees: "Skill paths need to be switched on under Settings. Players earn points by leveling up.",
  weather: "Weather needs to be switched on under Settings.",
  seasons: "Seasons need to be switched on under Settings. They follow each other in this order and then repeat.",
  flavors: "The six flavors always exist. You can rename them, change how they count, or switch them off.",
  traits: "A guest can have several traits. Their effects multiply or add up.",
};

export function PageHeader({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start gap-2">
      <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center border-2 border-black/60 bg-black/25 text-ember-400">{icon}</span>
      <div className="min-w-0 flex-1">
        <h2 className="font-pixel text-[1.12rem] font-bold leading-tight text-cream-100">{title}</h2>
        <p className="text-[0.74rem] leading-snug text-cream-300/75">{description}</p>
      </div>
      {children}
    </header>
  );
}

export function SectionPage({
  section,
  tab,
  onTab,
  extras = {},
}: {
  section: SectionId;
  tab: TabId;
  onTab: (tab: TabId) => void;
  /** Panels supplied by the screen, by tab. Tabs without a panel are left out. */
  extras?: Partial<Record<TabId, ReactNode>>;
}) {
  const { edit, original, changes } = useEditor();
  const info = SECTIONS.find((entry) => entry.id === section);
  const tabs = tabsOf(section).filter((item) => !["test", "packages"].includes(item.id) || extras[item.id]);
  const current = tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id;
  const changed = changes.filter((entry) => entry.section === section).length;
  if (!info) return null;

  const body = () => {
    if (section === "audio") return <AudioSettings />;
    if (section === "accessibility") return <AccessibilitySettings />;
    if (current && extras[current]) return extras[current];
    switch (current) {
      case undefined:
        return null;
      case "settings":
        return (
          <div className="space-y-3">
            {section === "gameplay" && <DifficultyPanel />}
            {section === "visuals" && <RoomPreview />}
            <ParamGroups key={section} entries={PARAM_ENTRIES.filter((entry) => entry.section === section)} />
          </div>
        );
      case "start":
        return <StartingState />;
      case "locales":
        return <TranslationsPanel />;
      case "data":
        return <DataPanel />;
      case "test":
      case "packages":
        return null;
      default:
        return (
          <div className="space-y-3">
            {TAB_NOTES[current] && <p className="text-[0.72rem] leading-snug text-cream-300/75">{t(TAB_NOTES[current])}</p>}
            {current === "collections" && <CollectionTools />}
            <ContentManager key={current} list={current as ContentListKey} />
          </div>
        );
    }
  };

  return (
    <div className="space-y-3">
      <PageHeader icon={<PixelIcon name={SECTION_ICONS[section]} size={15} />} title={t(info.label)} description={t(info.description)}>
        {changed > 0 && (
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => edit((rules) => withSectionReset(rules, original, section))}>
            {t("Reset section ({count})", { count: changed })}
          </button>
        )}
      </PageHeader>
      {tabs.length > 1 && (
        <div className="hide-scrollbar flex gap-1 overflow-x-auto" role="tablist" aria-label={t(info.label)}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={current === item.id}
              className={`focus-ring flex-none border-b-2 px-2.5 py-1.5 text-[0.76rem] ${
                current === item.id
                  ? "border-ember-400 font-bold text-cream-100"
                  : "border-transparent text-cream-300/75 hover:text-cream-100"
              }`}
              onClick={() => onTab(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      )}
      <div role={tabs.length > 1 ? "tabpanel" : undefined} aria-label={current && tabs.length > 1 ? t(tabs.find((item) => item.id === current)?.label ?? "") : undefined}>
        {body()}
      </div>
    </div>
  );
}
