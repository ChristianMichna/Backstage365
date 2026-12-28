import type { ReactNode } from "react";
import { useStore } from "zustand";
import type { CleanupStore } from "../../app/cleanupStore";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

/** How many refused records are listed. */
const MAX_REFUSED = 20;

/** Something Dataverse or the ToolBox did not do. `role` is left out where the region around it already speaks. */
export const Refusal = ({ role, children }: { role?: "alert"; children: ReactNode }) => (
    <p role={role} className="cleanup-refusal">
        <Icon name="alert" size={14} />
        <span>{children}</span>
    </p>
);

/** How the deletion of a run is going, or how it ended; with `runId` only when it is about this run. */
export function DeletionStatus({ cleanup, runId, tableName }: { cleanup: CleanupStore; runId?: string; tableName: (table: string) => string }) {
    const m = useMessages().cleanup;
    const deleting = useStore(cleanup, (s) => s.deleting);
    if (deleting.status === "idle" || (runId !== undefined && deleting.runId !== runId)) return null;
    if (deleting.status === "failed") return <Refusal role="alert">{deleting.error}</Refusal>;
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
    const outcome = [
        ...(result.aborted ? [m.deleteAborted(left)] : []),
        m.deleted(deleting.runId, result.deleted, result.failed.length),
        ...(result.missing > 0 ? [m.alreadyGone(result.missing)] : []),
        ...(left === 0 && result.deleted > 0 ? [m.deleteConfirmed] : []),
    ].join(" ");
    return (
        <>
            {result.failed.length > 0 ? <Refusal>{outcome}</Refusal> : <p>{outcome}</p>}
            {refusal && <Refusal role="alert">{refusal}</Refusal>}
            {result.failed.length > 0 && (
                <ul>
                    {result.failed.slice(0, MAX_REFUSED).map((f) => (
                        <li key={f.id}>
                            {tableName(f.table)} <code>{f.id}</code>: {f.message}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
