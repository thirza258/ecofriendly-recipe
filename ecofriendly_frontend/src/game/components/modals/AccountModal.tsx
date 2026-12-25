import { useState } from "react";
import { t } from "../../i18n";
import { playSfx } from "../../services/audio";
import { normalizeUsername } from "../../services/identity";
import { useAccountStore } from "../../stores/accountStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { Modal } from "../ui/Modal";
import { AccountProblemNote } from "./AccountProblemNote";

const NOTE = "text-[0.72rem] leading-relaxed text-cream-200/75";

function NameForm() {
  const busy = useAccountStore((state) => state.busy);
  const problem = useAccountStore((state) => state.problem);
  const { signIn, signUp, clearProblem, setDialogOpen } = useAccountStore.getState();
  const [text, setText] = useState("");
  /** The name that the problem is about. */
  const [asked, setAsked] = useState("");

  const submit = async (action: (name: string) => Promise<boolean>) => {
    playSfx("click");
    setAsked(normalizeUsername(text));
    if (await action(text)) setDialogOpen(false);
  };
  // The button that helps with the problem stands out.
  const newPlayer = problem === "unknown";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(signIn);
      }}
    >
      <label className="block">
        <span className="micro-label text-cream-300/70">{t("Username")}</span>
        <input
          className="pixel-input mt-1"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (problem) clearProblem();
          }}
          maxLength={20}
          data-autofocus
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      <AccountProblemNote problem={problem} name={asked} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="submit" className={`pixel-btn ${newPlayer ? "" : "pixel-btn-primary"}`} disabled={busy}>
          {t("Sign in")}
        </button>
        <button
          type="button"
          className={`pixel-btn ${newPlayer ? "pixel-btn-primary" : ""}`}
          disabled={busy}
          onClick={() => void submit(signUp)}
        >
          {t("Sign up")}
        </button>
      </div>
      <p className={`mt-3 ${NOTE}`}>
        {t("New here? Think of a username and sign up. The restaurant on this device moves into your account, and you can go on with it on your other devices.")}
      </p>
      <p className={`mt-2 border-l-2 border-ember-400/60 pl-2 ${NOTE}`}>
        {t("Anybody who knows your username can open your restaurant. Better not use your chef name, because the Community Board shows it to everybody.")}
      </p>
    </form>
  );
}

function SignedIn({ username }: { username: string }) {
  const busy = useAccountStore((state) => state.busy);
  const problem = useAccountStore((state) => state.problem);
  const cloudSync = useSettingsStore((state) => state.cloudSync);
  const { signOut, setDialogOpen } = useAccountStore.getState();
  return (
    <div>
      <p className="text-[0.9rem] text-cream-100">{t("You are signed in as “{name}”.", { name: username })}</p>
      <p className={`mt-2 ${NOTE}`}>
        {t("Sign in with this name on another device, and your Story Mode restaurant is there too. Custom games, profiles, and settings stay in this browser.")}
      </p>
      {!cloudSync && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-l-2 border-ember-400/60 pl-2">
          <p className={`min-w-[10rem] flex-1 ${NOTE}`}>
            {t("Cloud sync is off, so your progress is not saved to your account.")}
          </p>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm"
            onClick={() => useSettingsStore.getState().toggleCloudSync()}
          >
            {t("Turn on")}
          </button>
        </div>
      )}
      <AccountProblemNote problem={problem} />
      <button
        type="button"
        className="pixel-btn mt-3 w-full"
        disabled={busy}
        onClick={() => {
          playSfx("click");
          void signOut().then((done) => done && setDialogOpen(false));
        }}
      >
        {busy ? t("Saving…") : t("Sign out")}
      </button>
      <p className={`mt-2 ${NOTE}`}>
        {t("When you sign out, your restaurant leaves this device and stays in your account.")}
      </p>
    </div>
  );
}

/** Sign up, sign in, and sign out with nothing but a username. */
export function AccountModal() {
  const open = useAccountStore((state) => state.dialogOpen);
  const username = useAccountStore((state) => state.username);
  const { setDialogOpen } = useAccountStore.getState();
  return (
    <Modal
      open={open}
      title={username ? t("Your Account") : t("Sign In or Sign Up")}
      subtitle={username ? undefined : t("A username is all you need. No password, no email.")}
      icon="user"
      size="sm"
      accent="#6cc7c3"
      onClose={() => setDialogOpen(false)}
    >
      {username ? <SignedIn username={username} /> : <NameForm />}
    </Modal>
  );
}
