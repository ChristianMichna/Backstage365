import type { CleanupStore } from "../../src/app/cleanupStore";
import type { RunStore } from "../../src/app/runStore";
import { createdRecordsOf } from "../../src/core/run";

/** Deletes what the last run of the session left, as the window does it after the user confirmed. */
export async function deleteLastRun(cleanup: CleanupStore, run: RunStore): Promise<void> {
    const { ran, records, failures, runId } = run.getState();
    if (!ran || !runId) throw new Error("no run");
    const gone = cleanup.getState().gone[runId] ?? [];
    const left = createdRecordsOf(ran.scenario, records, failures).map((step) => step.filter((r) => !gone.includes(r.id)));
    await cleanup.getState().deleteRun(runId, left);
}
