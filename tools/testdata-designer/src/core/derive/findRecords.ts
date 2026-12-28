/** The search for the record a plan is made from: the records of a table by a text column, the ones changed last first. */
import type { ColumnInfo, TableDetail } from "../metadata";
import { canFindBy } from "../plan";
import type { DataverseClient } from "../ports";
import { literal } from "../run";

/** The most records listed at once; the user types to see others. */
export const MAX_FOUND_RECORDS = 50;

interface FoundRecord {
    id: string;
    name: string;
    /** The value of the searched column when that is not the name. */
    match: string | null;
    changed: Date | null;
}

export interface FoundRecords {
    records: FoundRecord[];
    /** True when there can be records that were not asked for. */
    more: boolean;
}

/** The text columns records can be searched by, the name first. */
export function searchableColumns(detail: TableDetail): ColumnInfo[] {
    const columns = detail.columns.filter((c) => c.type === "text" && canFindBy(c));
    return [...columns.filter((c) => c.isPrimaryName), ...columns.filter((c) => !c.isPrimaryName)];
}

/** The records whose `column` contains `text`; without a text every record that has a value there. */
export async function findRecords(client: DataverseClient, detail: TableDetail, column: string, text: string): Promise<FoundRecords> {
    const { entitySetName, primaryIdColumn } = detail.table;
    const name = detail.columns.find((c) => c.isPrimaryName)?.logicalName ?? column;
    const changed = detail.columns.some((c) => c.logicalName === "modifiedon") ? "modifiedon" : null;
    const select = [...new Set([primaryIdColumn, name, column, ...(changed ? [changed] : [])])];
    const filter = text === "" ? `${column} ne null` : `contains(${column},${literal(text)})`;
    const order = changed ? `${changed} desc` : column;
    const answer = (await client.getJson(
        `${entitySetName}?$select=${select.join(",")}&$filter=${filter}&$orderby=${order}&$top=${String(MAX_FOUND_RECORDS)}`,
    )) as { value?: Array<Record<string, unknown>> };
    const rows = answer.value ?? [];
    const textOf = (value: unknown) => (typeof value === "string" ? value : null);
    return {
        records: rows.flatMap((row) => {
            const id = textOf(row[primaryIdColumn]);
            const found = textOf(row[column]);
            const time = changed && textOf(row[changed]);
            return id ? [{ id, name: textOf(row[name]) ?? found ?? id, match: column === name ? null : found, changed: time ? new Date(time) : null }] : [];
        }),
        more: rows.length === MAX_FOUND_RECORDS,
    };
}
