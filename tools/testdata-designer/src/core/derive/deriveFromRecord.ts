/**
 * A plan derived from an existing record: the record becomes a card with its values as fixed values, and every lookup it
 * has becomes a card for the record it points to: a card for an existing record (found by its name, so the first record
 * with that name is used) or, when asked, a copy of that record. The result is the short plan form an AI hands in, so the
 * same reader completes and checks it. Of the lookups of a copied parent only the required ones are followed: to the copy
 * of that record when there is one, else to the record that is there.
 */
import { canFindBy, editableKind, prefixColumn, withoutRunPrefix } from "../plan";
import { isLookupRequired, ownRecordOf, type ColumnInfo, type LookupInfo, type TableDetail } from "../metadata";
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
/**
 * Tables of which no copy is made, even when asked: users, teams, business units and currencies are how the environment is set
 * up, and a second one of them cannot be created or would stay behind.
 */
const NEVER_COPIED: ReadonlySet<string> = new Set(["systemuser", "team", "businessunit", "transactioncurrency"]);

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

/** The values of a copy of a record: its name without the prefix of an earlier run, because the run of the plan adds its own. */
function copiedValues(row: Row, detail: TableDetail): Record<string, unknown> {
    const fields = fieldsOf(row, copiedColumns(detail));
    const name = prefixColumn(detail);
    const value = name ? fields[name] : undefined;
    return name && typeof value === "string" ? { ...fields, [name]: withoutRunPrefix(value) } : fields;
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

/** The lookups without which a copy cannot be created, but for those the run fills with the user who runs it. */
function neededLookups(detail: TableDetail): LookupInfo[] {
    return bindableLookups(detail).filter((l) => isLookupRequired(l) && !ownRecordOf(l));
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
        nodes: [{ id: "n1", table: request.table, count: 1, fields: copiedValues(row, detail), ...(status ? { status } : {}) }],
        edges: [],
    };

    /**
     * The card for the record a lookup points to, or null when no target table has it. `node` is null for a record that
     * cannot be named, `needs` are the lookups a copy cannot do without.
     */
    async function parentCard(lookup: LookupInfo, id: string, copy: boolean) {
        for (const target of lookup.targets) {
            const targetDetail = await loadDetail(target.table);
            const nameColumn = targetDetail.columns.find((c) => c.isPrimaryName && canFindBy(c))?.logicalName ?? prefixColumn(targetDetail);
            const copies = copy && !NEVER_COPIED.has(target.table);
            const needed = copies ? neededLookups(targetDetail) : [];
            const columns = [...(copies ? copiedColumns(targetDetail).map((c) => c.logicalName) : []), ...needed.map((l) => `_${l.column}_value`)];
            const parent = await read(targetDetail, id, [...(nameColumn ? [nameColumn] : []), ...columns]);
            if (!parent) continue;
            const key = `${target.table}|${id}`;
            const needs = needed.map((l) => ({ lookup: l, id: parent[`_${l.column}_value`] }));
            if (copies) return { key, needs, node: { table: target.table, count: 1, fields: copiedValues(parent, targetDetail) } };
            const name = nameColumn ? parent[nameColumn] : undefined;
            const found = typeof name === "string" && nameColumn ? { table: target.table, existing: { column: nameColumn, value: name } } : null;
            return { key, needs, node: found };
        }
        return null;
    }

    /** The cards made so far, by table and record, so a record two lookups share becomes one card. */
    const cards = new Map<string, string>();
    /** The required lookups of the copies, followed once every record to copy has its card. */
    const open: Array<{ from: string; lookup: LookupInfo; id: unknown }> = [];
    /** True when the lookups lead from the card `from` to the card `to`. */
    const leadsTo = (from: string, to: string): boolean => from === to || plan.edges.some((e) => e.from === from && leadsTo(e.to, to));

    /** Points a lookup of the card `from` at the card of the record with this id, which is made when there is none. */
    async function link(from: string, lookup: LookupInfo, id: unknown, copy: boolean): Promise<void> {
        if (typeof id !== "string" || !GUID.test(id)) return;
        const parent = await parentCard(lookup, id, copy);
        if (!parent) return;
        // Two copies can need each other, which no run can create: one of them then points to the record that is there.
        const shared = cards.get(parent.key);
        const key = shared && leadsTo(shared, from) ? `${parent.key}|there` : parent.key;
        let nodeId = cards.get(key);
        if (!nodeId) {
            if (!parent.node) return;
            const made = `n${String(plan.nodes.length + 1)}`;
            cards.set(key, made);
            plan.nodes.push({ id: made, ...parent.node });
            open.push(...parent.needs.map((need) => ({ from: made, ...need })));
            nodeId = made;
        }
        plan.edges.push({ from, to: nodeId, column: lookup.column });
    }

    for (const lookup of lookups) await link("n1", lookup, row[`_${lookup.column}_value`], request.copyParents);
    for (const { from, lookup, id } of open) await link(from, lookup, id, false);
    const name = nameColumn ? row[nameColumn] : undefined;
    return { name: typeof name === "string" ? `${detail.table.displayName}: ${withoutRunPrefix(name)}` : detail.table.displayName, plan };
}
