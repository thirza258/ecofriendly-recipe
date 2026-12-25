/** Storage for laboratory experiments. One record holds them all. */
import { MAX_EXPERIMENTS, readExperiments, type Experiment } from "../domain/laboratory";
import { readJson, writeJson, type WriteResult } from "./localRecords";

export const EXPERIMENTS_KEY = "dinnerbits.lab.experiments.v1";

export function loadExperiments(): Experiment[] {
  const raw = readJson(EXPERIMENTS_KEY) as { experiments?: unknown } | null;
  return readExperiments(raw?.experiments);
}

/** Newest first. The oldest ones make room once the list is full. */
export function saveExperiments(experiments: readonly Experiment[]): WriteResult {
  return writeJson(EXPERIMENTS_KEY, { format: "dinnerbits-experiments", experiments: experiments.slice(0, MAX_EXPERIMENTS) });
}
