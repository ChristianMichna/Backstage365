/** Asks what should come out: the result of the run in view, what the user enters, an error, or anything but one. */
import { useId, useRef, useState } from "react";
import { isEntered, isIncomplete, type Expected, type Outcome } from "../../core/outcome";
import { tellOutcome } from "../cases";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";

interface Row {
    id: string;
    kind: "value" | "count";
    name: string;
    /** Whether the user names it, because no run has. */
    isNew: boolean;
    text: string;
}

export interface Answer {
    kind: "this" | "other" | "error" | "none";
    /** The result that "this" stands for: the one that is saved, or the first one there was while the form is open. Later runs and builds do not change it. */
    result: Outcome | null;
    /** Whether that is the saved one. */
    isSaved: boolean;
    rows: Row[];
    message: string;
}

const rowOf = (kind: Row["kind"], name = "", text = ""): Row => ({ id: crypto.randomUUID(), kind, name, isNew: !name, text });

function rowsOf(from: Expected | null): Row[] {
    const values = from?.values.map(({ name, text }) => rowOf("value", name, (text ?? "").replace(/\s+/g, " "))) ?? [];
    const names = from && !isEntered(from) ? from.calls.map(({ name }) => name) : [];
    const counts = from && isEntered(from) ? from.counts : [...new Set(names)].map((name) => ({ name, count: names.filter((each) => each === name).length }));
    const rows = [...values, ...counts.map(({ name, count }) => rowOf("count", name, String(count)))];
    return rows.length ? rows : [rowOf("value")];
}

/** @param before What was expected until now. Undefined for a new case. */
export function answerFrom(outcome: Outcome | null, before?: Expected | null): Answer {
    const from = before ?? outcome;
    const saved = before && !isEntered(before) ? before : null;
    const isError = from?.error != null;
    // An error is rarely what the user wants to keep.
    const first = outcome && !isError ? "this" : "none";
    const entered = before ? (isError ? "error" : "other") : "none";
    const kind = saved ? "this" : before === undefined ? first : entered;
    return { kind, result: saved ?? outcome, isSaved: saved !== null, rows: rowsOf(from), message: from?.error ?? "" };
}

/** Offers the result of a run that has ended since the user began. What they have entered stays, also an empty message, which stands for any error. */
export const withResult = (answer: Answer, outcome: Outcome | null): Answer =>
    answer.result || !outcome ? answer : { ...answer, result: outcome, rows: filled(answer.rows).length ? answer.rows : rowsOf(outcome) };

const isRowComplete = ({ kind, name, text }: Row): boolean => name.trim() !== "" && (kind === "value" || /^\d+$/.test(text));
/** A line for a value that nobody has filled in asks for nothing. */
const filled = (rows: Row[]): Row[] => rows.filter(({ kind, name, text }) => kind === "count" || name.trim() !== "" || text !== "");
export const isComplete = ({ kind, rows }: Answer): boolean => kind !== "other" || (filled(rows).length > 0 && filled(rows).every(isRowComplete));

export function expectedOf({ kind, result, rows, message }: Answer): Expected | null {
    if (kind === "this") return result;
    if (kind === "error") return { error: message.trim(), values: [], counts: [] };
    if (kind === "none") return null;
    const of = (wanted: Row["kind"]) => filled(rows).filter((row) => row.kind === wanted);
    return {
        error: null,
        values: of("value").map(({ name, text }) => ({ name: name.trim(), text })),
        counts: of("count").map(({ name, text }) => ({ name: name.trim(), count: Number(text) })),
    };
}

interface RowProps {
    row: Row;
    /** The id of the text that says what is missing in it. */
    problem: string | null;
    /** The user begins in it. */
    isAdded: boolean;
    onChange: (changed: Partial<Row>) => void;
    onRemove: () => void;
}

