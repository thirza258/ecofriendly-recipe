/** Edits kept for undo. Snapshots share unchanged parts, so they are small. */
const STEPS = 60;
/** Changes to the same setting within this time count as one step. */
const MERGE_WINDOW_MS = 700;

/** Decides which edits become steps of their own. Shared by both editors. */
export function createEditHistory<T>() {
  let lastTag = "";
  let lastEditAt = 0;
  return {
    /** The next edit starts a new step, whatever it changes. */
    split(): void {
      lastTag = "";
    },
    /** The undo stack once `current` is about to be replaced. */
    push(stack: T[], current: T, tag = ""): T[] {
      const now = Date.now();
      const merge = tag !== "" && tag === lastTag && now - lastEditAt < MERGE_WINDOW_MS && stack.length > 0;
      lastTag = tag;
      lastEditAt = now;
      return merge ? stack : [...stack, current].slice(-STEPS);
    },
  };
}
