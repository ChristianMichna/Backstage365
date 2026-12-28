import { useStore } from "zustand";
import { leftOfRun, type CleanupStore } from "../app/cleanupStore";
import type { RunStore } from "../app/runStore";
import type { EnvironmentInfo } from "../core/ports";
import { environmentKey } from "../core/boundEnvironment";
import { leftOfCard, loggedTables, mayHoldUnknown, type DeleteSteps, type RunLogEntry } from "../core/run";
import type { CleanupQuestion } from "./components/ConfirmCleanup";
import type { Messages } from "./i18n/en";

export interface RunLeft {
    /** The records to delete, or null when the tool does not know the id of every one: then only a bulk-delete job finds them. */
    records: DeleteSteps | null;
    /** 0 when only records may be left that the tool does not know. */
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
        const here = environment && entry.environment && environmentKey(entry.environment.url) === environmentKey(environment.url);
        if (entry.runId !== state.runId && !here) return null;
        const records = leftOfRun(entry, state, gone);
        const count = records ? records.flat().length : entry.cards.reduce((sum, c) => sum + leftOfCard(c), 0);
        if (count > 0) return { records, count };
        return mayHoldUnknown(entry) ? { records: null, count: 0 } : null;
    };
    return { leftOf, busy: deleting || state.status === "running" };
}

/** What the user confirms before the records of a run go. */
export const deletionQuestion = (m: Messages["cleanup"], entry: RunLogEntry, records: DeleteSteps, onConfirm: () => void): CleanupQuestion => ({
    title: m.deleteTitle,
    body: m.deleteBody(entry.runId, records.flat().length),
    notes: [
        ...(records.flat().some((r) => r.table === "businessunit") ? [m.businessUnits] : []),
        ...(loggedTables(entry).includes("invoice") ? [m.invoices] : []),
    ],
    confirm: m.deleteConfirm,
    onConfirm,
});
