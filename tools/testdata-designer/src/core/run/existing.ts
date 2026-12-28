/**
 * Cards for existing records: before a run creates anything, each of them is looked up in the
 * environment by its column and value. The query is built here so the fake, PPTB and a live
 * environment answer the same URL (the contract suite checks that).
 */
import type { TableDetail } from "../metadata";
import type { ExistingRecord, PlanNode, Scenario } from "../plan";
import type { DataverseClient } from "../ports";

/** Why no record was found for a card. */
export interface UnresolvedRecord {
    nodeId: string;
    message: string;
    /** True when the environment was asked and has no such record; otherwise asking failed, and only the message says why. */
    notFound: boolean;
}

/** An OData literal: text in single quotes with quotes doubled and special characters encoded, others as they are. */
function literal(value: string | number | boolean): string {
    return typeof value === "string" ? `'${encodeURIComponent(value.replaceAll("'", "''"))}'` : String(value);
}

/** Which records of a table test data can use, for tables where Dataverse assigns nothing to some. An access team (type 1) belongs to one record and owns none. */
const USABLE: Readonly<Record<string, { condition: string; leftOut: string }>> = {
    businessunit: { condition: "isdisabled eq false", leftOut: "Disabled business units" },
    systemuser: { condition: "isdisabled eq false", leftOut: "Disabled users" },
    team: { condition: "teamtype ne 1", leftOut: "Access teams" },
};

/** A condition, narrowed to the records of the table that test data can use. */
const usable = (table: string, condition: string): string => [condition, USABLE[table]?.condition ?? []].flat().join(" and ");

/** The query for the first `limit` records a card for an existing record can stand for; answers { value: [{ <id column>: id }] }. */
export function existingRecordUrl(table: TableDetail["table"], column: string, value: string | number | boolean, limit = 1): string {
    return `${table.entitySetName}?$select=${table.primaryIdColumn}&$filter=${usable(table.logicalName, `${column} eq ${literal(value)}`)}&$top=${String(limit)}`;
}

/** The query for the first `limit` records of a table whose `column` equals `value`, with the columns named in `select`. */
export function recordsUrl(entitySet: string, select: readonly string[], column: string, value: string | number | boolean, limit: number): string {
    return `${entitySet}?$select=${select.join(",")}&$filter=${column} eq ${literal(value)}&$top=${String(limit)}`;
}

/** The ids of the first records that match: one, or the pool's size. */
async function find(client: DataverseClient, detail: TableDetail, existing: ExistingRecord): Promise<string[]> {
    if (existing.column === null || existing.value === null) throw new Error(`The card for ${detail.table.logicalName} does not say which record it means.`);
    const idColumn = detail.table.primaryIdColumn;
    const url = existingRecordUrl(detail.table, existing.column, existing.value, existing.pool?.size ?? 1);
    const answer = (await client.getJson(url)) as { value?: Array<Record<string, unknown>> };
    return (answer.value ?? []).flatMap((row) => (typeof row[idColumn] === "string" ? [row[idColumn]] : []));
}

/** The cards for existing records that something points to, by a lookup, a many-to-many link or a party list; the others are not looked up. */
export function existingCardsInUse(scenario: Scenario): PlanNode[] {
    const used = new Set([
        ...scenario.edges.map((e) => e.to),
        ...(scenario.associations ?? []).flatMap((a) => [a.from, a.to]),
        ...(scenario.parties ?? []).map((p) => p.to),
    ]);
    return scenario.nodes.filter((n) => n.existing && used.has(n.id));
}

/**
 * The ids of the existing records each card in `scenario` stands for, by node id (one, or the records of a pool), for the cards that
 * something points to or links to. A card whose record is missing, or whose lookup fails, is reported instead.
 */
export async function resolveExistingRecords(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    client: DataverseClient | undefined,
): Promise<{ ids: Map<string, string[]>; unresolved: UnresolvedRecord[] }> {
    const ids = new Map<string, string[]>();
    const unresolved: UnresolvedRecord[] = [];
    for (const node of existingCardsInUse(scenario)) {
        const detail = tables[node.table];
        if (!node.existing || !detail) continue;
        try {
            if (!client) throw new Error("There is no connection to look the record up.");
            const found = await find(client, detail, node.existing);
            if (found.length > 0) ids.set(node.id, found);
            else {
                const missing = `No ${node.table} record with ${String(node.existing.column)} = ${String(node.existing.value)} found.`;
                const leftOut = USABLE[node.table]?.leftOut;
                unresolved.push({ nodeId: node.id, message: leftOut ? `${missing} ${leftOut} are left out.` : missing, notFound: true });
            }
        } catch (error) {
            unresolved.push({ nodeId: node.id, message: error instanceof Error ? error.message : String(error), notFound: false });
        }
    }
    return { ids, unresolved };
}

/** The most records asked for at once; the user types to see others. */
export const MAX_FOUND_VALUES = 50;

/** Values to choose an existing record from. */
export interface FoundValues {
    values: string[];
    /** True when there can be records that were not asked for. */
    more: boolean;
}

/** The condition for the records whose text column contains `text`; without a text the ones that have a value there. */
export const contains = (column: string, text: string): string => (text === "" ? `${column} ne null` : `contains(${column},${literal(text)})`);

/** The query for the values the records of a table have in a text column, in order; with `text` only the ones that contain it. */
function foundValuesUrl({ logicalName, entitySetName }: TableDetail["table"], column: string, text: string): string {
    const filter = usable(logicalName, contains(column, text));
    return `${entitySetName}?$select=${column}&$filter=${filter}&$orderby=${column}&$top=${String(MAX_FOUND_VALUES)}`;
}

/** The different values the usable records of a table have in a text column. */
export async function findValues(client: DataverseClient, table: TableDetail["table"], column: string, text: string): Promise<FoundValues> {
    const answer = (await client.getJson(foundValuesUrl(table, column, text))) as { value?: Array<Record<string, unknown>> };
    const rows = answer.value ?? [];
    return {
        values: [...new Set(rows.flatMap((row) => (typeof row[column] === "string" ? [row[column]] : [])))],
        more: rows.length === MAX_FOUND_VALUES,
    };
}
