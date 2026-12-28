import { leftOfRun, type CleanupStore } from "../../src/app/cleanupStore";
import type { RunStore } from "../../src/app/runStore";
import { buildRunLogEntry } from "../../src/core/run";

/** Deletes what the last run of the session left, as the window does it after the user confirmed. */
export async function deleteLastRun(cleanup: CleanupStore, run: RunStore): Promise<void> {
    const { ran, records, failures, runId, startedAt, result, error } = run.getState();
    if (!ran || !runId || !startedAt) throw new Error("no run");
    const entry = buildRunLogEntry({ ...ran, runId, at: startedAt, environment: null, created: records, failures, result, error });
    await cleanup.getState().deleteRun(runId, leftOfRun(entry, run.getState(), cleanup.getState().gone) ?? []);
}
