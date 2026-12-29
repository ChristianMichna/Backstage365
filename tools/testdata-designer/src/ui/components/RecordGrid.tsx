import { useEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { PlanStore } from "../../app/planStore";
import type { TableDetail } from "../../core/metadata";
import { copiedCell, type PastePlace, type TargetStatus } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";
import { editedText, inOrder, isTyped, movedBy, placeWithin, readTyped, type CellPlace, type GridColumn } from "../recordCells";
import { OpenCell, type Editing } from "./OpenCell";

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

const NUMBER_WIDTH = 44;

/** The parts of an open cell that are drawn elsewhere: its calendar, its list. */
const drawnElsewhere = (target: EventTarget | null) => target instanceof Element && target.closest("[data-floating-panel], [role=listbox]") !== null;

/**
 * The records of a card as a table to work in like in a spreadsheet: the arrows move from cell to cell, typing or a click opens one, Enter
 * and Tab take the value and go on, Escape leaves it, Delete gives the record back to its card. What is typed counts for one record.
 */
export function RecordGrid({ plan, nodeId, detail, label, columns: current, records, statuses, onRefused, onPaste }: RecordGridProps) {
    const messages = useMessages();
    const m = messages.preview;
    const grid = useRef<HTMLTableElement>(null);
    /** The active cell by the key of its column: a value for a column that is not on the card yet moves the column to those that are. */
    const [place, setPlace] = useState({ record: 1, key: current[0]?.key });
    const [editing, setEditing] = useState<Editing | null>(null);
    // None moves while a cell is open, or its calendar would lose its place.
    const columns = editing ? inOrder(current, editing.order) : current;
    const size = { records, columns: columns.length };
    // Fewer records or columns than before (an undo, another count): the cell is the nearest one that is left.
    const active = placeWithin({ record: place.record, column: columns.findIndex((c) => c.key === place.key) }, size);
    const column = columns[active.column];
    const cell = column?.cells[active.record - 1];

    /** Set when the focus has to follow the active cell once it is drawn. */
    const follow = useRef(false);
    useEffect(() => {
        if (!follow.current) return;
        follow.current = false;
        const target = grid.current?.querySelector<HTMLElement>("[data-active]");
        if (!target?.contains(document.activeElement)) target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    const placeAt = (at: CellPlace) => setPlace({ record: at.record, key: columns[at.column]?.key });

    /** Opens a cell; `key` is the letter that was typed at it. */
    const open = (at: CellPlace, key = "") => {
        const to = columns[at.column];
        const target = to?.cells[at.record - 1];
        if (!to?.takes || !target) return;
        const initial = editedText(to, target);
        onRefused(null);
        setEditing({ draft: key !== "" && isTyped(to) ? key : initial, initial, refused: false, key, order: columns.map((c) => c.key) });
    };
    const goTo = (to: CellPlace) => {
        follow.current = true;
        placeAt(to);
    };
    /** Closes the open cell; the focus stays with the grid if it was there. */
    const close = () => {
        follow.current = grid.current?.contains(document.activeElement) ?? false;
        setEditing(null);
    };

    /** Gives the record back to its card. */
    const clear = () => {
        onRefused(null);
        if (cell?.own === undefined || !column) return;
        if (column.takes === "status") plan.getState().setRecordStatus(nodeId, active.record, null);
        else plan.getState().setRecordValue(nodeId, active.record, column.key, null);
    };
    /** Takes a text for the open cell. False when the column does not: the reason is on screen, and the cell stays open to correct it. */
    const take = (text: string): boolean => {
        if (!column || !isTyped(column) || !editing) return true;
        if (text === editing.initial) {
            onRefused(null);
            return true;
        }
        if (text.trim() === "") {
            clear();
            return true;
        }
        const read = readTyped(column, text, detail, messages);
        if ("reason" in read) {
            onRefused(read.reason);
            setEditing({ ...editing, draft: text, refused: true });
            return false;
        }
        onRefused(null);
        plan.getState().setRecordValue(nodeId, active.record, column.key, read.value);
        return true;
    };
    /** Takes what was typed and closes the cell, unless the text is refused. */
    const leave = (): boolean => {
        if (editing && !take(editing.draft)) return false;
        setEditing(null);
        return true;
    };

    /**
     * Takes a text while the calendar is open, and closes the cell once it is `done`. It does not wait for the focus to leave: a calendar
     * goes without a blur when the user turns to something else.
     */
    const pick = (text: string, done: boolean) => {
        if (!editing || !take(text)) return;
        follow.current = done;
        setEditing(done ? null : { ...editing, draft: text, initial: text, refused: false });
    };

    const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
        const { key, target, shiftKey } = event;
        const chord = event.ctrlKey || event.metaKey;
        // Ctrl+C and Ctrl+V are for the cells here, not for the cards on the canvas.
        if (chord && ["c", "v"].includes(key.toLowerCase())) event.stopPropagation();
        // Past the last control of a calendar or list the focus is back in its cell, and Tab goes on from there.
        const at = key === "Tab" ? document.activeElement : target;
        if (event.defaultPrevented || event.altKey || !(target instanceof HTMLElement) || !(at instanceof Node && event.currentTarget.contains(at))) return;
        const { record, column: index } = active;
        if (editing) {
            if (key === "Escape") {
                // Only the cell closes, not the drawer the key would otherwise reach.
                event.stopPropagation();
                onRefused(null);
                close();
            } else if (key === "Enter" && !shiftKey && !chord && target.matches("textarea")) {
                if (leave()) goTo(placeWithin({ record: record + 1, column: index }, size));
            } else if (key === "Tab") {
                const cells = (record - 1) * columns.length + index + (shiftKey ? -1 : 1);
                if (cells < 0 || cells >= records * columns.length) return;
                if (leave()) goTo({ record: Math.floor(cells / columns.length) + 1, column: cells % columns.length });
            } else return;
            event.preventDefault();
            return;
        }
        const move = movedBy(key, chord, active, size);
        if (move) goTo(move);
        else if (chord) return;
        else if (key === "Enter" || key === "F2" || key === " ") open(active);
        else if (key === "Delete" || key === "Backspace") clear();
        else if (key.length === 1) open(active, key);
        else return;
        event.preventDefault();
    };

    const onBlur = (event: FocusEvent<HTMLTableElement>) => {
        const next = event.relatedTarget;
        // Another window has the focus now, and the cell stays as it is until the user comes back.
        if (!editing || document.activeElement === event.target) return;
        const opened = grid.current?.querySelector("[data-active]");
        if (!(next instanceof Node && opened?.contains(next)) && !drawnElsewhere(next)) leave();
        // From the box to its calendar: the cell stays open, and the calendar begins with what was typed.
        else if (event.target instanceof HTMLTextAreaElement) pick(editing.draft, false);
    };

    /** The cell something happened in; null for what is drawn elsewhere, such as the list of an open cell. */
    const cellAt = ({ target, currentTarget }: { target: EventTarget; currentTarget: Element }): CellPlace | null => {
        const found = target instanceof Element ? target.closest<HTMLElement>("td[data-column]") : null;
        return found && currentTarget.contains(found) ? { record: Number(found.dataset.record), column: Number(found.dataset.column) } : null;
    };
    const isOpen = (at: CellPlace) => editing !== null && at.record === active.record && at.column === active.column;
    const onClick = (event: MouseEvent<HTMLTableElement>) => {
        const at = cellAt(event);
        if (!at || isOpen(at) || !leave()) return;
        goTo(at);
        open(at);
    };

    const onPasteHere = (event: ClipboardEvent<HTMLTableElement>) => {
        const text = event.clipboardData.getData("text/plain");
        const typing = editing !== null && editing.draft !== editing.initial;
        // One text goes into the open box like any other typing.
        if (!text || (editing && column && isTyped(column) && (typing || !/[\t\r\n]/.test(text)))) return;
        event.preventDefault();
        setEditing(null);
        follow.current = true;
        const from = columns.slice(active.column).map((c) => (c.takes === null ? null : c.key));
        onPaste(text, { record: active.record, columns: from });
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
                    if (at && !editing) placeAt(at);
                }}
                // The open box keeps the focus until the click says whether its text is taken: a reason that appears earlier moves the table.
                onMouseDown={(e) => {
                    const at = cellAt(e);
                    if (editing && at && !(isOpen(at) && e.target instanceof HTMLTextAreaElement)) e.preventDefault();
                }}
                onClick={onClick}
                onPaste={onPasteHere}
                onCopy={(e) => {
                    if (editing || !cell) return;
                    e.preventDefault();
                    e.clipboardData.setData("text/plain", copiedCell(editedText(column, cell)));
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
                                        {isEdited && cell ? (
                                            <OpenCell
                                                name={m.cellLabel(c.title, record)}
                                                column={c}
                                                cell={cell}
                                                statuses={statuses}
                                                editing={editing}
                                                onDraft={(draft) => setEditing({ ...editing, draft, refused: false })}
                                                onValue={(value) => plan.getState().setRecordValue(nodeId, record, c.key, value)}
                                                onStatus={(status) => plan.getState().setRecordStatus(nodeId, record, status)}
                                                onPick={pick}
                                                onClose={close}
                                            />
                                        ) : (
                                            <span className="cell-text">{text}</span>
                                        )}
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
