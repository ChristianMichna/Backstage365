/**
 * A plan derived from an existing record: the record becomes a card with its values as fixed values, and every lookup it
 * has becomes a card for the record it points to: a card for an existing record (found by its name, so the first record
 * with that name is used) or, when asked, a copy of that record. The result is the short plan form an AI hands in, so the
 * same reader completes and checks it. The lookups of copied parents are left out.
 */
import { canFindBy, editableKind, prefixColumn } from "../plan";
import type { ColumnInfo, LookupInfo, TableDetail } from "../metadata";
import type { DataverseClient } from "../ports";
import { recordsUrl } from "../run";

export interface DeriveRequest {
    table: string;
    /** The id of the record. */
    id: string;
    /** Copy the records the lookups point to instead of pointing the plan at them. */
    copyParents: boolean;
}

/** The plan in the short form of `readAgentPlan`. */
interface DerivedPlan {
    nodes: Array<Record<string, unknown>>;
    edges: Array<{ from: string; to: string; column: string }>;
}

/** The plan with a name for it; null when the record is gone. */
export type DeriveResult = { name: string; plan: DerivedPlan } | null;

type Row = Record<string, unknown>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HALF_DAY_MS = 12 * 3_600_000;

/** The columns whose values are copied: the ones a card can set. */
const copiedColumns = (detail: TableDetail): ColumnInfo[] => detail.columns.filter((c) => editableKind(c) !== null);

/**
 * A date as a card takes it: the day, or the minute in UTC. A day that Dataverse keeps as midnight in the time zone of the user
 * comes in UTC, up to half a day before or after midnight, so the nearest midnight tells the day (not for the few zones 13 and 14 hours ahead).
 */
function dateValue(value: string, dateOnly: boolean): string {
    if (!dateOnly) return value.slice(0, 16);
    return value.length === 10 ? value : new Date(Date.parse(value) + HALF_DAY_MS).toISOString().slice(0, 10);
}

/** The values of a record as the fixed values of a card; empty values are left out. */
function fieldsOf(row: Row, columns: readonly ColumnInfo[]): Record<string, unknown> {
    return Object.fromEntries(
        columns.flatMap((c) => {
            const value = row[c.logicalName];
            if (value === null || value === undefined) return [];
            return [[c.logicalName, c.type === "datetime" && typeof value === "string" ? dateValue(value, c.dateOnly) : value] as const];
        }),
    );
}

/** The status of a record when it is not the one a new record starts with (the first reason of the first state). */
function statusOf(row: Row, detail: TableDetail): { state: number; reason: number } | null {
    const status = detail.columns.find((c) => c.type === "status");
    if (status?.type !== "status" || !detail.columns.some((c) => c.type === "state")) return null;
    const [state, reason] = [row.statecode, row.statuscode];
    const initial = status.options.find((o) => o.state === 0)?.value;
    return typeof state === "number" && typeof reason === "number" && (state !== 0 || reason !== initial) ? { state, reason } : null;
}

/** The lookups a card can bind: the ones that can be written on create (not the user who created the record, its business unit …). */
function bindableLookups(detail: TableDetail): LookupInfo[] {
    return detail.lookups.filter((l) => l.isValidForCreate);
}

export async function derivePlanFromRecord(
    client: DataverseClient,
    loadDetail: (table: string) => Promise<TableDetail>,
    request: DeriveRequest,
): Promise<DeriveResult> {
    const read = async (detail: TableDetail, id: string, columns: readonly string[]): Promise<Row | undefined> => {
        const { entitySetName, primaryIdColumn } = detail.table;
        const url = recordsUrl(entitySetName, [...new Set([primaryIdColumn, ...columns])], primaryIdColumn, id, 1);
        return ((await client.getJson(url)) as { value?: Row[] }).value?.[0];
    };

    const detail = await loadDetail(request.table);
    const lookups = bindableLookups(detail);
    const rootColumns = copiedColumns(detail);
    const nameColumn = detail.columns.find((c) => c.isPrimaryName)?.logicalName;
    const row = await read(detail, request.id, [
        ...(nameColumn ? [nameColumn] : []),
        ...rootColumns.map((c) => c.logicalName),
        ...detail.columns.filter((c) => c.type === "state" || c.type === "status").map((c) => c.logicalName),
        ...lookups.map((l) => `_${l.column}_value`),
    ]);
    if (!row) return null;

    const status = statusOf(row, detail);
    const plan: DerivedPlan = {
        nodes: [{ id: "n1", table: request.table, count: 1, fields: fieldsOf(row, rootColumns), ...(status ? { status } : {}) }],
        edges: [],
    };

    /** The card made for the record a lookup points to, or null when no target table has it. */
    async function parentCard(lookup: LookupInfo, id: string): Promise<{ key: string; node: Record<string, unknown> } | null> {
        for (const target of lookup.targets) {
            const targetDetail = await loadDetail(target.table);
            const nameColumn = targetDetail.columns.find((c) => c.isPrimaryName && canFindBy(c))?.logicalName ?? prefixColumn(targetDetail);
            const copied = request.copyParents ? copiedColumns(targetDetail) : [];
            const parent = await read(targetDetail, id, [...(nameColumn ? [nameColumn] : []), ...copied.map((c) => c.logicalName)]);
            if (!parent) continue;
            const key = `${target.table}|${id}`;
            if (request.copyParents) return { key, node: { table: target.table, count: 1, fields: fieldsOf(parent, copied) } };
            const name = nameColumn ? parent[nameColumn] : undefined;
            return typeof name === "string" && nameColumn ? { key, node: { table: target.table, existing: { column: nameColumn, value: name } } } : null;
        }
        return null;
    }

    /** The cards made so far, by table and record, so a record two lookups share becomes one card. */
    const cards = new Map<string, string>();
    for (const lookup of lookups) {
        const id = row[`_${lookup.column}_value`];
        if (typeof id !== "string" || !GUID.test(id)) continue;
        const parent = await parentCard(lookup, id);
        if (!parent) continue;
        let nodeId = cards.get(parent.key);
        if (!nodeId) {
            nodeId = `n${String(plan.nodes.length + 1)}`;
            cards.set(parent.key, nodeId);
            plan.nodes.push({ id: nodeId, ...parent.node });
        }
        plan.edges.push({ from: "n1", to: nodeId, column: lookup.column });
    }
    const name = nameColumn ? row[nameColumn] : undefined;
    return { name: typeof name === "string" ? `${detail.table.displayName}: ${name}` : detail.table.displayName, plan };
}
