import { useMemo, useState } from "react";
import { OFFICIAL_SNAPSHOT } from "../../domain/configuration/configDefaults";
import { placeOf } from "../../domain/configuration/configDiff";
import type { RulesetSnapshot } from "../../domain/configuration/configTypes";
import {
  PACKAGE_LIMITS,
  PACKAGE_TEXT,
  applyPackages,
  checkPackage,
  compareVersions,
  contentsOf,
  exportPackage,
  isPackageId,
  isVersion,
  packageFromRules,
  type ContentPackage,
  type PackageResult,
} from "../../domain/packages";
import { downloadText } from "../../services/download";
import { isFixedScenario, listScenarios } from "../../services/scenarioService";
import { useGameStore } from "../../stores/gameStore";
import { usePackageStore } from "../../stores/packageStore";
import { t } from "../../i18n";
import { Modal } from "../ui/Modal";
import { FormRow, PickList, TextControl, ToggleControl } from "./controls";

const MOST_NAMES = 12;
const MOST_ISSUES = 12;

/** What a package brings along, in words. */
export function PackageContentsList({ pack }: { pack: ContentPackage }) {
  const parts = useMemo(() => contentsOf(pack), [pack]);
  if (parts.length === 0) return <p className="text-[0.74rem] text-cream-300/80">{t("Nothing yet. Change something in the profile first.")}</p>;
  return (
    <dl className="space-y-1.5 text-[0.74rem]">
      {parts.map((part) => (
        <div key={part.label}>
          <dt className="font-bold text-cream-100/90">
            {part.label} ({part.names.length})
          </dt>
          <dd className="leading-snug text-cream-200/80">
            {part.names.slice(0, MOST_NAMES).join(", ")}
            {part.names.length > MOST_NAMES && ` ${t("and {count} more", { count: part.names.length - MOST_NAMES })}`}
            {part.replaces.length > 0 && (
              <span className="block text-ember-300">
                {t("Changes official entries: {names}", { names: part.replaces.slice(0, MOST_NAMES).join(", ") })}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Shows everything about an imported package before it is stored. */
export function InstallPackageDialog({ result, onClose }: { result: Extract<PackageResult, { ok: true }>; onClose: () => void }) {
  const { pack, issues, ignored } = result;
  const { manifest } = pack;
  const installed = usePackageStore((state) => state.installed);
  const install = usePackageStore((state) => state.install);
  const notify = useGameStore((state) => state.notify);
  const present = installed.find((entry) => entry.pack.manifest.id === manifest.id);
  const [enabled, setEnabled] = useState(present?.enabled ?? true);
  const found = useMemo(() => [...issues, ...checkPackage(pack, installed)], [issues, pack, installed]);
  const { content } = useMemo(() => applyPackages(OFFICIAL_SNAPSHOT, [pack]).snapshot, [pack]);
  const change = present ? compareVersions(manifest.version, present.pack.manifest.version) : 0;

  const confirm = () => {
    const stored = install(pack, enabled);
    if (!stored.ok) {
      notify(t("Could not install the package"), stored.error, "error", "save");
      return;
    }
    notify(present ? t("Package updated") : t("Package installed"), `${manifest.name} ${manifest.version}`, "success", "bag");
    onClose();
  };

  return (
    <Modal
      open
      size="md"
      icon="bag"
      title={manifest.name}
      subtitle={[t("Version {version}", { version: manifest.version }), manifest.author].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={confirm}>
            {present ? t("Replace the installed version") : t("Install")}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-[0.76rem] text-cream-200/90">
        {manifest.description && <p className="whitespace-pre-line leading-snug">{manifest.description}</p>}
        {present && (
          <p className="pixel-inset px-3 py-2">
            {change > 0
              ? t("Version {version} is installed. This one is newer.", { version: present.pack.manifest.version })
              : change < 0
                ? t("Version {version} is installed. This one is older.", { version: present.pack.manifest.version })
                : t("This version is already installed.")}{" "}
            {t("Games you started keep the content they have.")}
          </p>
        )}
        {manifest.dependencies.length > 0 && (
          <p>{t("Needs: {names}", { names: manifest.dependencies.map((link) => `${link.id} ${link.version}`).join(", ") })}</p>
        )}
        <PackageContentsList pack={pack} />
        {found.length > 0 && (
          <div className="border border-ember-400/40 bg-ember-400/8 px-3 py-2" role="status">
            <h3 className="font-bold text-ember-300">{t("Things to know")}</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-snug">
              {found.slice(0, MOST_ISSUES).map((issue, index) => (
                <li key={index} className={issue.severity === "error" ? "text-tomato-400" : ""}>
                  {[placeOf(issue.path, content), issue.message].filter(Boolean).join(": ")}
                </li>
              ))}
            </ul>
            {found.length > MOST_ISSUES && <p className="mt-1">{t("And {count} more.", { count: found.length - MOST_ISSUES })}</p>}
          </div>
        )}
        {ignored.length > 0 && (
          <p className="text-[0.7rem] text-cream-300/75">
            {t("Files that are not part of the package format were ignored: {names}", { names: ignored.slice(0, 8).join(", ") })}
          </p>
        )}
        <div className="flex items-center gap-2">
          <ToggleControl value={enabled} label={t("Use it in new custom games")} onChange={setEnabled} />
          {t("Use it in new custom games")}
        </div>
      </div>
    </Modal>
  );
}

const idFrom = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PACKAGE_TEXT.id);

/** Turns what a profile adds to the official game into a file for others. */
export function CreatePackageDialog({ rules, name: startName, author: startAuthor, onClose }: { rules: RulesetSnapshot; name: string; author: string; onClose: () => void }) {
  const installed = usePackageStore((state) => state.installed);
  const notify = useGameStore((state) => state.notify);
  const [scenarios] = useState(() => listScenarios().filter((scenario) => !isFixedScenario(scenario.id)));
  const [name, setName] = useState(startName);
  const [id, setId] = useState(() => idFrom(startName));
  const [version, setVersion] = useState("1.0.0");
  const [author, setAuthor] = useState(startAuthor);
  const [description, setDescription] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [included, setIncluded] = useState<string[]>([]);
  const wrongId = !isPackageId(id);
  const wrongVersion = !isVersion(version);
  const pack = useMemo<ContentPackage>(
    () =>
      packageFromRules(
        rules,
        {
          id,
          name: name.trim(),
          version,
          description: description.trim(),
          author: author.trim(),
          minimumGameVersion: "1.0.0",
          dependencies: installed
            .filter((entry) => needs.includes(entry.pack.manifest.id))
            .map((entry) => ({ id: entry.pack.manifest.id, version: entry.pack.manifest.version })),
          incompatible: [],
        },
        scenarios.filter((scenario) => included.includes(scenario.id)),
      ),
    [rules, id, name, version, description, author, installed, needs, scenarios, included],
  );
  const empty = useMemo(() => contentsOf(pack).length === 0, [pack]);
  const text = (label: string, value: string, max: number, onChange: (value: string) => void, options: { help?: string; wrong?: string } = {}) => (
    <FormRow label={label} help={options.help} issues={options.wrong ? [{ severity: "error", message: options.wrong }] : []}>
      {(describedBy) => <TextControl value={value} max={max} label={label} describedBy={describedBy} onChange={onChange} />}
    </FormRow>
  );

  return (
    <Modal
      open
      size="md"
      icon="bag"
      title={t("Create a content package")}
      subtitle={t("Everything this profile adds to the official game or changes in it, in one file.")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="pixel-btn pixel-btn-ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            disabled={wrongId || wrongVersion || name.trim() === "" || empty}
            onClick={() => {
              downloadText(`${id}-${version}`, exportPackage(pack));
              notify(t("Package created"), t("The file {name} was downloaded.", { name: `${id}-${version}.json` }), "success", "bag");
              onClose();
            }}
          >
            {t("Download package")}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="pixel-panel-soft">
          {text(t("Package name"), name, PACKAGE_TEXT.name, setName)}
          {text(t("Package ID"), id, PACKAGE_TEXT.id, setId, {
            help: t("Permanent. Updates of this package must use the same ID."),
            wrong: wrongId ? t("Use lowercase letters, numbers, dots, and dashes.") : "",
          })}
          {text(t("Version"), version, 14, setVersion, { wrong: wrongVersion ? t("Use three numbers, such as 1.0.0.") : "" })}
          {text(t("Author"), author, PACKAGE_TEXT.author, setAuthor)}
          <FormRow label={t("Description")} stacked>
            {(describedBy) => (
              <TextControl value={description} max={PACKAGE_TEXT.description} multiline label={t("Description")} describedBy={describedBy} onChange={setDescription} />
            )}
          </FormRow>
          {installed.length > 0 && (
            <FormRow label={t("Needs these packages")} stacked>
              {() => (
                <PickList
                  label={t("Needs these packages")}
                  options={installed.map(({ pack: entry }) => ({ value: entry.manifest.id, label: `${entry.manifest.name} ${entry.manifest.version}` }))}
                  value={needs}
                  max={PACKAGE_LIMITS.links}
                  onChange={setNeeds}
                />
              )}
            </FormRow>
          )}
          {scenarios.length > 0 && (
            <FormRow label={t("Include scenarios")} stacked>
              {() => (
                <PickList
                  label={t("Include scenarios")}
                  options={scenarios.map((scenario) => ({ value: scenario.id, label: scenario.name }))}
                  value={included}
                  max={PACKAGE_LIMITS.scenarios}
                  onChange={setIncluded}
                />
              )}
            </FormRow>
          )}
        </div>
        <section className="pixel-inset px-3 py-2" aria-label={t("Contents")}>
          <PackageContentsList pack={pack} />
        </section>
        <p className="text-[0.7rem] leading-snug text-cream-300/75">
          {t("Entries that are only switched off, flavors, upgrades, and settings outside Progression stay in the profile and are not part of a package.")}
        </p>
      </div>
    </Modal>
  );
}
