import { useMemo, useState } from "react";
import { CLASSIC_PRESET_ID, presetById } from "../../domain/configuration/configPresets";
import type { ProfileMeta } from "../../domain/configuration/configTypes";
import { PROFILE_TEXT } from "../../domain/configuration/configFiles";
import { MAX_PROFILES, profileHistory } from "../../services/configService";
import { downloadText } from "../../services/download";
import { profileTitle, useConfigStore } from "../../stores/configStore";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { FileButton } from "../ui/FileButton";
import { ConfirmDialog } from "../ui/Modal";
import { ChoiceControl, FormRow, TextControl } from "./controls";
import { useEditor } from "./editor";

const KIND_LABELS = { official: "Official", custom: "Custom", community: "Community" } as const;

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "–" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function KindBadge({ kind }: { kind: ProfileMeta["kind"] }) {
  const tone =
    kind === "official" ? "border-ember-400/50 text-ember-300" : kind === "community" ? "border-tide-400/50 text-tide-300" : "border-white/25 text-cream-300/80";
  return <span className={`border px-1 text-[0.62rem] ${tone}`}>{t(KIND_LABELS[kind])}</span>;
}

/** Name, author, and history of the profile on screen. */
function CurrentProfile() {
  const draft = useConfigStore((state) => state.draft);
  const describe = useConfigStore((state) => state.describe);
  const startFrom = useConfigStore((state) => state.startFrom);
  const notify = useGameStore((state) => state.notify);
  const { edit, snapshot, changes } = useEditor();
  const official = draft.kind === "official";
  const history = useMemo(
    () => (official ? [] : profileHistory(draft.id)),
    // The history changes whenever the profile is saved.
    [draft.id, draft.updatedAt, official], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const parent = draft.parentId ? presetById(draft.parentId) : null;

  if (official) {
    return (
      <section className="pixel-panel-soft space-y-2 p-3" aria-label={t("Open profile")}>
        <h3 className="flex flex-wrap items-center gap-2 font-pixel text-[1rem] font-bold text-cream-100">
          {t(draft.name)} <KindBadge kind="official" />
        </h3>
        <p className="text-[0.76rem] leading-snug text-cream-200/80">{t(draft.description)}</p>
        <p className="text-[0.74rem] leading-snug text-cream-300/75">
          {t("Official presets never change. As soon as you edit something, you continue in your own copy.")}
        </p>
        <button
          type="button"
          className="pixel-btn pixel-btn-sm"
          onClick={() => {
            const result = startFrom(draft.id);
            if (!result.ok) notify(t("Could not create the profile"), result.error, "error");
          }}
        >
          <PixelIcon name="plus" size={9} />
          {t("Create a copy")}
        </button>
      </section>
    );
  }
  return (
    <section className="pixel-panel-soft" aria-label={t("Open profile")}>
      <FormRow label={t("Profile name")}>
        {(describedBy) => (
          <TextControl value={draft.name} max={PROFILE_TEXT.name} label={t("Profile name")} describedBy={describedBy} onChange={(name) => describe({ name })} />
        )}
      </FormRow>
      <FormRow label={t("Description")} stacked>
        {(describedBy) => (
          <TextControl
            value={draft.description}
            max={PROFILE_TEXT.description}
            multiline
            label={t("Description")}
            describedBy={describedBy}
            onChange={(description) => describe({ description })}
          />
        )}
      </FormRow>
      <FormRow label={t("Author")} help={t("Shown to people you share this profile with.")}>
        {(describedBy) => (
          <TextControl value={draft.author} max={PROFILE_TEXT.author} label={t("Author")} describedBy={describedBy} onChange={(author) => describe({ author })} />
        )}
      </FormRow>
      <FormRow label={t("Kind")} help={t("Marks profiles you got from someone else.")}>
        {(describedBy) => (
          <ChoiceControl
            value={draft.kind}
            options={(["custom", "community"] as const).map((kind) => ({ value: kind, label: t(KIND_LABELS[kind]) }))}
            label={t("Kind")}
            describedBy={describedBy}
            onChange={(kind) => describe({ kind: kind as "custom" | "community" })}
          />
        )}
      </FormRow>
      <dl className="grid gap-x-3 gap-y-0.5 border-t border-white/8 px-3 py-2 text-[0.68rem] text-cream-300/75 sm:grid-cols-2">
        <div>
          <dt className="inline">{t("Started from")}: </dt>
          <dd className="inline text-cream-100/90">{t((parent ?? presetById(CLASSIC_PRESET_ID))?.name ?? "")}</dd>
        </div>
        <div>
          <dt className="inline">{t("Differences")}: </dt>
          <dd className="inline text-cream-100/90">{changes.length}</dd>
        </div>
        <div>
          <dt className="inline">{t("Created")}: </dt>
          <dd className="inline text-cream-100/90">{when(draft.createdAt)}</dd>
        </div>
        <div>
          <dt className="inline">{t("Last saved")}: </dt>
          <dd className="inline text-cream-100/90">{when(draft.updatedAt)}</dd>
        </div>
        <div>
          <dt className="inline">{t("Version")}: </dt>
          <dd className="inline text-cream-100/90">
            {t("schema {schema}, game {game}", { schema: draft.schemaVersion, game: draft.gameVersion })}
          </dd>
        </div>
        <div>
          <dt className="inline">{t("Checksum")}: </dt>
          <dd className="inline font-pixel text-cream-100/90">{draft.checksum || "–"}</dd>
        </div>
      </dl>
      {history.length > 0 && (
        <div className="border-t border-white/8 px-3 py-2">
          <h4 className="text-[0.76rem] font-bold text-cream-100/90">{t("Previous versions")}</h4>
          <ul className="mt-1 space-y-1">
            {history.map((version) => (
              <li key={version.savedAt} className="flex flex-wrap items-center gap-2 text-[0.72rem] text-cream-200/85">
                <span className="min-w-0 flex-1">{when(version.savedAt)}</span>
                <button
                  type="button"
                  className="pixel-btn pixel-btn-sm"
                  disabled={version.ruleset === snapshot}
                  onClick={() => {
                    edit(() => version.ruleset);
                    notify(t("Previous version restored"), t("Save the profile to keep it, or undo to go back."), "success", "save");
                  }}
                >
                  {t("Restore")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** List of profiles with everything that can be done to one of them. */
export function ProfilesPage({ guard }: { guard: (action: () => void) => void }) {
  const profiles = useConfigStore((state) => state.profiles);
  const draft = useConfigStore((state) => state.draft);
  const preferences = useConfigStore((state) => state.preferences);
  const { open, startFrom, remove, importText, exportText, setDefault } = useConfigStore.getState();
  const notify = useGameStore((state) => state.notify);
  const [doomed, setDoomed] = useState<ProfileMeta | null>(null);

  const report = (result: { ok: true } | { ok: false; error: string }, title: string) => {
    if (!result.ok) notify(title, result.error, "error", "save");
    return result.ok;
  };
  const own = profiles.filter((profile) => profile.kind !== "official");

  const card = (profile: ProfileMeta) => {
    const title = profileTitle(profile);
    const isOpen = draft.id === profile.id;
    const official = profile.kind === "official";
    return (
      <li key={profile.id} className={`pixel-panel-soft flex flex-col gap-1.5 p-2.5 ${isOpen ? "outline outline-2 outline-ember-400/60" : ""}`}>
        <div className="flex items-start gap-2">
          <h4 className="min-w-0 flex-1 break-words font-pixel text-[0.92rem] font-bold leading-tight text-cream-100">{title}</h4>
          <KindBadge kind={profile.kind} />
        </div>
        <p className="line-clamp-3 flex-1 text-[0.72rem] leading-snug text-cream-300/80">
          {official ? t(profile.description) : profile.description || t("No description.")}
        </p>
        {!official && (
          <p className="text-[0.64rem] text-cream-300/60">
            {profile.author && `${profile.author} · `}
            {when(profile.updatedAt)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className="pixel-btn pixel-btn-sm"
            disabled={isOpen}
            aria-label={isOpen ? undefined : t("Edit {name}", { name: title })}
            onClick={() => guard(() => report(open(profile.id), t("Could not open the profile")))}
          >
            {isOpen ? t("Open now") : t("Edit")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost pixel-btn-sm"
            aria-label={t("Duplicate {name}", { name: title })}
            onClick={() =>
              guard(() => {
                if (report(startFrom(profile.id), t("Could not create the profile"))) {
                  notify(t("Profile created"), profileTitle(useConfigStore.getState().draft), "success", "save");
                }
              })
            }
          >
            {t("Duplicate")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-ghost pixel-btn-sm"
            aria-label={t("Export {name}", { name: title })}
            onClick={() => {
              const text = exportText(profile.id);
              if (text) downloadText(`dinnerbits-profile-${title}`, text);
              else notify(t("Export failed"), t("This profile no longer exists."), "error");
            }}
          >
            {t("Export")}
          </button>
          {!official && (
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm"
              aria-label={t("Delete {name}", { name: title })}
              onClick={() => setDoomed(profile)}
            >
              <PixelIcon name="trash" size={9} />
            </button>
          )}
          <button
            type="button"
            className="focus-ring ml-auto flex items-center gap-1 text-[0.66rem] text-cream-300/75 hover:text-cream-100"
            aria-pressed={preferences.defaultProfileId === profile.id}
            aria-label={t("Use {name} for new custom games", { name: title })}
            title={t("The default profile is preselected for new custom games.")}
            onClick={() => setDefault(profile.id)}
          >
            <PixelIcon
              name="star"
              size={10}
              className={preferences.defaultProfileId === profile.id ? "text-ember-400" : "text-cream-300/35"}
            />
            {preferences.defaultProfileId === profile.id ? t("Default") : t("Set default")}
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <CurrentProfile />
      <section aria-label={t("Your profiles")}>
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <h3 className="font-pixel text-[0.95rem] font-bold text-ember-300">{t("Your profiles")}</h3>
          <span className="text-[0.68rem] text-cream-300/65">{t("{count} of {max}", { count: own.length, max: MAX_PROFILES })}</span>
          <FileButton
            className="pixel-btn pixel-btn-sm ml-auto"
            onError={(message) => notify(t("Import failed"), message, "error")}
            onText={(text) =>
              guard(() => {
                if (!report(importText(text), t("Import failed"))) return;
                const { draft: imported, readIssues } = useConfigStore.getState();
                notify(
                  t("Profile imported"),
                  readIssues.length > 0
                    ? t("{name}: {count} entries were repaired. See Validation.", { name: imported.name, count: readIssues.length })
                    : imported.name,
                  readIssues.length > 0 ? "info" : "success",
                  "save",
                );
              })
            }
          >
            {t("Import a profile")}
          </FileButton>
        </div>
        {own.length === 0 ? (
          <p className="pixel-inset px-3 py-4 text-[0.76rem] leading-snug text-cream-300/75">
            {t("You have no profiles of your own yet. Open a preset and change something, or duplicate one.")}
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">{own.map(card)}</ul>
        )}
      </section>
      <section aria-label={t("Official presets")}>
        <h3 className="mb-1.5 font-pixel text-[0.95rem] font-bold text-ember-300">{t("Official presets")}</h3>
        <ul className="grid gap-2 sm:grid-cols-2">{profiles.filter((profile) => profile.kind === "official").map(card)}</ul>
      </section>
      <ConfirmDialog
        open={doomed !== null}
        title={t("Delete this profile?")}
        message={t("{name} and its previous versions will be removed. Games already started with it keep working.", {
          name: doomed ? profileTitle(doomed) : "",
        })}
        confirmLabel={t("Delete")}
        tone="danger"
        icon="trash"
        onCancel={() => setDoomed(null)}
        onConfirm={() => {
          if (doomed) remove(doomed.id);
          setDoomed(null);
        }}
      />
    </div>
  );
}
