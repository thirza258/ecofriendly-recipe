import { useMemo, useState } from "react";
import { OFFICIAL_SNAPSHOT } from "../../domain/configuration/configDefaults";
import { placeOf } from "../../domain/configuration/configDiff";
import { validateSnapshot } from "../../domain/configuration/configValidation";
import {
  applyPackages,
  contentsOf,
  exportPackage,
  packageConflicts,
  packageProblems,
  parsePackageFile,
  sortPackages,
  usablePackages,
  type InstalledPackage,
  type PackageResult,
} from "../../domain/packages";
import { downloadText } from "../../services/download";
import type { WriteResult } from "../../services/localRecords";
import { MAX_PACKAGES, readPackageFolder } from "../../services/modService";
import { useGameStore } from "../../stores/gameStore";
import { usePackageStore } from "../../stores/packageStore";
import { PixelIcon } from "../../sprites/icons";
import { useTextMemo } from "../../hooks/useTexts";
import { t } from "../../i18n";
import { FileButton } from "../ui/FileButton";
import { FolderButton } from "../ui/FolderButton";
import { ConfirmDialog } from "../ui/Modal";
import { ToggleControl } from "./controls";
import { useEditor } from "./editor";
import { CreatePackageDialog, InstallPackageDialog, PackageContentsList } from "./PackageDialogs";

