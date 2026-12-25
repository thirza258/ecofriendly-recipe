import { t } from "../../i18n";
import type { AccountProblem } from "../../stores/accountStore";

const TEXTS: Record<AccountProblem, string> = {
  invalid: "Use 3 to 20 characters: letters from a to z, digits, - or _.",
  taken: "“{name}” is already taken. If it is yours, sign in. If not, try another name.",
  unknown: "There is no “{name}” yet. Check the spelling, or sign up with this name.",
  limit: "Too many attempts. Please try again later.",
  offline: "The server cannot be reached right now. You can keep playing in this browser.",
  storage: "Browser storage is full. Export or delete old saves and profiles, then try again.",
  damaged: "The cloud save is damaged and could not be repaired.",
  unsaved: "Your latest progress could not be saved to your account, so you are still signed in.",
  code: "That does not look like a valid sync code (UUID).",
  empty: "No cloud save was found for this sync code, or the API is unreachable.",
};

/** Says what went wrong with the account, and what to do about it. */
export function AccountProblemNote({ problem, name = "" }: { problem: AccountProblem | null; name?: string }) {
  return (
    <div role="alert">
      {problem && <p className="mt-2 text-[0.72rem] leading-snug text-tomato-400">{t(TEXTS[problem], { name })}</p>}
    </div>
  );
}
