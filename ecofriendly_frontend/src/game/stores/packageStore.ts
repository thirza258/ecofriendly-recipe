/** Installed content packages, their order, and what is switched on. */
import { create } from "zustand";
import { sortPackages, withPackageEnabled, type ContentPackage, type InstalledPackage } from "../domain/packages";
import type { WriteResult } from "../services/localRecords";
import { deletePackage, listPackages, savePackage, savePackageOrder } from "../services/modService";

interface PackageStore {
  installed: InstalledPackage[];
  refresh: () => void;
  /** Add a package, or replace the installed version in its place. */
  install: (pack: ContentPackage, enabled: boolean) => WriteResult;
  remove: (id: string) => void;
  setEnabled: (id: string, enabled: boolean) => WriteResult;
  move: (id: string, by: -1 | 1) => WriteResult;
  sort: () => WriteResult;
}

export const usePackageStore = create<PackageStore>((set, get) => {
  const reorder = (installed: InstalledPackage[]): WriteResult => {
    const result = savePackageOrder(installed);
    if (result.ok) set({ installed });
    return result;
  };
  return {
    installed: listPackages(),
    refresh: () => set({ installed: listPackages() }),

    install: (pack, enabled) => {
      const { id } = pack.manifest;
      const { installed } = get();
      const present = installed.some((entry) => entry.pack.manifest.id === id);
      const next = present
        ? installed.map((entry) => (entry.pack.manifest.id === id ? { pack, enabled } : entry))
        : [...installed, { pack, enabled }];
      const ready = enabled ? withPackageEnabled(next, id, true) : next;
      const result = savePackage(pack, ready);
      if (result.ok) set({ installed: ready });
      return result;
    },

    remove: (id) => {
      const installed = get().installed.filter((entry) => entry.pack.manifest.id !== id);
      deletePackage(id, installed);
      set({ installed });
    },

    setEnabled: (id, enabled) => reorder(withPackageEnabled(get().installed, id, enabled)),

    move: (id, by) => {
      const installed = [...get().installed];
      const from = installed.findIndex((entry) => entry.pack.manifest.id === id);
      const to = from + by;
      if (from < 0 || to < 0 || to >= installed.length) return { ok: true };
      [installed[from], installed[to]] = [installed[to], installed[from]];
      return reorder(installed);
    },

    sort: () => reorder(sortPackages(get().installed)),
  };
});
