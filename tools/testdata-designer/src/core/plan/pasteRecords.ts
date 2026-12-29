/**
 * Rows copied from a spreadsheet, one per record. With the names of the columns in the first row they go where these say; without, they fill
 * the cells from the place they are pasted at to the right and down. An empty cell leaves the record as the card has it. Nothing is
 * dropped in silence: what has no column or record and what cannot be read is part of the result.
 */
import type { ColumnInfo, TableDetail } from "../metadata";
import { readCell, readStatusCell, same } from "./cellText";
import { MAX_COUNT, setCount } from "./commands";
import { editableKind, statusChoices } from "./fields";
import type { PlanNode, RecordChange, Scenario } from "./model";
import { recordTotals } from "./planner";
import { setRecordStatus, setRecordValue } from "./records";
import { multipliersOf } from "./structure";

/** The column of the status in the rows of a card: the reason, which says the status, too. */
export const STATUS_COLUMN = "statuscode";

export interface PastePlace {
    /** The record the first row belongs to. */
    record: number;
    /** The columns from the place to the right, for rows without names; null for one that takes no value here. */
    columns: ReadonlyArray<string | null>;
}

export interface PasteResult {
    scenario: Scenario;
    /** The records that got a value or a status, in their order. */
    records: number[];
    /** Those of them that had another one of their own there. */
    replaced: number[];
    /** The columns something was written to, by logical name (STATUS_COLUMN for the status). */
    columns: string[];
    /** The headings (or, without names, the first values) of columns that take no value here. */
    unknown: string[];
    /** What names a column in a first row that is taken for a record all the same, because most of it does not. */
    notNames: string[];
    /** Cells whose text the column does not take. */
    unread: Array<{ record: number; column: string; text: string }>;
    /** The rows that stand for records. */
    rows: number;
    /** Those of them beyond the records the card can have. */
    left: number;
    /** How many records the card can have: a count of its own can grow. */
    most: number;
}

/** A cell the way a spreadsheet copies it: in quotes when it would else be read as several. */
export const copiedCell = (text: string) => (/[\t\r\n]|^"/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** The cells of a copied range: tabs between columns, line breaks between rows, and quotes around a cell that has one of them inside. */
function readRows(text: string): string[][] {
    const rows: string[][] = [[]];
    const cell = /(?:"((?:[^"]|"")*)"(?=[\t\r\n]|$)|([^\t\r\n]*))(\t|\r\n|\r|\n|$)/gy;
    for (let match = cell.exec(text); match; match = cell.exec(text)) {
        const [, quoted, plain = "", end] = match;
        rows.at(-1)?.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
        if (end === "") break;
        if (end !== "\t") rows.push([]);
    }
    while (rows.length > 0 && rows.at(-1)?.every((c) => c.trim() === "")) rows.pop();
    return rows;
}

const namesColumn = (column: ColumnInfo, heading: string) => same(column.displayName, heading) || same(column.logicalName, heading);

/** The column a heading names, by its display name or logical name; one that is on the card wins where two have the same name. */
function columnNamed(heading: string, node: PlanNode, detail: TableDetail): string | null {
    if (heading.trim() === "") return null;
    const named = (c: ColumnInfo) => namesColumn(c, heading);
    if (
        statusChoices(detail.columns).length > 0 &&
        (same(heading, "status") || detail.columns.some((c) => (c.type === "status" || c.type === "state") && named(c)))
    )
        return STATUS_COLUMN;
    const columns = detail.columns.filter((c) => editableKind(c) !== null && named(c));
    return (columns.find((c) => c.logicalName in node.fields) ?? columns[0])?.logicalName ?? null;
}

/**
 * The columns the first row names; `columns` is null when it is a record like the others. Most of its cells have to name one, and not all of these may
 * be choices of the columns they would go to: "E-Mail" is a column of a contact and a channel of its request.
 */
function headingsOf(
    rows: readonly string[][],
    node: PlanNode,
    detail: TableDetail,
    placed: PastePlace["columns"],
): { columns: Array<string | null> | null; notNames: string[] } {
    const first = rows[0] ?? [];
    if (rows.length < 2) return { columns: null, notNames: [] };
    const columns = first.map((heading) => columnNamed(heading, node, detail));
    const names = columns.flatMap((column, index) => (column === null ? [] : [index]));
    const isChoice = (index: number) => {
        const column = detail.columns.find((c) => c.logicalName === placed[index]);
        const text = first[index] ?? "";
        return placed[index] === STATUS_COLUMN ? readStatusCell(detail.columns, text) !== null : column?.type === "choice" && readCell(column, text) !== null;
    };
    const most = names.length * 2 > first.filter((heading) => heading.trim() !== "").length;
    if (names.every(isChoice)) return { columns: null, notNames: [] };
    return most ? { columns, notNames: [] } : { columns: null, notNames: names.map((index) => (first[index] ?? "").trim()) };
}

