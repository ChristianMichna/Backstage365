/** The cells of the data preview without their drawing: what they hold, where a key leads, and what a typed text means. */
import type { ColumnInfo, TableDetail } from "../core/metadata";
import { editableKind, fitsRecord, maxLengthOf, numbersOf, readCell, type FixedValue, type TargetStatus } from "../core/plan";
import { detailsLabel } from "./fieldFormat";
import type { Messages } from "./i18n";

/** What a cell shows, and what the record has of its own there. */
export interface GridCell {
    text: string;
    own: FixedValue | TargetStatus | undefined;
}

export interface GridColumn {
    key: string;
    title: string;
    width: number;
    /** What stands in front of every value of the column and is not part of the cell: the prefix of the run. */
    prefix?: string;
    /** What a cell takes: the values of a column, a status, or nothing (what a lookup points to). */
    takes: ColumnInfo | "status" | null;
    /** The cells by record, beginning with record 1. */
    cells: GridCell[];
}

/** The columns in the order of these keys, new ones behind them. */
export function inOrder(columns: GridColumn[], keys: readonly string[]): GridColumn[] {
    const placeOf = ({ key }: GridColumn) => (keys.includes(key) ? keys.indexOf(key) : keys.length);
    return [...columns].sort((a, b) => placeOf(a) - placeOf(b));
}

export interface CellPlace {
    record: number;
    column: number;
}

/** Records Page Up and Page Down move by. */
const PAGE = 10;

/** The nearest place in a grid of that size. */
export const placeWithin = ({ record, column }: CellPlace, size: { records: number; columns: number }): CellPlace => ({
    record: Math.max(1, Math.min(size.records, record)),
    column: Math.max(0, Math.min(size.columns - 1, column)),
});

/** Where a key leads from a cell that is not open; null for a key that does not move. `chord` is with Ctrl or Cmd. */
export function movedBy(key: string, chord: boolean, { record, column }: CellPlace, size: { records: number; columns: number }): CellPlace | null {
    const moves: Record<string, CellPlace> = {
        ArrowUp: { record: record - 1, column },
        ArrowDown: { record: record + 1, column },
        ArrowLeft: { record, column: column - 1 },
        ArrowRight: { record, column: column + 1 },
        PageUp: { record: record - PAGE, column },
        PageDown: { record: record + PAGE, column },
        Home: { record: chord ? 1 : record, column: 0 },
        End: { record: chord ? size.records : record, column: size.columns - 1 },
    };
    const move = moves[key];
    return move ? placeWithin(move, size) : null;
}

/** True for a column whose cells are typed into; the others have a list to choose from, or take nothing. */
export const isTyped = (column: GridColumn): column is GridColumn & { takes: ColumnInfo } =>
    column.takes !== null && column.takes !== "status" && !["choice", "choices", "boolean"].includes(column.takes.type);

/** The text a cell is edited and copied as: a date counted from the run as it was written, and a number so that it cannot be read as two. */
export function editedText(column: GridColumn, { text, own }: GridCell): string {
    if (!isTyped(column)) return text;
    if (typeof own === "string" && own !== "") return own;
    return (editableKind(column.takes) === "number" ? numbersOf(text)?.[1] : null) ?? text;
}

/** Longest text that is repeated in a message. */
const QUOTED = 40;

/** What a text typed into a cell stands for, or why the column does not take it. */
export function readTyped(
    column: GridColumn & { takes: ColumnInfo },
    text: string,
    detail: TableDetail,
    messages: Messages,
): { value: FixedValue } | { reason: string } {
    const m = messages.preview;
    const info = column.takes;
    const value = readCell(info, text);
    if (value !== null && fitsRecord(detail, info, value)) return { value };
    const hint = () => {
        const most = maxLengthOf(info);
        if (most !== null) return m.atMost(most - (column.prefix?.length ?? 0));
        if (value !== null) return m.allowed(detailsLabel(info, detail, messages));
        if (info.type === "datetime") return info.dateOnly ? m.dateLike : m.timeLike;
        const numbers = numbersOf(text);
        return numbers ? m.twoNumbers(...numbers) : m.numberLike;
    };
    return { reason: m.refused(text.length > QUOTED ? `${text.slice(0, QUOTED)}…` : text, column.title, hint()) };
}
