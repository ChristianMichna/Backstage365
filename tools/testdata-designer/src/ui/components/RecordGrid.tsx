import { useEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { PlanStore } from "../../app/planStore";
import type { ColumnInfo, TableDetail } from "../../core/metadata";
import { fitsRecord, maxLengthOf, readCell, splitOptionValues, type FixedValue, type PastePlace, type TargetStatus } from "../../core/plan";
import { detailsLabel, valueText } from "../fieldFormat";
import { useMessages } from "../i18n/useMessages";
import { ChoicesValue } from "./ChoicesValue";
import { useCalendar } from "./DateValue";
import { Select } from "./Select";

/** A cell of the grid: what it shows, and what the record has of its own there. */
interface GridCell {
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

interface RecordGridProps {
    plan: PlanStore;
    nodeId: string;
    detail: TableDetail;
    label: string;
    columns: GridColumn[];
    records: number;
    /** The statuses a record can end in, for a column that takes one. */
    statuses: Array<{ value: string; label: string; status: TargetStatus }>;
    /** Says why a text was not taken; null once the user goes on. */
    onRefused: (reason: string | null) => void;
    /** Rows were copied somewhere else and pasted at a cell. */
    onPaste: (text: string, place: PastePlace) => void;
}

/** Records Page Up and Page Down move by. */
const PAGE = 10;
const NUMBER_WIDTH = 44;

type Editing = { draft: string; initial: string; refused: boolean };

const statusKey = (status: TargetStatus) => `${String(status.state)}|${String(status.reason)}`;

/** The parts of an open cell that are drawn elsewhere: its calendar, its list. */
const drawnElsewhere = (target: EventTarget | null) => target instanceof Element && target.closest("[data-floating-panel], [role=listbox]") !== null;

/**
 * The records of a card as a table to work in like in a spreadsheet: the arrows move from cell to cell, typing or a click opens one, Enter
 * and Tab take the value and go on, Escape leaves it, Delete gives the record back to its card. What is typed counts for one record.
 */
export function RecordGrid({ plan, nodeId, detail, label, columns, records, statuses, onRefused, onPaste }: RecordGridProps) {
    const messages = useMessages();
    const m = messages.preview;
    const grid = useRef<HTMLTableElement>(null);
    const [place, setPlace] = useState({ record: 1, column: 0 });
    const [editing, setEditing] = useState<Editing | null>(null);
    // Fewer records or columns than before (an undo, another count): the cell is the nearest one that is left.
    const active = { record: Math.min(place.record, records), column: Math.min(place.column, columns.length - 1) };
    const column = columns[active.column];
    const cell = column?.cells[active.record - 1];

    /** Set when the focus has to follow the active cell once it is drawn. */
    const follow = useRef(false);
    useEffect(() => {
        if (!follow.current) return;
        follow.current = false;
        const target = grid.current?.querySelector<HTMLElement>("[data-active]");
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });

    const isTyped = column !== undefined && column.takes !== null && column.takes !== "status" && !["choice", "choices", "boolean"].includes(column.takes.type);

    /** Opens the active cell, or the one that was clicked; `draft` is what was typed already. */
    const open = (at: typeof place, draft?: string) => {
        const target = columns[at.column]?.cells[at.record - 1];
        if (!target || !columns[at.column]?.takes) return;
        // A date counted from the run is shown as the day it gives, and edited as it was written.
        const initial = typeof target.own === "string" && target.own !== "" ? target.own : target.text;
        onRefused(null);
        setEditing({ draft: draft ?? initial, initial, refused: false });
    };
    const goTo = (record: number, index: number) => {
        follow.current = true;
        setPlace({ record: Math.max(1, Math.min(records, record)), column: Math.max(0, Math.min(columns.length - 1, index)) });
    };
    /** Closes the open cell; the focus stays with the grid if it was there. */
    const close = () => {
        follow.current = grid.current?.contains(document.activeElement) ?? false;
        setEditing(null);
    };

    const setValue = (value: FixedValue | null) => {
        if (column) plan.getState().setRecordValue(nodeId, active.record, column.key, value);
    };
    const setStatus = (key: string) => {
        plan.getState().setRecordStatus(nodeId, active.record, statuses.find((s) => s.value === key)?.status ?? null);
    };
    const clear = () => {
        if (cell?.own === undefined) return;
        onRefused(null);
        if (column?.takes === "status") setStatus("");
        else setValue(null);
    };

    /** Takes a text for the open cell. False, with the reason on screen, when the column does not. */
    const take = (text: string): boolean => {
        const info = column?.takes;
        if (!isTyped || !info || info === "status" || !editing || text === editing.initial) return true;
        if (text.trim() === "") {
            clear();
            return true;
        }
        const value = readCell(info, text);
        if (value !== null && fitsRecord(detail, info, value)) {
            onRefused(null);
            setValue(value);
            return true;
        }
        onRefused(m.refused(text.length > 40 ? `${text.slice(0, 40)}…` : text, column.title, hintFor(info, value !== null)));
        return false;
    };
    const hintFor = (info: ColumnInfo, read: boolean): string => {
        const most = maxLengthOf(info);
        if (most !== null) return m.atMost(most - (column?.prefix?.length ?? 0));
        if (read) return m.allowed(detailsLabel(info, detail, messages));
        if (info.type !== "datetime") return m.numberLike;
        return info.dateOnly ? m.dateLike : m.timeLike;
    };
    /** Takes what was typed and goes on to another cell; a refused text stays open to be corrected. */
    const finish = (record: number, index: number) => {
        if (editing && !take(editing.draft)) {
            setEditing({ ...editing, refused: true });
            return;
        }
        setEditing(null);
        goTo(record, index);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
        const { key, target, shiftKey } = event;
        const chord = event.ctrlKey || event.metaKey;
        // Ctrl+C and Ctrl+V are for the cells here, not for the cards on the canvas.
        if (chord && ["c", "v"].includes(key.toLowerCase())) event.stopPropagation();
        if (event.defaultPrevented || event.altKey || !(target instanceof HTMLElement) || !event.currentTarget.contains(target)) return;
        const { record, column: index } = active;
        if (editing) {
            if (key === "Escape") {
                // Only the cell closes, not the drawer the key would otherwise reach.
                event.stopPropagation();
                onRefused(null);
                close();
            } else if (key === "Enter" && !shiftKey && !chord && target.matches("textarea")) finish(record + 1, index);
            else if (key === "Tab") {
                const cells = (record - 1) * columns.length + index + (shiftKey ? -1 : 1);
                if (cells < 0 || cells >= records * columns.length) return;
                finish(Math.floor(cells / columns.length) + 1, cells % columns.length);
            } else return;
            event.preventDefault();
            return;
        }
        const last = columns.length - 1;
        const moves: Record<string, [number, number]> = {
            ArrowUp: [record - 1, index],
            ArrowDown: [record + 1, index],
            ArrowLeft: [record, index - 1],
            ArrowRight: [record, index + 1],
            PageUp: [record - PAGE, index],
            PageDown: [record + PAGE, index],
            Home: [chord ? 1 : record, 0],
            End: [chord ? records : record, last],
        };
        const move = moves[key];
        if (move) goTo(...move);
        else if (chord) return;
        else if (key === "Enter" || key === "F2" || key === " ") open(active);
        else if (key === "Delete" || key === "Backspace") clear();
        else if (key.length === 1) {
            open(active, isTyped ? key : undefined);
            // The first letter of a choice looks for it in the list, once that is there.
            if (!isTyped) firstKey.current = key;
        } else return;
        event.preventDefault();
    };

    /** What was typed at a cell with a list to choose from. */
    const firstKey = useRef<string | null>(null);
    const isOpen = editing !== null;
    useEffect(() => {
        const key = firstKey.current;
        firstKey.current = null;
        if (!isOpen) return;
        const field = grid.current?.querySelector<HTMLElement>("[data-active] textarea, [data-active] button");
        field?.focus({ preventScroll: true });
        if (field instanceof HTMLTextAreaElement) {
            if (field.value === field.defaultValue && field.dataset.typed === undefined) field.select();
            else field.setSelectionRange(field.value.length, field.value.length);
        } else if (key !== null && field?.role === "combobox") field.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
        else field?.click();
    }, [isOpen, active.record, active.column]);

    const onBlur = (event: FocusEvent<HTMLTableElement>) => {
        const next = event.relatedTarget;
        // Another window has the focus now, and the cell stays as it is until the user comes back.
        if (!editing || document.activeElement === event.target) return;
        const open = grid.current?.querySelector("[data-active]");
        if ((next instanceof Node && open?.contains(next)) || drawnElsewhere(next)) return;
        take(editing.draft);
        setEditing(null);
    };

    /** The cell something happened in; null for what is drawn elsewhere, such as the list of an open cell. */
    const cellAt = ({ target, currentTarget }: { target: EventTarget; currentTarget: Element }) => {
        const found = target instanceof Element ? target.closest<HTMLElement>("td[data-column]") : null;
        return found && currentTarget.contains(found) ? { record: Number(found.dataset.record), column: Number(found.dataset.column) } : null;
    };
    const onClick = (event: MouseEvent<HTMLTableElement>) => {
        const at = cellAt(event);
        if (!at) return;
        if (editing && at.record === active.record && at.column === active.column) return;
        follow.current = true;
        setPlace(at);
        open(at);
    };

    const onPasteHere = (event: ClipboardEvent<HTMLTableElement>) => {
        const text = event.clipboardData.getData("text/plain");
        const typing = editing !== null && editing.draft !== editing.initial;
        // One text goes into the open cell like any other typing.
        if (!text || (editing && (typing || !/[\t\r\n]/.test(text)))) return;
        event.preventDefault();
        setEditing(null);
        follow.current = true;
        const from = columns.slice(active.column).map((c) => (c.takes === null ? null : c.key));
        onPaste(text, { record: active.record, columns: from });
    };

    const field = () => {
        if (!column?.takes || !cell || !editing) return null;
        const name = m.cellLabel(column.title, active.record);
        const { takes } = column;
        if (takes === "status" || takes.type === "choice" || takes.type === "boolean") {
            const options = takes === "status" ? statuses : optionsOf(takes);
            const own = cell.own === undefined ? "" : typeof cell.own === "object" ? statusKey(cell.own) : String(cell.own);
            const choose = (next: string) => {
                if (takes === "status") setStatus(next);
                else setValue(next === "" ? null : takes.type === "boolean" ? next === "true" : Number(next));
            };
            return (
                <Select
                    className="field-input"
                    label={name}
                    value={own}
                    options={[{ value: "", label: m.fromCard }, ...options]}
                    onChange={choose}
                    onClose={close}
                />
            );
        }
        if (takes.type === "choices") {
            const chosen = typeof cell.own === "string" ? splitOptionValues(cell.own).map(Number) : [];
            return (
                <ChoicesValue
                    className="field-input"
                    label={name}
                    options={takes.options}
                    chosen={chosen}
                    text={chosen.length > 0 ? cell.text : m.fromCard}
                    empty={chosen.length === 0}
                    onChange={(values) => setValue(values.length === 0 ? null : values.join(","))}
                />
            );
        }
        const box = {
            name,
            draft: editing.draft,
            typed: editing.draft !== editing.initial,
            refused: editing.refused,
            onDraft: (draft: string) => setEditing({ ...editing, draft, refused: false }),
        };
        if (takes.type !== "datetime") return <TextCell {...box} />;
        const pick = (text: string, done: boolean) => {
            // A day is all there is to say; with a time the calendar stays open for it.
            if (!done) setEditing({ ...editing, draft: text, refused: false });
            else if (take(text)) {
                follow.current = true;
                setEditing(null);
            }
        };
        return <DateCell {...box} column={column.title} dateOnly={takes.dateOnly} onPick={pick} />;
    };

    const style = {
        minWidth: columns.reduce((sum, c) => sum + c.width, NUMBER_WIDTH),
        "--number-width": `${String(NUMBER_WIDTH)}px`,
        "--first-width": `${String(columns[0]?.width ?? 0)}px`,
    } as CSSProperties;

    return (
        <div className="fields-scroll">
            <table
                ref={grid}
                role="grid"
                className="fields record-grid"
                aria-label={label}
                aria-rowcount={records + 1}
                style={style}
                onKeyDown={onKeyDown}
                onBlur={onBlur}
                onFocus={(e) => {
                    const at = cellAt(e);
                    if (at && !editing) setPlace(at);
                }}
                onClick={onClick}
                onPaste={onPasteHere}
                onCopy={(e) => {
                    if (editing || !cell) return;
                    e.preventDefault();
                    e.clipboardData.setData("text/plain", cell.text);
                }}
            >
                <colgroup>
                    <col style={{ width: NUMBER_WIDTH }} />
                    {columns.map((c) => (
                        <col key={c.key} style={{ width: c.width }} />
                    ))}
                </colgroup>
                <thead>
                    <tr>
                        <th scope="col">#</th>
                        {columns.map((c) => (
                            <th key={c.key} scope="col" title={c.prefix ? `${c.title}\n${m.prefixTitle(c.prefix)}` : c.title}>
                                {c.title}
                                {c.prefix && (
                                    <>
                                        {" "}
                                        <span className="run-prefix">{c.prefix}…</span>
                                    </>
                                )}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {Array.from({ length: records }, (_, i) => i + 1).map((record) => (
                        <tr key={record}>
                            <th scope="row">{record}</th>
                            {columns.map((c, index) => {
                                const { text = "", own } = c.cells[record - 1] ?? {};
                                const isActive = record === active.record && index === active.column;
                                const isEdited = isActive && editing !== null;
                                return (
                                    <td
                                        key={c.key}
                                        role="gridcell"
                                        tabIndex={isActive && !isEdited ? 0 : -1}
                                        data-active={isActive ? "" : undefined}
                                        data-record={record}
                                        data-column={index}
                                        aria-readonly={c.takes === null || undefined}
                                        className={[c.takes ? "editable" : "", own === undefined ? "" : "own", isEdited ? "open" : ""]
                                            .filter(Boolean)
                                            .join(" ")}
                                        title={isEdited ? undefined : own === undefined ? text : `${text}\n${m.ownTitle}`}
                                    >
                                        {isEdited ? field() : <span className="cell-text">{text}</span>}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** The values of a choice or yes/no column. */
function optionsOf(column: ColumnInfo): Array<{ value: string; label: string }> {
    if (column.type === "choice") return column.options.map((o) => ({ value: String(o.value), label: o.label }));
    return [true, false].map((value) => ({ value: String(value), label: valueText(column, value) }));
}

interface TextCellProps {
    name: string;
    draft: string;
    /** True once the user changed the text; before that it is selected, so that typing replaces it. */
    typed: boolean;
    refused: boolean;
    onDraft: (draft: string) => void;
}

/** The box of an open cell. It lies over the cells beside and below it when the text needs more room, so that all of it can be read. */
function TextCell({ name, draft, typed, refused, onDraft }: TextCellProps) {
    const { fromCard } = useMessages().preview;
    return (
        <textarea
            rows={1}
            aria-label={name}
            aria-invalid={refused || undefined}
            placeholder={fromCard}
            data-typed={typed ? "" : undefined}
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
        />
    );
}

/** The box of an open cell with a date, with the calendar beside it. */
function DateCell({ column, dateOnly, onPick, ...box }: TextCellProps & { column: string; dateOnly: boolean; onPick: (text: string, done: boolean) => void }) {
    const { control, calendar } = useCalendar({ column, value: box.draft, dateOnly, onPick });
    return (
        <span
            ref={control}
            className="cell-date"
            onKeyDown={(e) => {
                if (!e.altKey || e.key !== "ArrowDown" || !(e.target instanceof HTMLTextAreaElement)) return;
                e.preventDefault();
                e.currentTarget.querySelector("button")?.click();
            }}
        >
            <TextCell {...box} />
            {calendar}
        </span>
    );
}