/** Install, order, and switch content packages, or make one from this profile. */
export function PackagesPanel({ profileName, author }: { profileName: string; author: string }) {
  const { edit, snapshot } = useEditor();
  const installed = usePackageStore((state) => state.installed);
  const { setEnabled, move, remove, sort } = usePackageStore.getState();
  const notify = useGameStore((state) => state.notify);
  const [incoming, setIncoming] = useState<Extract<PackageResult, { ok: true }> | null>(null);
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<InstalledPackage | null>(null);

  const problems = useTextMemo(() => packageProblems(installed), [installed]);
  const conflicts = useTextMemo(() => packageConflicts(usablePackages(installed)), [installed]);
  const errors = useTextMemo(() => {
    const { snapshot: together } = applyPackages(OFFICIAL_SNAPSHOT, usablePackages(installed));
    return validateSnapshot(together)
      .filter((issue) => issue.severity === "error")
      .map((issue) => `${placeOf(issue.path, together.content)}: ${issue.message}`);
  }, [installed]);
  const sortable = useMemo(
    () => problems.size > 0 && sortPackages(installed).some((entry, index) => entry !== installed[index]),
    [problems, installed],
  );
  const failed = (message: string) => notify(t("Import failed"), message, "error");
  const receive = (result: PackageResult) => (result.ok ? setIncoming(result) : failed(result.error));
  const report = (result: WriteResult) => {
    if (!result.ok) notify(t("Could not save the packages"), result.error, "error", "save");
  };

  const row = (entry: InstalledPackage, index: number) => {
    const { manifest } = entry.pack;
    const { id, name } = manifest;
    const found = problems.get(id) ?? [];
    const open = opened === id;
    return (
      <li key={id} className="space-y-1.5 px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleControl value={entry.enabled} label={t("Use {name}", { name })} onChange={(on) => report(setEnabled(id, on))} />
          <div className="min-w-[9rem] flex-1">
            <h4 className="break-words font-pixel text-[0.92rem] font-bold leading-tight text-cream-100">
              {name} <span className="font-body text-[0.68rem] font-normal text-cream-300/75">{manifest.version}</span>
            </h4>
            <p className="text-[0.68rem] text-cream-300/75">
              {[manifest.author, contentsOf(entry.pack).map((part) => `${part.label} ${part.names.length}`).join(", ")].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex flex-none items-center gap-1">
            <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-xs" disabled={index === 0} aria-label={t("Load {name} earlier", { name })} onClick={() => report(move(id, -1))}>
              ▲
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-xs"
              disabled={index === installed.length - 1}
              aria-label={t("Load {name} later", { name })}
              onClick={() => report(move(id, 1))}
            >
              ▼
            </button>
            <button type="button" className="pixel-btn pixel-btn-sm" aria-expanded={open} aria-label={t("Details of {name}", { name })} onClick={() => setOpened(open ? null : id)}>
              {t("Details")}
            </button>
          </div>
        </div>
        {entry.enabled && found.length > 0 && (
          <ul className="space-y-0.5 text-[0.72rem] leading-snug text-tomato-400" role="alert">
            {found.map((message) => (
              <li key={message}>{message}</li>
            ))}
            <li className="text-cream-300/80">{t("New games start without this package until this is solved.")}</li>
          </ul>
        )}
        {open && (
          <div className="pixel-inset space-y-2 px-3 py-2">
            {manifest.description && <p className="whitespace-pre-line text-[0.74rem] leading-snug text-cream-200/90">{manifest.description}</p>}
            <PackageContentsList pack={entry.pack} />
            {manifest.dependencies.length > 0 && (
              <p className="text-[0.72rem] text-cream-300/80">
                {t("Needs: {names}", { names: manifest.dependencies.map((link) => `${link.id} ${link.version}`).join(", ") })}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="pixel-btn pixel-btn-sm"
                title={t("Adds the content to the open profile, where you can edit it.")}
                onClick={() => {
                  edit((rules) => applyPackages(rules, [entry.pack]).snapshot);
                  notify(t("Copied into the profile"), t("{name}: undo brings the old rules back.", { name }), "success", "bag");
                }}
              >
                {t("Copy into this profile")}
              </button>
              <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => downloadText(`${id}-${manifest.version}`, exportPackage(entry.pack))}>
                {t("Export")}
              </button>
              <button type="button" className="pixel-btn pixel-btn-ghost pixel-btn-sm" onClick={() => setDoomed(entry)}>
                {t("Remove")}
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-[0.74rem] leading-snug text-cream-200/80">
        {t("Packages add ingredients, guests, events, and more to new custom games. They contain data only, never programs. Story Mode, running games, and scenarios are not affected.")}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <FileButton onError={failed} onText={(text) => receive(parsePackageFile(text))}>
          {t("Import a file")}
        </FileButton>
        <FolderButton onFiles={(files) => void readPackageFolder(files).then(receive)}>{t("Import a folder")}</FolderButton>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => setCreating(true)}>
          <PixelIcon name="plus" size={8} />
          {t("Create from this profile")}
        </button>
        <span className="ml-auto text-[0.68rem] text-cream-300/70">{t("{count} of {max}", { count: installed.length, max: MAX_PACKAGES })}</span>
      </div>
      {installed.length === 0 ? (
        <p className="pixel-inset px-3 py-5 text-[0.76rem] leading-snug text-cream-300/80">{t("No packages installed.")}</p>
      ) : (
        <section className="pixel-panel-soft" aria-label={t("Installed packages, in load order")}>
          <header className="flex flex-wrap items-center gap-2 border-b border-black/40 px-2.5 py-1.5">
            <h3 className="mr-auto font-pixel text-[0.9rem] font-bold text-ember-300">{t("Installed packages, in load order")}</h3>
            {sortable && (
              <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => report(sort())}>
                {t("Fix the order")}
              </button>
            )}
          </header>
          <ol className="divide-y divide-white/8">{installed.map(row)}</ol>
        </section>
      )}
      {errors.length > 0 && (
        <section className="border border-tomato-500/50 bg-tomato-500/10 px-3 py-2 text-[0.74rem] text-cream-100" role="alert">
          <h3 className="font-bold">{t("New games cannot start with these packages")}</h3>
          <ul className="mt-1 space-y-0.5 leading-snug">
            {errors.slice(0, 8).map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
          <p className="mt-1 text-cream-200/85">{t("Switch off the package, or ask its author for a corrected version.")}</p>
        </section>
      )}
      {conflicts.length > 0 && (
        <section className="border border-ember-400/40 bg-ember-400/8 px-3 py-2 text-[0.74rem] text-cream-200/90" aria-label={t("Overlaps")}>
          <h3 className="font-bold text-ember-300">{t("Overlaps")}</h3>
          <ul className="mt-1 space-y-0.5 leading-snug">
            {conflicts.slice(0, 20).map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </section>
      )}
      {incoming && <InstallPackageDialog result={incoming} onClose={() => setIncoming(null)} />}
      {creating && <CreatePackageDialog rules={snapshot} name={profileName} author={author} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={doomed !== null}
        title={t("Remove this package?")}
        message={t("{name} will be removed from this device. Games already started with it keep its content.", { name: doomed?.pack.manifest.name ?? "" })}
        confirmLabel={t("Remove")}
        tone="danger"
        icon="trash"
        onCancel={() => setDoomed(null)}
        onConfirm={() => {
          if (doomed) remove(doomed.pack.manifest.id);
          setDoomed(null);
        }}
      />
    </div>
  );
}
