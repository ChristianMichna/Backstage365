import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useStore } from "zustand";
import type { DeriveStore } from "../../app/deriveStore";
import type { TableDetails } from "../../app/tableDetails";
import { MAX_FOUND_RECORDS, searchableColumns, type FoundRecords } from "../../core/derive";
import { messageOf } from "../../core/errors";
import { searchTables, type TableDetail, type TableSummary } from "../../core/metadata";
import { useMessages } from "../i18n/useMessages";
import type { Messages } from "../i18n/en";
import { rovingTarget } from "../roving";
import { useSearch } from "../useSearch";
import { Icon } from "./Icon";
import { Select } from "./Select";

/** Tables listed at once; an environment has hundreds, and typing finds the others. */
const SHOWN_TABLES = 50;

interface DeriveDialogProps {
    derive: DeriveStore;
    details: TableDetails;
    catalog: readonly TableSummary[];
    /** The plan on the canvas has changes that are not saved; the plan from the record replaces it. */
    unsaved: boolean;
    /** Filled with the function that opens the dialog, so the plan bar can put the button wherever it has room (or in a menu). */
    showRef: { current: (() => void) | null };
}

/** The dialog behind "From a record" (the button belongs to the plan bar): first the table, then a search through its records. */
export function DeriveDialog({ derive, details, catalog, unsaved, showRef }: DeriveDialogProps) {
    const messages = useMessages();
    const m = messages.derive;
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);
    const [table, setTable] = useState<TableSummary | null>(null);
    const status = useStore(derive, (s) => s.status);

    useEffect(() => {
        if (status === "done") dialog.current?.close();
    }, [status]);
    useEffect(() => {
        showRef.current = () => {
            flushSync(() => setOpen(true));
            dialog.current?.showModal();
            dialog.current?.querySelector("input")?.focus();
        };
        return () => {
            showRef.current = null;
        };
    });

    const close = () => dialog.current?.close();
    return (
        <dialog
            ref={dialog}
            className={table ? "confirm derive" : "confirm derive tables"}
            aria-labelledby="derive-title"
            onClose={() => {
                derive.getState().reset();
                setOpen(false);
                setTable(null);
            }}
        >
            {open && (
                <>
                    <h1 id="derive-title">{m.title}</h1>
                    <p>{m.intro}</p>
                    {unsaved && (
                        <p className="confirm-warning">
                            <Icon name="alert" size={14} />
                            <span>
                                <span className="visually-hidden">{messages.planBar.warning}: </span>
                                {m.unsaved}
                            </span>
                        </p>
                    )}
                    {table ? (
                        <RecordSearch
                            key={table.logicalName}
                            derive={derive}
                            details={details}
                            table={table}
                            onBack={() => {
                                derive.getState().reset();
                                setTable(null);
                            }}
                            onCancel={close}
                        />
                    ) : (
                        <TableSearch catalog={catalog} onPick={setTable} onCancel={close} />
                    )}
                </>
            )}
        </dialog>
    );
}

/** A search field over the list of what it finds; the note stands in the list, below the last entry. */
function SearchList({
    label,
    placeholder,
    list,
    text,
    onText,
    beside,
    note,
    children,
}: {
    label: string;
    placeholder: string;
    /** The name of the list. */
    list: string;
    text: string;
    onText: (text: string) => void;
    /** What stands next to the field. */
    beside?: ReactNode;
    note: string | null;
    children: ReactNode;
}) {
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => input.current?.focus(), []);
    return (
        <>
            <div className="derive-search">
                <label className="search">
                    <Icon name="search" size={15} />
                    <input
                        ref={input}
                        type="search"
                        aria-label={label}
                        placeholder={placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        value={text}
                        onChange={(event) => onText(event.target.value)}
                    />
                </label>
                {beside}
            </div>
            <div className="derive-found">
                <ul aria-label={list}>{children}</ul>
                <p role="status">{note}</p>
            </div>
        </>
    );
}

function TableSearch({ catalog, onPick, onCancel }: { catalog: readonly TableSummary[]; onPick: (table: TableSummary) => void; onCancel: () => void }) {
    const m = useMessages().derive;
    const [text, setText] = useState("");
    const found = searchTables(catalog, text);
    const shown = found.slice(0, SHOWN_TABLES);
    /** The one entry the Tab key stops at; the arrows go to the others. */
    const [stop, setStop] = useState(0);
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        const to = rovingTarget(event.key, stop, shown.length, "vertical", false);
        if (to === null) return;
        event.preventDefault();
        event.currentTarget.closest("ul")?.querySelectorAll("button")[to]?.focus();
    };
    return (
        <>
            <h2>{m.whichTable}</h2>
            <SearchList
                label={m.searchTables}
                placeholder={m.searchTables}
                list={m.tables}
                text={text}
                onText={(next) => {
                    setText(next);
                    setStop(0);
                }}
                note={found.length === 0 ? m.noTable(text) : found.length > SHOWN_TABLES ? m.more(SHOWN_TABLES) : null}
            >
                {shown.map((t, index) => (
                    <li key={t.logicalName}>
                        <button
                            type="button"
                            className="derive-row"
                            tabIndex={index === stop ? 0 : -1}
                            onFocus={() => setStop(index)}
                            onKeyDown={onKeyDown}
                            onClick={() => onPick(t)}
                        >
                            <span className="derive-name">{t.displayName}</span> <code>{t.logicalName}</code>
                        </button>
                    </li>
                ))}
            </SearchList>
            <div className="confirm-actions">
                <button type="button" className="btn" onClick={onCancel}>
                    {m.cancel}
                </button>
            </div>
        </>
    );
}