/** True for a card whose records are as many as its count says; elsewhere the number has another reason. */
const hasOwnCount = (scenario: Scenario, nodeId: string) => multipliersOf(scenario, nodeId).length === 0 && (scenario.scale ?? 1) === 1;

/** Where rows begin that are to touch no value the user gave a single record; 1 when the card has no record left for them. */
export function firstFreeRecord(scenario: Scenario, nodeId: string): number {
    const total = recordTotals(scenario).get(nodeId) ?? 0;
    const own = Object.keys(scenario.nodes.find((n) => n.id === nodeId)?.records ?? {}).map(Number);
    const free = Math.max(0, ...own.filter((record) => record <= total)) + 1;
    return free <= total || hasOwnCount(scenario, nodeId) ? free : 1;
}

/** The plan with the rows in the records of a card. A card with a count of its own grows to hold them all. */
export function pasteRecords(scenario: Scenario, nodeId: string, detail: TableDetail, text: string, place: PastePlace): PasteResult | null {
    const node = scenario.nodes.find((n) => n.id === nodeId);
    if (!node || node.existing) return null;
    const rows = readRows(text);
    const { columns: headings, notNames } = headingsOf(rows, node, detail, place.columns);
    const named = headings !== null;
    const columnAt = (index: number): string | null => (headings ?? place.columns)[index] ?? null;
    // A view has the status and its reason side by side. The reason says more, so it is read last.
    const isReason = (index: number) => named && detail.columns.some((c) => c.type === "status" && namesColumn(c, rows[0]?.[index] ?? ""));
    const data = named ? rows.slice(1) : rows;
    const last = place.record + data.length - 1;
    const grows = hasOwnCount(scenario, nodeId) && last > node.count;
    let next = grows ? setCount(scenario, nodeId, last) : scenario;
    const total = recordTotals(next).get(nodeId) ?? 0;

    const filled = new Set<number>();
    const columns = new Set<string>();
    const unread: PasteResult["unread"] = [];
    for (const [row, cells] of data.entries()) {
        const record = place.record + row;
        if (record > total) break;
        for (const [index, cell] of [...cells.entries()].sort(([a], [b]) => Number(isReason(a)) - Number(isReason(b)))) {
            const column = columnAt(index);
            if (column === null || cell.trim() === "") continue;
            const changed = withCell(next, nodeId, record, column, cell, detail);
            if (!changed) {
                unread.push({ record, column, text: cell.trim() });
                continue;
            }
            next = changed;
            filled.add(record);
            columns.add(column);
        }
    }
    const first = rows[0] ?? [];
    const unknown = first.filter((heading, index) => heading.trim() !== "" && columnAt(index) === null);
    const records = [...filled].sort((a, b) => a - b);
    const replaced = records.filter((record) => losesValue(node.records?.[record], next.nodes.find((n) => n.id === nodeId)?.records?.[record]));
    // Rows that fill nothing do not make the card larger either.
    return {
        scenario: records.length > 0 ? next : scenario,
        records,
        replaced,
        columns: [...columns],
        unknown,
        notNames,
        unread,
        rows: data.length,
        left: Math.min(data.length, Math.max(0, last - total)),
        most: hasOwnCount(scenario, nodeId) ? MAX_COUNT : total,
    };
}

/** True when a record had a value or a status of its own that is another one now. */
function losesValue(before: RecordChange | undefined, after: RecordChange | undefined): boolean {
    const status = before?.status;
    if (status && (status.state !== after?.status?.state || status.reason !== after.status.reason)) return true;
    return Object.entries(before?.fields ?? {}).some(([column, value]) => after?.fields?.[column] !== value);
}

/** The plan with a text in the cell of a record; null when the column does not take it. */
function withCell(scenario: Scenario, nodeId: string, record: number, column: string, text: string, detail: TableDetail): Scenario | null {
    if (column === STATUS_COLUMN) {
        const status = readStatusCell(detail.columns, text);
        if (!status) return null;
        const result = setRecordStatus(scenario, nodeId, record, status, detail);
        return result.ok ? result.scenario : null;
    }
    const info = detail.columns.find((c) => c.logicalName === column);
    const value = info ? readCell(info, text) : null;
    if (!info || value === null) return null;
    const result = setRecordValue(scenario, nodeId, record, info, value, detail);
    return result.ok ? result.scenario : null;
}
