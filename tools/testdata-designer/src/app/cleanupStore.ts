/**
 * The two things the tool can do to clean up, both only after the user confirmed: delete the records
 * a run created, and create a Dataverse bulk-delete job that finds records by the run prefix.
 */
import { createStore } from "zustand/vanilla";
import { aroundWriter } from "../core/aroundWriter";
import { abortWhenMoved, movedReason } from "../core/boundEnvironment";
import { messageOf } from "../core/errors";
import { bulkDeleteAction, type CleanupQuery } from "../core/plan";
import type { DataverseClient, DataverseWriter } from "../core/ports";
import {
    createdRecordsOf,
    deleteCreatedRecords,
    disableBusinessUnits,
    loggedRecords,
    type DeleteResult,
    type DeleteSteps,
    type RunLogEntry,
} from "../core/run";
import type { RunState, RunStore } from "./runStore";

type DeletingState =
    | { status: "idle" }
    | { status: "running"; runId: string; total: number; gone: number; failed: number }
    | {
          status: "finished";
          runId: string;
          total: number;
          result: DeleteResult;
          /** Set when it stopped because the window got another connection. */
          refusal: string | null;
      }
    | { status: "failed"; runId: string; error: string };

type JobState =
    { status: "idle" } | { status: "creating"; name: string } | { status: "created"; name: string } | { status: "failed"; name: string; error: string };

export interface CleanupState {
    /** The deletion under way, or the last one. */
    deleting: DeletingState;
    /** By run: the ids this window has deleted, so that they are not asked for again. */
    gone: Readonly<Record<string, readonly string[]>>;
    /** The bulk-delete job: created (with its name), refused (with the reason) or not tried yet. */
    job: JobState;
    /** Deletes the records of a run (see `leftOfRun`), one step after the other. */
    deleteRun(runId: string, records: DeleteSteps): Promise<void>;
    abortDelete(): void;
    /** Creates one bulk-delete job from the queries of one run, or of every run (null). */
    createBulkDeleteJob(queries: readonly CleanupQuery[], runId: string | null): Promise<void>;
}

export type CleanupStore = ReturnType<typeof createCleanupStore>;

/**
 * What a run left in the environment and nobody has deleted from here, in delete order; null when the ids of some records are unknown, so that only
 * a bulk-delete job finds them. The run of this session knows all of them, the log only the first of each card.
 */
export function leftOfRun(
    entry: RunLogEntry,
    { runId, ran, records, failures }: Pick<RunState, "runId" | "ran" | "records" | "failures">,
    gone: CleanupState["gone"],
): DeleteSteps | null {
    const all = ran && runId === entry.runId ? createdRecordsOf(ran.scenario, records, failures) : loggedRecords(entry);
    const known = new Set([...(entry.gone ?? []), ...(gone[entry.runId] ?? [])]);
    return all && all.map((step) => step.filter((r) => !known.has(r.id)));
}

/** `client` tells whether the window still has its connection before anything is deleted, and finds the business units a job needs disabled. */
export function createCleanupStore(writer: DataverseWriter, client: DataverseClient, run: RunStore, now: () => Date = () => new Date()) {
    let controller: AbortController | null = null;

    return createStore<CleanupState>()((set, get) => ({
        deleting: { status: "idle" },
        gone: {},
        job: { status: "idle" },
        async deleteRun(runId, records) {
            const total = records.flat().length;
            const { status, runId: latest } = run.getState();
            if (get().deleting.status === "running" || status === "running" || total === 0) return;
            const before = get().deleting;
            const work = new AbortController();
            controller = work;
            set({ deleting: { status: "running", runId, total, gone: 0, failed: 0 } });
            try {
                // A refusal here has deleted nothing, so the run can still be continued.
                await client.getEnvironment();
                const since = run.getState();
                if (since.status === "running" || since.runId !== latest) {
                    // A run has begun during the check, and it may build on these records.
                    set({ deleting: before });
                    return;
                }
                // The records a run would build on are going away (and a continuation would add records the list above does not know).
                if (runId === latest) run.getState().recordsDeleted();
                const result = await deleteCreatedRecords(records, aroundWriter(writer, abortWhenMoved(work)), {
                    signal: work.signal,
                    onProgress: (gone, failed) => set((s) => (s.deleting.status === "running" ? { deleting: { ...s.deleting, gone, failed } } : s)),
                });
                set((s) => ({
                    deleting: { status: "finished", runId, total, result, refusal: movedReason(work.signal) },
                    gone: { ...s.gone, [runId]: [...(s.gone[runId] ?? []), ...result.gone.map((r) => r.id)] },
                }));
            } catch (error) {
                set({ deleting: { status: "failed", runId, error: messageOf(error) } });
            } finally {
                controller = null;
            }
        },
        abortDelete() {
            controller?.abort();
        },
        async createBulkDeleteJob(queries, runId) {
            if (get().job.status === "creating") return;
            const name = runId ? `Testdata cleanup ${runId}` : "Testdata cleanup (all runs)";
            set({ job: { status: "creating", name } });
            try {
                await disableBusinessUnits(queries, client, writer);
                await writer.execute(bulkDeleteAction(queries, name, now()));
                set({ job: { status: "created", name } });
            } catch (error) {
                set({ job: { status: "failed", name, error: messageOf(error) } });
            }
        },
    }));
}