/** What stands below the records: the search is on, or why there is nothing (more) to choose. */
function recordsNote(m: Messages["derive"], found: FoundRecords | { error: string } | null, searching: boolean, text: string, column: string): string | null {
    if (found === null || searching) return m.searching;
    if ("error" in found) return m.failed(found.error);
    if (found.records.length === 0) return m.noRecord(text, column);
    return found.more ? m.more(MAX_FOUND_RECORDS) : null;
}

function RecordSearch({
    derive,
    details,
    table,
    onBack,
    onCancel,
}: {
    derive: DeriveStore;
    details: TableDetails;
    table: TableSummary;
    onBack: () => void;
    onCancel: () => void;
}) {
    const m = useMessages().derive;
    const [detail, setDetail] = useState<TableDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [column, setColumn] = useState("");
    const [text, setText] = useState("");
    const [picked, setPicked] = useState<string | null>(null);
    const [copyParents, setCopyParents] = useState(false);
    const status = useStore(derive, (s) => s.status);
    const error = useStore(derive, (s) => s.error);
    const search = text.trim();
    const find = useCallback(
        async (asked: string) => {
            if (!detail) throw new Error("The table is not loaded yet.");
            return derive.getState().find(detail, column, asked);
        },
        [derive, detail, column],
    );
    const { found, searching } = useSearch(column === "" ? null : search, find);

    useEffect(() => {
        let current = true;
        details.get(table.logicalName).then(
            (loaded) => {
                if (!current) return;
                setDetail(loaded);
                setColumn(searchableColumns(loaded)[0]?.logicalName ?? "");
            },
            (reason: unknown) => {
                if (current) setLoadError(messageOf(reason));
            },
        );
        return () => {
            current = false;
        };
    }, [details, table]);

    const columns = detail ? searchableColumns(detail) : [];
    const records = found && "records" in found ? found.records : [];
    // Only a record in sight can be chosen.
    const chosen = records.find((r) => r.id === picked)?.id ?? null;
    const note =
        loadError !== null
            ? m.failed(loadError)
            : detail && columns.length === 0
              ? m.notSearchable
              : recordsNote(m, found, searching, search, columns.find((c) => c.logicalName === column)?.displayName ?? column);
    const create = () => {
        if (chosen !== null && status !== "running") void derive.getState().derive({ table: table.logicalName, id: chosen, copyParents });
    };

    return (
        <>
            <div className="derive-table">
                <h2>{m.whichRecord(table.displayName)}</h2>
                <button type="button" className="link-btn" onClick={onBack}>
                    {m.otherTable}
                </button>
            </div>
            <SearchList
                label={m.searchRecords(table.displayName)}
                placeholder={m.searchRecords(table.displayName)}
                list={m.records}
                text={text}
                onText={setText}
                beside={
                    columns.length > 1 && (
                        <Select
                            className="field-input"
                            label={m.searchIn}
                            value={column}
                            options={columns.map((c) => ({ value: c.logicalName, label: m.inColumn(c.displayName) }))}
                            onChange={setColumn}
                        />
                    )
                }
                note={note}
            >
                {records.map((r) => (
                    <li key={r.id}>
                        <label className="derive-row" onDoubleClick={create}>
                            <input
                                type="radio"
                                name="derive-record"
                                checked={chosen === r.id}
                                onChange={() => {
                                    // What went wrong with another record is over.
                                    derive.getState().reset();
                                    setPicked(r.id);
                                }}
                            />
                            <span className="derive-name">{r.name}</span> {r.match !== null && <span className="derive-match">{r.match}</span>}{" "}
                            {r.changed && <span className="derive-changed">{m.changed(r.changed)}</span>}
                        </label>
                    </li>
                ))}
            </SearchList>
            <fieldset className="derive-linked" disabled={status === "running"}>
                <legend>{m.linked}</legend>
                <label>
                    <input type="radio" name="derive-linked" checked={!copyParents} onChange={() => setCopyParents(false)} />
                    {m.linkedKeep}
                </label>
                <label>
                    <input type="radio" name="derive-linked" checked={copyParents} onChange={() => setCopyParents(true)} />
                    {m.linkedCopy}
                </label>
            </fieldset>
            {status === "failed" && error && <p role="alert">{error.kind === "gone" ? m.gone : m.failed(error.text)}</p>}
            <div className="confirm-actions">
                <button type="button" className="btn" onClick={onCancel}>
                    {m.cancel}
                </button>
                <button type="button" className="btn primary" disabled={chosen === null} aria-disabled={status === "running"} onClick={create}>
                    {status === "running" ? m.running : m.derive}
                </button>
            </div>
        </>
    );
}
