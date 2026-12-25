import { t } from "../../i18n";
import { summarizeSave } from "../../services/saveService";
import { useAccountStore } from "../../stores/accountStore";
import { Modal } from "../ui/Modal";
import { AccountProblemNote } from "./AccountProblemNote";
import { SaveCard } from "./SaveCard";

/** Asks which restaurant an account goes on with when two devices do not agree. */
export function SaveChoiceModal() {
  const choice = useAccountStore((state) => state.choice);
  const username = useAccountStore((state) => state.username);
  const busy = useAccountStore((state) => state.busy);
  const problem = useAccountStore((state) => state.problem);
  const { keep, decideLater } = useAccountStore.getState();
  return (
    <Modal
      open={choice !== null}
      title={t("Which Restaurant Do You Want to Keep?")}
      subtitle={t("“{name}” was also used on another device, and the two do not match.", { name: username ?? "" })}
      icon="save"
      accent="#6cc7c3"
      dismissible={!busy}
      onClose={decideLater}
      footer={
        <button type="button" className="pixel-btn pixel-btn-ghost" disabled={busy} onClick={decideLater}>
          {t("Decide later")}
        </button>
      }
    >
      {choice && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <SaveCard
              label={t("This device")}
              summary={summarizeSave(choice.here)}
              action={t("Keep this one")}
              disabled={busy}
              onSelect={() => void keep("here")}
            />
            <SaveCard
              label={t("Your account")}
              summary={summarizeSave(choice.account.envelope)}
              action={t("Keep this one")}
              disabled={busy}
              onSelect={() => void keep("account")}
            />
          </div>
          <AccountProblemNote problem={problem} />
          <p className="mt-3 text-[0.72rem] leading-relaxed text-cream-200/75">
            {t("The other one stays in your account as a backup. You find it under “Load Game”. Until you decide, your progress is only saved on this device.")}
          </p>
        </>
      )}
    </Modal>
  );
}
