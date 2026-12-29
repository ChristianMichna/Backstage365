/**
 * Single records of a card that differ from what the card says: values of their own, or another status. They are kept by the number of
 * the record. A number the card does not reach at the moment is kept too and counts again once it does.
 */
import type { ColumnInfo, TableDetail } from "../metadata";
import { fitsColumn, maxLengthOf, statusChoices } from "./fields";
import { prefixColumn, PREFIX_LENGTH } from "./identifier";
import type { CommandResult, FixedValue, PlanNode, RecordChange, Scenario, TargetStatus } from "./model";

/** The changed records among the first `total` of a card, in order. */
export function changedRecords(node: PlanNode, total: number): Array<{ number: number; change: RecordChange }> {
    return Object.entries(node.records ?? {})
        .map(([number, change]) => ({ number: Number(number), change }))
        .filter(({ number }) => number <= total)
        .sort((a, b) => a.number - b.number);
}

/** The status record `number` of a card ends in; null keeps the one Dataverse gives a new record. */
export function statusOf(node: PlanNode, number: number): TargetStatus | null {
    const own = node.records?.[number];
    return own?.status ?? node.status;
}

/** A status as one text, to look it up by. */
export const statusKey = (status: TargetStatus) => `${String(status.state)}|${String(status.reason)}`;

/** How many of the first `total` records of a card end in which status, those that keep the one of a new record left out. */
export function statusCounts(node: PlanNode, total: number): Array<{ status: TargetStatus; numbers: number[] }> {
    const byStatus = new Map<string, { status: TargetStatus; numbers: number[] }>();
    if (!node.status && !node.records) return [];
    for (let number = 1; number <= total; number++) {
        const status = statusOf(node, number);
        if (!status) continue;
        const key = statusKey(status);
        const entry = byStatus.get(key) ?? { status, numbers: [] };
        entry.numbers.push(number);
        byStatus.set(key, entry);
    }
    return [...byStatus.values()];
}

/** True when some record of the card can end in a status that `matches`. */
export const someStatus = (node: PlanNode, matches: (status: TargetStatus) => boolean): boolean =>
    [node.status, ...Object.values(node.records ?? {}).map((r) => r.status ?? null)].some((s) => s !== null && matches(s));

/** True when some of the first `total` records of the card have a status of their own. */
export const hasOwnStatuses = (node: PlanNode, total: number): boolean => changedRecords(node, total).some(({ change }) => change.status !== undefined);

/** True when the column of a record can be given the value; the column that carries the run prefix also needs room for it. */
export function fitsRecord(detail: TableDetail, column: ColumnInfo, value: FixedValue): boolean {
    const max = maxLengthOf(column);
    const reserved = column.logicalName === prefixColumn(detail) ? PREFIX_LENGTH : 0;
    return fitsColumn(column, { kind: "fixed", value }) && (max === null || String(value).length + reserved <= max);
}

const without = <T>(record: Readonly<Record<string, T>> | undefined, key: string): Record<string, T> =>
    Object.fromEntries(Object.entries(record ?? {}).filter(([k]) => k !== key));

/** The card with these changes to its records; what says nothing is left out, and no change at all means the field is absent, like in a file. */
function withRecords(node: PlanNode, records: Readonly<Record<string, RecordChange>>): PlanNode {
    const said = Object.entries(records).flatMap(([number, { fields = {}, status }]) => {
        const change: RecordChange = { ...(Object.keys(fields).length > 0 ? { fields } : {}), ...(status ? { status } : {}) };
        return Object.keys(change).length > 0 ? [[number, change] as const] : [];
    });
    const plain = { ...node };
    delete plain.records;
    return said.length > 0 ? { ...plain, records: Object.fromEntries(said) } : plain;
}

const replaced = (scenario: Scenario, node: PlanNode): Scenario => ({ ...scenario, nodes: scenario.nodes.map((n) => (n.id === node.id ? node : n)) });

function changeable(scenario: Scenario, nodeId: string, number: number): PlanNode | null {
    const node = scenario.nodes.find((n) => n.id === nodeId);
    return node && !node.existing && Number.isInteger(number) && number >= 1 ? node : null;
}

/**
 * Gives one record of a card its own value; null goes back to what the card says. The column is on the card from then on, so that the
 * card shows that records differ and the other records have a value too.
 */
export function setRecordValue(
    scenario: Scenario,
    nodeId: string,
    number: number,
    column: ColumnInfo,
    value: FixedValue | null,
    detail: TableDetail,
): CommandResult {
    const node = changeable(scenario, nodeId, number);
    if (!node) return { ok: false, error: "unknown-node" };
    const old = node.records?.[number] ?? {};
    const name = column.logicalName;
    if (value !== null && !fitsRecord(detail, column, value)) return { ok: false, error: "invalid-value" };
    const fields = value === null ? without(old.fields, name) : { ...old.fields, [name]: value };
    const changed = withRecords(node, { ...node.records, [number]: { ...old, fields } });
    const onCard = value === null || name in node.fields;
    return { ok: true, scenario: replaced(scenario, onCard ? changed : { ...changed, fields: { ...node.fields, [name]: { kind: "generated" } } }) };
}

/** Gives one record of a card its own status; null goes back to the one of the card. */
export function setRecordStatus(scenario: Scenario, nodeId: string, number: number, status: TargetStatus | null, detail: TableDetail): CommandResult {
    const node = changeable(scenario, nodeId, number);
    if (!node) return { ok: false, error: "unknown-node" };
    const old = node.records?.[number] ?? {};
    if (status && !statusChoices(detail.columns).some((c) => c.state === status.state && c.reason === status.reason))
        return { ok: false, error: "invalid-status" };
    return { ok: true, scenario: replaced(scenario, withRecords(node, { ...node.records, [number]: { ...old, status: status ?? undefined } })) };
}

/** The card without the own values its records have for a column. */
export function withoutRecordValues(node: PlanNode, column: string): PlanNode {
    const records = Object.entries(node.records ?? {}).map(([number, change]) => [number, { ...change, fields: without(change.fields, column) }] as const);
    return withRecords(node, Object.fromEntries(records));
}
