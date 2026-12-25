/**
 * State of the flavor laboratory. The dish and the invited guests stay while
 * the player switches screens, so a rule can be changed and tasted again.
 */
import { create } from "zustand";
import { MAX_COMPARED, MAX_EXPERIMENTS, MAX_GUESTS, type Experiment } from "../domain/laboratory";
import type { RecipeItemInput } from "../domain/types";
import type { WriteResult } from "../services/localRecords";
import { loadExperiments, saveExperiments } from "../services/experimentService";

/** Everything an old experiment or a suggestion can put on the bench. */
type BenchState = Pick<ExperimentStore, "recipe" | "guestIds" | "focusId" | "seed">;

interface ExperimentStore {
  recipe: RecipeItemInput[];
  guestIds: string[];
  /** The guest whose result is explained in detail. */
  focusId: string;
  /** Decides the cravings. */
  seed: number;
  experiments: Experiment[];
  /** Experiments picked for comparison. */
  compared: string[];
  /** The bench before the whole dish was replaced, until the next change. */
  previous: BenchState | null;

  setRecipe: (recipe: RecipeItemInput[]) => void;
  /** Put another dish on the bench, or none. `undo` brings the old one back. */
  replaceDish: (recipe: RecipeItemInput[]) => void;
  undo: () => void;
  /** Add one unit, or one more of an ingredient that is already in the dish. */
  addIngredient: (ingredientId: string, limits: { ingredients: number; units: number }) => boolean;
  /** `missing` lists guests that do not exist under the present rules. They give up their place first. */
  toggleGuest: (id: string, missing?: readonly string[]) => void;
  focus: (id: string) => void;
  newCravings: () => void;
  /** `dropped` is the oldest experiment, when it had to make room. */
  record: (experiment: Experiment) => Exclude<WriteResult, { ok: true }> | { ok: true; dropped: Experiment | null };
  remove: (id: string) => void;
  toggleCompared: (id: string) => void;
  /** Put an old experiment back on the bench. */
  repeat: (experiment: Experiment) => void;
}

const benchOf = ({ recipe, guestIds, focusId, seed }: ExperimentStore): BenchState => ({ recipe, guestIds, focusId, seed });

export const useExperimentStore = create<ExperimentStore>((set, get) => ({
  recipe: [],
  guestIds: ["grandma_mabel", "critic_vivienne", "spice_enzo", "traveler_ravi"],
  focusId: "grandma_mabel",
  seed: 1,
  experiments: loadExperiments(),
  compared: [],
  previous: null,

  setRecipe: (recipe) => set({ recipe, previous: null }),
  replaceDish: (recipe) => set({ recipe, previous: benchOf(get()) }),
  undo: () => set({ ...get().previous, previous: null }),

  addIngredient: (ingredientId, limits) => {
    const { recipe } = get();
    const known = recipe.find((item) => item.ingredientId === ingredientId);
    if (known ? known.quantity >= limits.units : recipe.length >= limits.ingredients) return false;
    set({
      recipe: known
        ? recipe.map((item) => (item === known ? { ...item, quantity: item.quantity + 1 } : item))
        : [...recipe, { ingredientId, quantity: 1, freshness: 100 }],
      previous: null,
    });
    return true;
  },

  toggleGuest: (id, missing = []) => {
    const { guestIds, focusId } = get();
    let next = guestIds.includes(id) ? guestIds.filter((guest) => guest !== id) : [...guestIds, id];
    while (next.length > MAX_GUESTS) {
      const extra = next.find((guest) => missing.includes(guest)) ?? next[0];
      next = next.filter((guest) => guest !== extra);
    }
    set({ guestIds: next, focusId: next.includes(focusId) ? focusId : (next[0] ?? "") });
  },

  focus: (focusId) => set({ focusId }),
  newCravings: () => set({ seed: get().seed + 1 }),

  // Both start from the stored list, because another tab may have changed it.
  record: (experiment) => {
    const all = [experiment, ...loadExperiments()];
    const experiments = all.slice(0, MAX_EXPERIMENTS);
    const result = saveExperiments(experiments);
    if (!result.ok) return result;
    set({ experiments, compared: get().compared.filter((id) => experiments.some((entry) => entry.id === id)) });
    return { ok: true, dropped: all[MAX_EXPERIMENTS] ?? null };
  },

  remove: (id) => {
    const experiments = loadExperiments().filter((entry) => entry.id !== id);
    if (saveExperiments(experiments).ok) {
      set({ experiments, compared: get().compared.filter((entry) => entry !== id) });
    }
  },

  toggleCompared: (id) => {
    const { compared } = get();
    set({
      compared: compared.includes(id) ? compared.filter((entry) => entry !== id) : [...compared, id].slice(-MAX_COMPARED),
    });
  },

  repeat: (experiment) => {
    const guestIds = experiment.results.map((result) => result.guestId);
    set({ previous: benchOf(get()), recipe: experiment.recipe, seed: experiment.seed, guestIds, focusId: guestIds[0] ?? "" });
  },
}));
