import { useStore } from "zustand";
import { leftOfRun, type CleanupStore } from "../app/cleanupStore";
import type { RunStore } from "../app/runStore";
import type { EnvironmentInfo } from "../core/ports";
import type { DeleteSteps, RunLogEntry } from "../core/run";
import type { CleanupQuestion } from "./components/ConfirmCleanup";
import type { Messages } from "./i18n/en";

export interface RunLeft {
    /** The records to delete, or null when the log does not know the id of every one: then only a bulk-delete job finds them. */
    records: DeleteSteps | null;
    count: number;
}

/** What each run left behind that can be deleted from this window, and whether deleting has to wait. */
export function useRunDeletion(run: RunStore, cleanup: CleanupStore, environment: EnvironmentInfo | null) {
    const state = useStore(run);
    const gone = useStore(cleanup, (s) => s.gone);
    const deleting = useStore(cleanup, (s) => s.deleting.status === "running");
    /** Null when nothing is left, or when the run wrote to another environment than the one of the window. */
    const leftOf = (entry: RunLogEntry): RunLeft | null => {
        // The window is bound to the environment its own run wrote to, also when nobody could ask for its name then.
        if (entry.runId !== state.runId && entry.environment?.url !== environment?.url) return null;
        if (entry.deleted === "all") return null;
        const records = leftOfRun(entry, state, gone);
        const count = records ? records.flat().length : entry.created;
        return count > 0 ? { records, count } : null;
    };
    return { leftOf, busy: deleting || state.status === "running" };
}

/** What the user confirms before the records of a run go. */
export const deletionQuestion = (m: Messages["cleanup"], entry: RunLogEntry, count: number, onConfirm: () => void): CleanupQuestion => ({
    title: m.deleteTitle,
    body: m.deleteBody(entry.runId, count),
    businessUnits: entry.cards.some((c) => c.table === "businessunit"),
    confirm: m.deleteConfirm,
    onConfirm,
});
