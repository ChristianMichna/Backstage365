/**
 * The two things the cleanup tab can do beyond showing queries, both only after the user confirmed: delete the records
 * the last run created, and create a Dataverse bulk-delete job that finds records by the run prefix.
 */
import { createStore } from "zustand/vanilla";
import { aroundWriter } from "../core/aroundWriter";
import { abortWhenMoved, movedReason } from "../core/boundEnvironment";
import { messageOf } from "../core/errors";
import type { TableDetail } from "../core/metadata";
import { bulkDeleteAction, cleanupQueries, type Scenario } from "../core/plan";
import type { DataverseClient, DataverseWriter } from "../core/ports";
import { createdRecordsOf, deleteCreatedRecords, disableBusinessUnits, type DeleteResult } from "../core/run";
import type { RunStore } from "./runStore";

type DeletingState =
    | { status: "idle" }
    | { status: "running"; runId: string; total: number; deleted: number; failed: number; gone: readonly string[] }
    | {
          status: "finished";
          runId: string;
          result: DeleteResult;
          gone: readonly string[];
          /** Set when it stopped because the window got another connection. */
          refusal: string | null;
      }
    | { status: "failed"; runId: string; error: string; gone: readonly string[] };

type JobState =
    { status: "idle" } | { status: "creating"; name: string } | { status: "created"; name: string } | { status: "failed"; name: string; error: string };

export interface CleanupState {
    /** Deleting the records of the last run; `gone` holds the ids already deleted for that run. */
    deleting: DeletingState;
    /** The bulk-delete job: created (with its name), refused (with the reason) or not tried yet. */
    job: JobState;
    /** Deletes the records the last run of this session left, children first; what is already gone is not asked for again. */
    deleteLastRun(): Promise<void>;
    abortDelete(): void;
    /** Creates one bulk-delete job for the tables of `scenario`: for one run (runId given) or for every run (null). */
    createBulkDeleteJob(scenario: Scenario, tables: Readonly<Record<string, TableDetail>>, runId: string | null): Promise<void>;
}

export type CleanupStore = ReturnType<typeof createCleanupStore>;

/** The ids deleted so far for this run; a new run starts with none. */
const goneOf = (deleting: DeletingState, runId: string): readonly string[] => (deleting.status !== "idle" && deleting.runId === runId ? deleting.gone : []);

/** `client` tells whether the window still has its connection before anything is deleted, and finds the business units a job needs disabled. */
export function createCleanupStore(writer: DataverseWriter, client: DataverseClient, run: RunStore, now: () => Date = () => new Date()) {
    let controller: AbortController | null = null;

    return createStore<CleanupState>()((set, get) => ({
        deleting: { status: "idle" },
        job: { status: "idle" },
        async deleteLastRun() {
            const { ran, records, failures, status, runId } = run.getState();
            if (get().deleting.status === "running" || status === "running" || !ran || !runId) return;
            const gone = goneOf(get().deleting, runId);
            const remaining = createdRecordsOf(ran.scenario, records, failures).filter((r) => !gone.includes(r.id));
            if (remaining.length === 0) return;
            const before = get().deleting;
            const work = new AbortController();
            controller = work;
            set({ deleting: { status: "running", runId, total: remaining.length, deleted: 0, failed: 0, gone } });
            try {
                // A refusal here has deleted nothing, so the run can still be continued.
                await client.getEnvironment();
                const since = run.getState();
                if (since.status === "running" || since.runId !== runId) {
                    // A run has begun during the check, and it may build on these records.
                    set({ deleting: before });
                    return;
                }
                // The records a run would build on are going away (and a continuation would add records the list above does not know).
                run.getState().recordsDeleted();
                const result = await deleteCreatedRecords(ran.scenario, remaining, aroundWriter(writer, abortWhenMoved(work)), {
                    signal: work.signal,
                    onProgress: (deleted, failed) => set((s) => (s.deleting.status === "running" ? { deleting: { ...s.deleting, deleted, failed } } : s)),
                });
                set({ deleting: { status: "finished", runId, result, gone: [...gone, ...result.deletedIds], refusal: movedReason(work.signal) } });
            } catch (error) {
                set({ deleting: { status: "failed", runId, error: messageOf(error), gone } });
            } finally {
                controller = null;
            }
        },
        abortDelete() {
            controller?.abort();
        },
        async createBulkDeleteJob(scenario, tables, runId) {
            if (get().job.status === "creating") return;
            const name = runId ? `Testdata cleanup ${runId}` : "Testdata cleanup (all runs)";
            set({ job: { status: "creating", name } });
            try {
                const queries = cleanupQueries(scenario, tables, runId);
                await disableBusinessUnits(queries, client, writer);
                await writer.execute(bulkDeleteAction(queries, name, now()));
                set({ job: { status: "created", name } });
            } catch (error) {
                set({ job: { status: "failed", name, error: messageOf(error) } });
            }
        },
    }));
}
