/**
 * Deleting the records a run created, one request per record, for the cleanup the user confirms in the cleanup tab.
 * Records that point to others go first (the later plan levels), so no lookup blocks a delete; what Dataverse refuses
 * is reported and the rest goes on. A record somebody has deleted already counts as gone. Invoices that an order created while it was invoiced are not known to the run:
 * the bulk-delete job finds them by their prefix.
 */
import { messageOf } from "../errors";
import { buildPlan, type CleanupQuery, type Scenario } from "../plan";
import type { DataverseClient, DataverseWriter } from "../ports";
import type { FailureEvent } from "./executeRun";

export interface CreatedRecord {
    nodeId: string;
    table: string;
    id: string;
}

/** Records in the order they are deleted: one step after the other, the records of a step at the same time. */
export type DeleteSteps = ReadonlyArray<readonly CreatedRecord[]>;

export interface DeleteResult {
    deleted: number;
    /** Records that were gone before the tool asked for them. */
    missing: number;
    /** The ids that are gone, so a second delete does not ask for them again. */
    deletedIds: string[];
    failed: Array<CreatedRecord & { message: string }>;
    aborted: boolean;
}

export interface DeleteOptions {
    signal?: AbortSignal;
    /** `gone` counts what was deleted or was not there any more. */
    onProgress?: (gone: number, failed: number) => void;
}

/** Dataverse deletes a business unit only when it is disabled. */
const DISABLED = { isdisabled: true };

/** Requests in flight at once, like the run. */
const PARALLEL_DELETES = 4;

/**
 * The records a run left in the environment, in the order they are deleted: the ones it created, and the ones whose status steps failed
 * afterwards. Table and order come from the plan that ran, never from the plan on the canvas now.
 */
export function createdRecordsOf(scenario: Scenario, created: readonly { nodeId: string; id: string }[], failures: readonly FailureEvent[]): DeleteSteps {
    const left = [...created, ...failures.flatMap((f) => (f.outcome === "failed" && f.id ? [{ nodeId: f.nodeId, id: f.id }] : []))];
    return buildPlan(scenario)
        .reverse()
        .map((level) => level.flatMap(({ nodeId, table }) => left.filter((r) => r.nodeId === nodeId).map(({ id }) => ({ nodeId, table, id }))));
}

/** Dataverse names the record it did not find, so the error of a plug-in about something else is not taken for it. */
const isGone = (record: CreatedRecord, message: string) => /does not exist/i.test(message) && message.toLowerCase().includes(record.id.toLowerCase());

export async function deleteCreatedRecords(steps: DeleteSteps, writer: DataverseWriter, options: DeleteOptions = {}): Promise<DeleteResult> {
    const result: DeleteResult = { deleted: 0, missing: 0, deletedIds: [], failed: [], aborted: false };
    for (const step of steps) {
        const queue = [...step];
        const worker = async () => {
            for (let record = queue.shift(); record; record = queue.shift()) {
                if (options.signal?.aborted) {
                    result.aborted = true;
                    return;
                }
                try {
                    if (record.table === "businessunit") await writer.update(record.table, record.id, DISABLED);
                    await writer.delete(record.table, record.id);
                    result.deleted++;
                    result.deletedIds.push(record.id);
                } catch (error) {
                    const message = messageOf(error);
                    if (isGone(record, message)) {
                        result.missing++;
                        result.deletedIds.push(record.id);
                    } else result.failed.push({ ...record, message });
                }
                options.onProgress?.(result.deletedIds.length, result.failed.length);
            }
        };
        await Promise.all(Array.from({ length: PARALLEL_DELETES }, worker));
        if (result.aborted) break;
    }
    return result;
}

/** Disables the business units that `queries` find, because the bulk-delete job made of them can only delete them then. */
export async function disableBusinessUnits(queries: readonly CleanupQuery[], client: DataverseClient, writer: DataverseWriter): Promise<void> {
    for (const { table, idColumn, column, value } of queries.filter((q) => q.table === "businessunit")) {
        const url = `businessunits?$select=${idColumn}&$filter=startswith(${column},'${value.replace(/%$/, "")}')`;
        const answer = (await client.getJson(url)) as { value?: Array<Record<string, unknown>> };
        for (const row of answer.value ?? []) await writer.update(table, String(row[idColumn]), DISABLED);
    }
}
