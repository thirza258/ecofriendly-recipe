import { useMemo, useState } from "react";
import { CLASSIC_PRESET_ID } from "../../domain/configuration/configPresets";
import { hasErrors, validateSnapshot } from "../../domain/configuration/configValidation";
import { listProfiles, loadProfile } from "../../services/configService";
import { t } from "../../i18n";
import { LabWorkspace, type LabProfile } from "./LabWorkspace";

/** The laboratory in the Creative Kitchen: any saved set of rules can be tasted. */
export function LaboratoryPanel() {
  const [profiles] = useState(listProfiles);
  const [chosen, setChosen] = useState(CLASSIC_PRESET_ID);
  const profile = useMemo<LabProfile | null>(() => {
    const result = loadProfile(chosen);
    if (!result.ok || hasErrors(validateSnapshot(result.profile.ruleset))) return null;
    const { id, name, kind, ruleset } = result.profile;
    return { id, name: kind === "official" ? t(name) : name, snapshot: ruleset };
  }, [chosen]);

  return (
    <div className="custom-scroll min-h-0 flex-1 overflow-y-auto p-2">
      <label className="mb-2.5 flex flex-wrap items-center gap-2 text-[0.74rem] text-cream-200/85">
        {t("Rules")}
        <select className="pixel-select w-56 max-w-full" value={chosen} onChange={(event) => setChosen(event.target.value)}>
          {profiles.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.kind === "official" ? t(entry.name) : entry.name}
            </option>
          ))}
        </select>
        <span className="text-[0.68rem] text-cream-300/70">{t("Nothing here changes a profile or a saved game.")}</span>
      </label>
      {profile ? (
        <LabWorkspace profile={profile} wide />
      ) : (
        <p className="pixel-inset px-3 py-6 text-center text-[0.76rem] text-cream-300/80">
          {t("These rules contain errors. Open them in the Configuration Studio to fix them.")}
        </p>
      )}
    </div>
  );
}
