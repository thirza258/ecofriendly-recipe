import { useCallback, useEffect, useState } from "react";
import { PackagesPanel } from "../components/configuration/PackagesPanel";
import { ProfilesPage } from "../components/configuration/ProfilesPage";
import type { CompareSource } from "../components/configuration/ReviewPages";
import { RulesWorkbench, type WorkbenchPage } from "../components/configuration/RulesWorkbench";
import { LabWorkspace } from "../components/flavor-laboratory/LabWorkspace";
import { StartGameDialog, type GameSource } from "../components/run/StartGameDialog";
import { Modal } from "../components/ui/Modal";
import { loadProfile, profileHistory } from "../services/configService";
import { hasUnsavedChanges, profileTitle, useConfigStore } from "../stores/configStore";
import { useGameStore } from "../stores/gameStore";
import { PixelIcon } from "../sprites/icons";
import { useDocumentTitle } from "../hooks/useEnvironment";
import { useTextMemo } from "../hooks/useTexts";
import { t } from "../i18n";

/** Where every rule of the game can be changed, saved, and tried out. */
export function ConfigurationStudio() {
  useDocumentTitle(t("Configuration Studio — DinnerBits"));
  const store = useConfigStore();
  const goToScreen = useGameStore((state) => state.goToScreen);
  const notify = useGameStore((state) => state.notify);
  const [starting, setStarting] = useState<GameSource | null>(null);
  /** What to do once the player has decided about unsaved changes. */
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const { draft, saved, original, edit, undo, redo, preferences, profiles } = store;
  const unsaved = hasUnsavedChanges(store);
  const { refresh } = store;

  useEffect(() => refresh(), [refresh]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const guard = useCallback((action: () => void) => {
    if (hasUnsavedChanges(useConfigStore.getState())) setWaiting(() => action);
    else action();
  }, []);

  const save = useCallback((): boolean => {
    const { save: write, draft: current } = useConfigStore.getState();
    if (current.kind === "official") return true;
    const result = write();
    if (result.ok) notify(t("Profile saved"), useConfigStore.getState().draft.name, "success", "save");
    else notify(t("Could not save the profile"), result.error, "error", "save");
    return result.ok;
  }, [notify]);

  const pages = useTextMemo<WorkbenchPage[]>(
    () => [
      {
        id: "presets",
        label: t("Game Presets"),
        icon: "save",
        description: t("Select, copy, and share complete sets of rules."),
        render: () => <ProfilesPage guard={guard} />,
      },
    ],
    [guard],
  );

  const compareSources = useTextMemo<CompareSource[]>(() => {
    const sources: CompareSource[] = [];
    if (draft.kind !== "official") {
      if (saved) sources.push({ id: "saved", label: t("The last saved version"), load: () => saved.ruleset });
      profileHistory(draft.id).forEach((version) =>
        sources.push({
          id: `version-${version.savedAt}`,
          label: t("Version of {date}", { date: new Date(version.savedAt).toLocaleString() }),
          load: () => version.ruleset,
        }),
      );
    }
    for (const profile of profiles) {
      if (profile.id === draft.id) continue;
      sources.push({
        id: profile.id,
        label: profileTitle(profile),
        load: () => {
          const result = loadProfile(profile.id);
          return result.ok ? result.profile.ruleset : null;
        },
      });
    }
    return sources;
  }, [saved, draft.id, draft.kind, profiles]);

  const start = () => {
    // A started game should belong to a profile the player can find again.
    if (unsaved && !save()) return;
    const { draft: current } = useConfigStore.getState();
    setStarting({ profileId: current.id, profileName: profileTitle(current), snapshot: current.ruleset });
  };

  return (
    <>
      <RulesWorkbench
        rules={draft.ruleset}
        original={original}
        edit={edit}
        undo={store.undoStack.length > 0 ? undo : null}
        redo={store.redoStack.length > 0 ? redo : null}
        level={preferences.level}
        setLevel={store.setLevel}
        favorites={preferences.favorites}
        toggleFavorite={store.toggleFavorite}
        pages={pages}
        startPage="presets"
        readIssues={store.readIssues}
        compareSources={compareSources}
        tabPanels={{
          test: <LabWorkspace profile={{ id: draft.id, name: profileTitle(draft), snapshot: draft.ruleset }} original={original} />,
          packages: <PackagesPanel profileName={profileTitle(draft)} author={draft.kind === "official" ? "" : draft.author} />,
        }}
        onSave={save}
        title={
          <>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm"
              aria-label={t("Main menu")}
              onClick={() => guard(() => goToScreen("menu"))}
            >
              <PixelIcon name="left" size={9} />
              <span className="hidden sm:inline">{t("Main menu")}</span>
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="line-clamp-2 font-arcade text-[0.55rem] leading-relaxed text-cream-100 sm:text-[0.62rem]">{t("Configuration Studio")}</h1>
              <p className="truncate text-[0.72rem] text-cream-300/80">
                {profileTitle(draft)}
                {unsaved && <span className="ml-1.5 text-ember-300">{t("(not saved)")}</span>}
              </p>
            </div>
          </>
        }
        notice={
          store.copiedFrom && (
            <p role="status" className="flex-none border-b-2 border-black/50 bg-ember-400/10 px-3 py-1.5 text-[0.74rem] text-cream-100">
              {t("{name} is an official preset and stays as it is. You are now editing your own copy.", { name: t(store.copiedFrom) })}
            </p>
          )
        }
        footer={(status) => (
          <>
            <p className="mr-auto basis-full text-[0.72rem] text-cream-300/80 sm:basis-auto" aria-live="polite">
              {status.errors > 0 ? (
                <span className="text-tomato-400">{t("Errors: {count}", { count: status.errors })}</span>
              ) : (
                <span className="text-sage-300">{t("Ready to play")}</span>
              )}
              {status.warnings > 0 && <span className="ml-2 text-ember-300">{t("Warnings: {count}", { count: status.warnings })}</span>}
              <span className="ml-2">{t("Changes: {count}", { count: status.changes })}</span>
            </p>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm"
              disabled={draft.kind === "official" || status.changes === 0}
              onClick={() => {
                status.resetAll();
                notify(t("Everything reset"), t("Undo brings your changes back."), "info", "gear");
              }}
            >
              {t("Reset")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => status.goTo("issues")}>
              {t("Validate")}
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" disabled={!unsaved} onClick={save}>
              {t("Save profile")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-primary pixel-btn-sm"
              onClick={() => (status.errors > 0 ? status.goTo("issues") : start())}
            >
              <PixelIcon name="play" size={9} />
              {t("Start game")}
            </button>
          </>
        )}
      />
      {starting && <StartGameDialog source={starting} onClose={() => setStarting(null)} />}
      <Modal
        open={waiting !== null}
        size="sm"
        icon="save"
        title={t("Save your changes?")}
        onClose={() => setWaiting(null)}
        footer={
          <>
            <button type="button" className="pixel-btn pixel-btn-ghost" onClick={() => setWaiting(null)}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-danger"
              onClick={() => {
                const action = waiting;
                setWaiting(null);
                store.revert();
                action?.();
              }}
            >
              {t("Discard")}
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={() => {
                const action = waiting;
                if (!save()) return;
                setWaiting(null);
                action?.();
              }}
            >
              {t("Save")}
            </button>
          </>
        }
      >
        <p className="text-[0.8rem] leading-relaxed text-cream-200/90">
          {t("{name} has changes that are not saved yet.", { name: profileTitle(draft) })}
        </p>
      </Modal>
    </>
  );
}