function RowFields({ row: { kind, name, isNew, text }, problem, isAdded, onChange, onRemove }: RowProps) {
    const { wanted: m } = useMessages();
    const label = kind === "value" ? m.valueName : m.callName;
    const describedBy = problem ?? undefined;
    return (
        <div className="wanted-row">
            {isNew ? (
                <input
                    className="field"
                    aria-label={label}
                    placeholder={kind === "value" ? label : m.callExample}
                    aria-invalid={problem !== null && !name.trim()}
                    aria-describedby={describedBy}
                    autoFocus={isAdded}
                    value={name}
                    onChange={({ target }) => onChange({ name: target.value })}
                />
            ) : (
                <span className="technical">{name}</span>
            )}
            {kind === "value" ? (
                <input
                    className="field"
                    aria-label={isNew ? m.value : name}
                    placeholder={m.noValue}
                    value={text}
                    onChange={({ target }) => onChange({ text: target.value })}
                />
            ) : (
                <span className="line">
                    <input
                        className="field times"
                        type="number"
                        min={0}
                        aria-invalid={problem !== null && !/^\d+$/.test(text)}
                        aria-describedby={describedBy}
                        aria-label={isNew ? m.count : name}
                        value={text}
                        onChange={({ target }) => onChange({ text: target.value })}
                    />
                    {m.times}
                </span>
            )}
            <button type="button" className="button bare" aria-label={m.leaveOut(name || label)} title={m.leaveOut(name || label)} onClick={onRemove}>
                <Icon name="close" />
            </button>
        </div>
    );
}

interface Props {
    answer: Answer;
    /** The user has tried to save, so what is missing shows. */
    isChecked: boolean;
    /** Whether the user begins here. */
    isFocused?: boolean;
    onAnswer: (answer: Answer) => void;
}

export function WantedFields({ answer, isChecked, isFocused = false, onAnswer }: Props) {
    const messages = useMessages();
    const { wanted: m } = messages;
    const group = useId();
    const problem = useId();
    const adder = useRef<HTMLButtonElement>(null);
    /** The row the user has just added. */
    const [added, setAdded] = useState<string | null>(null);
    const { kind, result, isSaved, rows, message } = answer;
    /** Those that must be complete. When nothing is filled in, that is all of them. */
    const needed = filled(rows).length ? filled(rows) : rows;
    const change = (id: string, changed: Partial<Row>) => onAnswer({ ...answer, rows: rows.map((row) => (row.id === id ? { ...row, ...changed } : row)) });
    const add = (of: Row["kind"]) => {
        const row = rowOf(of, "", of === "count" ? "1" : "");
        onAnswer({ ...answer, rows: [...rows, row] });
        setAdded(row.id);
    };
    const choice = (of: Answer["kind"], label: string) => (
        <label className="line">
            <input type="radio" name={group} checked={kind === of} autoFocus={isFocused && kind === of} onChange={() => onAnswer({ ...answer, kind: of })} />
            {label}
        </label>
    );
    return (
        <fieldset className="wanted">
            <legend>{m.title}</legend>
            {result && choice("this", isSaved ? m.saved : m.same)}
            {result && kind === "this" && (
                <div className="wanted-more">
                    <span className="technical case-result">{tellOutcome(result, messages)}</span>
                    {isIncomplete(result) && <p className="notice">{messages.cases.incomplete}</p>}
                </div>
            )}
            {choice("other", result ? m.other : m.certain)}
            {kind === "other" && (
                <div className="wanted-more">
                    {rows.map((row) => (
                        <RowFields
                            key={row.id}
                            row={row}
                            problem={isChecked && needed.includes(row) && !isRowComplete(row) ? problem : null}
                            isAdded={row.id === added}
                            onChange={(changed) => change(row.id, changed)}
                            onRemove={() => {
                                onAnswer({ ...answer, rows: rows.filter((each) => each !== row) });
                                adder.current?.focus();
                            }}
                        />
                    ))}
                    <div className="line wrap">
                        <button ref={adder} type="button" className="button bare" onClick={() => add("value")}>
                            <Icon name="plus" />
                            {m.addValue}
                        </button>
                        <button type="button" className="button bare" onClick={() => add("count")}>
                            <Icon name="plus" />
                            {m.addCall}
                        </button>
                    </div>
                    {isChecked && !isComplete(answer) && (
                        <p id={problem} className="problem">
                            {m.incomplete}
                        </p>
                    )}
                    <p className="hint">{result?.error != null ? m.nameThem : m.onlyThese}</p>
                </div>
            )}
            {choice("error", m.error)}
            {kind === "error" && (
                <div className="wanted-more">
                    <textarea
                        className="field"
                        rows={2}
                        aria-label={m.message}
                        placeholder={m.partOfMessage}
                        value={message}
                        onChange={({ target }) => onAnswer({ ...answer, message: target.value })}
                    />
                </div>
            )}
            {choice("none", m.noError)}
        </fieldset>
    );
}
