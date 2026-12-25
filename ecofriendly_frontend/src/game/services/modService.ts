/**
 * Storage for installed content packages: one record per package, and one index
 * with the load order and the switches. The index is written last, so a failed
 * installation leaves everything as it was.
 */
import { t } from "../i18n";
import {
  packageRecord,
  parsePackageFolder,
  readPackage,
  usablePackages,
  type ContentPackage,
  type FolderFile,
  type InstalledPackage,
  type PackageResult,
} from "../domain/packages";
import { flag, listOf, safeId, shape } from "../domain/configuration/readers";
import { IMPORT_LIMITS, isPlainRecord } from "../domain/configuration/safeData";
import { keysWithPrefix, readJson, readText, removeRecord, writeJson, writeText, type WriteResult } from "./localRecords";

const PREFIX = "dinnerbits.package.";
const INDEX_KEY = "dinnerbits.packages.v1";
export const PACKAGE_KEYS = { PREFIX, INDEX_KEY } as const;
export const MAX_PACKAGES = 20;

interface IndexEntry {
  id: string;
  enabled: boolean;
}

const readIndex = listOf(shape<IndexEntry>({ id: safeId, enabled: flag(false) }), MAX_PACKAGES);

/** Installed packages in load order. Damaged ones are left out but stay stored. */
export function listPackages(): InstalledPackage[] {
  const raw = readJson(INDEX_KEY);
  const index = readIndex(isPlainRecord(raw) ? raw.packages : undefined) ?? [];
  const known = new Set(index.map((entry) => entry.id));
  const lost = keysWithPrefix(PREFIX)
    .map((key) => key.slice(PREFIX.length))
    .filter((id) => !known.has(id))
    .sort();
  return [...index, ...lost.map((id) => ({ id, enabled: false }))].flatMap(({ id, enabled }) => {
    const result = readPackage(readJson(PREFIX + id));
    return result.ok && result.pack.manifest.id === id ? [{ pack: result.pack, enabled }] : [];
  });
}

export function savePackageOrder(installed: readonly InstalledPackage[]): WriteResult {
  return writeJson(INDEX_KEY, {
    packages: installed.map(({ pack, enabled }) => ({ id: pack.manifest.id, enabled })),
  });
}

/** Store a package and the new order. On failure the previous state is kept. */
export function savePackage(pack: ContentPackage, installed: readonly InstalledPackage[]): WriteResult {
  if (installed.length > MAX_PACKAGES) {
    return { ok: false, error: t("You can install {count} packages. Remove one first.", { count: MAX_PACKAGES }) };
  }
  const key = PREFIX + pack.manifest.id;
  const previous = readText(key);
  const written = writeJson(key, packageRecord(pack));
  if (!written.ok) return written;
  const ordered = savePackageOrder(installed);
  if (!ordered.ok) {
    if (previous === null) removeRecord(key);
    else writeText(key, previous);
  }
  return ordered;
}

export function deletePackage(id: string, remaining: readonly InstalledPackage[]): void {
  removeRecord(PREFIX + id);
  savePackageOrder(remaining);
}

/** Packages that take part in a new game right now. */
export const activePackages = (): ContentPackage[] => usablePackages(listPackages());

const MAX_FOLDER_FILES = 400;

/** Read a folder chosen by the player. Only JSON files are opened. */
export async function readPackageFolder(files: readonly File[]): Promise<PackageResult> {
  if (files.length > MAX_FOLDER_FILES) return { ok: false, error: t("This folder holds too many files for a package.") };
  const pathOf = (file: File) => file.webkitRelativePath || file.name;
  const readable = files.filter((file) => file.name.toLowerCase().endsWith(".json"));
  if (readable.reduce((sum, file) => sum + file.size, 0) > IMPORT_LIMITS.bytes) {
    return { ok: false, error: t("This file is larger than the 5 MB limit.") };
  }
  try {
    const entries = await Promise.all(readable.map(async (file): Promise<FolderFile> => ({ path: pathOf(file), text: await file.text() })));
    return parsePackageFolder(entries, files.filter((file) => !readable.includes(file)).map(pathOf));
  } catch {
    return { ok: false, error: t("The folder could not be read.") };
  }
}
