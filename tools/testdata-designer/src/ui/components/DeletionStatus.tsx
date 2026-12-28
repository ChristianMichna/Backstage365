import { useStore } from "zustand";
import type { CleanupStore } from "../../app/cleanupStore";
import { useMessages } from "../i18n/useMessages";

/** How many refused records are listed. */
const MAX_REFUSED = 20;

/** How the deletion of a run is going, or how it ended; with `runId` only when it is about this run. */
export function DeletionStatus({ cleanup, runId, tableName }: { cleanup: CleanupStore; runId?: string; tableName: (table: string) => string }) {
    const m = useMessages().cleanup;
    const deleting = useStore(cleanup, (s) => s.deleting);
    if (deleting.status === "idle" || (runId !== undefined && deleting.runId !== runId)) return null;
    if (deleting.status === "failed") return <p role="alert">{deleting.error}</p>;
    if (deleting.status === "running")
        return (
            <p>
                {m.deleting(deleting.gone + deleting.failed, deleting.total)}{" "}
                <button type="button" className="btn" onClick={() => cleanup.getState().abortDelete()}>
                    {m.abortDelete}
                </button>
            </p>
        );
    const { result, total, refusal } = deleting;
    const left = total - result.deletedIds.length;
    return (
        <>
            <p>
                {result.aborted && `${m.deleteAborted(left)} `}
                {m.deleted(deleting.runId, result.deleted, result.failed.length)}
                {result.missing > 0 && ` ${m.alreadyGone(result.missing)}`}
                {left === 0 && result.deleted > 0 && ` ${m.deleteConfirmed}`}
            </p>
            {refusal && <p role="alert">{refusal}</p>}
            {result.failed.length > 0 && (
                <ul>
                    {result.failed.slice(0, MAX_REFUSED).map((f) => (
                        <li key={f.id}>{m.deleteFailedItem(`${tableName(f.table)} ${f.id}`, f.message)}</li>
                    ))}
                </ul>
            )}
        </>
    );
}
