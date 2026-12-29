import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ColumnInfo } from "../../core/metadata";
import { readCell, splitOptionValues, statusKey, type FixedValue, type TargetStatus } from "../../core/plan";
import { valueText } from "../fieldFormat";
import { useMessages } from "../i18n/useMessages";
import type { GridCell, GridColumn } from "../recordCells";
import { ChoicesValue } from "./ChoicesValue";
import { useCalendar } from "./DateValue";
import { Select } from "./Select";

/** What the user is doing in the open cell. */
export interface Editing {
    draft: string;
    /** The text the cell was opened with. */
    initial: string;
    /** The draft was not taken, and the reason is on screen. */
    refused: boolean;
    /** The key that opened a cell with a list to choose from: its first letter. */
    key: string;
    /** The keys of the columns as they stood when the cell was opened. */
    order: readonly string[];
}

interface OpenCellProps {
    /** The accessible name. */
    name: string;
    column: GridColumn;
    cell: GridCell;
    /** The statuses a record can end in, for a column that takes one. */
    statuses: ReadonlyArray<{ value: string; label: string; status: TargetStatus }>;
    editing: Editing;
    onDraft: (draft: string) => void;
    /** Something was chosen from a list; null is the value of the card. */
    onValue: (value: FixedValue | null) => void;
    onStatus: (status: TargetStatus | null) => void;
    /** A day or a time was picked in the calendar; `done` once that is all there is to say. */
    onPick: (text: string, done: boolean) => void;
    onClose: () => void;
}

/** The box of the open cell of the data preview: a text, a date with its calendar, or a list to choose from, which opens at once. */
export function OpenCell({ name, column, cell, statuses, editing, onDraft, onValue, onStatus, onPick, onClose }: OpenCellProps) {
    const { fromCard } = useMessages().preview;
    const { takes } = column;
    const { own } = cell;
    if (takes === null) return null;
    if (takes === "status" || takes.type === "choice" || takes.type === "boolean") {
        const options = takes === "status" ? statuses : optionsOf(takes);
        const choose = (next: string) => {
            if (takes === "status") onStatus(statuses.find((s) => s.value === next)?.status ?? null);
            else onValue(next === "" ? null : takes.type === "boolean" ? next === "true" : Number(next));
        };
        return (
            <Pressed>
                <Select
                    className="field-input"
                    label={name}
                    value={own === undefined ? "" : typeof own === "object" ? statusKey(own) : String(own)}
                    options={[{ value: "", label: fromCard }, ...options]}
                    firstLetter={editing.key}
                    onChange={choose}
                    onClose={onClose}
                />
            </Pressed>
        );
    }
    if (takes.type === "choices") {
        const chosen = typeof own === "string" ? splitOptionValues(own).map(Number) : [];
        return (
            <Pressed>
                <ChoicesValue
                    className="field-input"
                    label={name}
                    options={takes.options}
                    chosen={chosen}
                    text={chosen.length > 0 ? cell.text : fromCard}
                    empty={chosen.length === 0}
                    onChange={(values) => onValue(values.length === 0 ? null : values.join(","))}
                />
            </Pressed>
        );
    }
    const box = { name, editing, onDraft };
    if (takes.type !== "datetime") return <TextCell {...box} />;
    return <DateCell {...box} title={column.title} column={takes} dateOnly={takes.dateOnly} onPick={onPick} />;
}

/** The values of a choice or yes/no column. */
function optionsOf(column: ColumnInfo): Array<{ value: string; label: string }> {
    if (column.type === "choice") return column.options.map((o) => ({ value: String(o.value), label: o.label }));
    return [true, false].map((value) => ({ value: String(value), label: valueText(column, value) }));
}

/** Opens the list inside, as if its button was pressed. */
function Pressed({ children }: { children: ReactNode }) {
    const cell = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        const button = cell.current?.querySelector("button");
        button?.focus({ preventScroll: true });
        button?.click();
    }, []);
    return <span ref={cell}>{children}</span>;
}

interface TextCellProps {
    name: string;
    editing: Editing;
    onDraft: (draft: string) => void;
}

/** The box of an open cell. It lies over the cells beside and below it when the text needs more room, so that all of it can be read. */
function TextCell({ name, editing, onDraft }: TextCellProps) {
    const { fromCard } = useMessages().preview;
    const box = useRef<HTMLTextAreaElement>(null);
    /** The text it was opened with is replaced by typing; a letter that opened it is the beginning of a new one. */
    const [from] = useState(editing.draft === editing.initial ? 0 : editing.draft.length);
    useEffect(() => {
        box.current?.focus({ preventScroll: true });
        box.current?.setSelectionRange(from, box.current.value.length);
    }, [from]);
    return (
        <textarea
            ref={box}
            rows={1}
            aria-label={name}
            aria-invalid={editing.refused || undefined}
            placeholder={fromCard}
            value={editing.draft}
            onChange={(e) => onDraft(e.target.value)}
        />
    );
}

interface DateCellProps extends TextCellProps {
    title: string;
    column: ColumnInfo;
    dateOnly: boolean;
    onPick: (text: string, done: boolean) => void;
}

/** The box of an open cell with a date, with the calendar beside it. */
function DateCell({ title, column, dateOnly, onPick, ...box }: DateCellProps) {
    const { draft } = box.editing;
    const { control, calendar } = useCalendar({ column: title, value: String(readCell(column, draft) ?? draft), dateOnly, onPick });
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
