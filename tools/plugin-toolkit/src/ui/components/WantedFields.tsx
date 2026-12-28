/** Asks what should come out: the result of the run in view, what the user enters, an error, or anything but one. */
import { useId, useState } from "react";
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
    const isError = from?.error != null;
    // An error is rarely what the user wants to keep.
    const first = outcome && !isError ? "this" : "none";
    const kind = before === undefined ? first : before === null ? "none" : isError ? "error" : "other";
    return { kind, rows: rowsOf(from), message: from?.error ?? "" };
}

export function expectedOf({ kind, rows, message }: Answer, outcome: Outcome | null): Expected | null {
    if (kind === "this") return outcome;
    if (kind === "error") return { error: message.trim(), values: [], counts: [] };
    if (kind === "none" || !rows.length) return null;
    const of = (wanted: Row["kind"]) => rows.filter((row) => row.kind === wanted);
    return {
        error: null,
        values: of("value").map(({ name, text }) => ({ name: name.trim(), text })),
        counts: of("count").map(({ name, text }) => ({ name: name.trim(), count: Number(text) })),
    };
}

interface Props {
    outcome: Outcome | null;
    answer: Answer;
    onAnswer: (answer: Answer) => void;
}

export function WantedFields({ outcome, answer, onAnswer }: Props) {
    const messages = useMessages();
    const { wanted: m } = messages;
    const group = useId();
    /** The row the user has just added. */
    const [added, setAdded] = useState<string | null>(null);
    const { kind, rows, message } = answer;
    const change = (id: string, changed: Partial<Row>) => onAnswer({ ...answer, rows: rows.map((row) => (row.id === id ? { ...row, ...changed } : row)) });
    const add = (of: Row["kind"]) => {
        const row = rowOf(of, "", of === "count" ? "1" : "");
        onAnswer({ ...answer, rows: [...rows, row] });
        setAdded(row.id);
    };
    const choice = (of: Answer["kind"], label: string) => (
        <label className="line">
            <input type="radio" name={group} checked={kind === of} onChange={() => onAnswer({ ...answer, kind: of })} />
            {label}
        </label>
    );
    return (
        <fieldset className="wanted">
            <legend>{m.title}</legend>
            {outcome && choice("this", m.same)}
            {outcome && kind === "this" && (
                <div className="wanted-more">
                    <span className="technical case-result">{tellOutcome(outcome, messages)}</span>
                    {isIncomplete(outcome) && <p className="notice">{messages.cases.incomplete}</p>}
                </div>
            )}
            {choice("other", outcome ? m.other : m.certain)}
            {kind === "other" && (
                <div className="wanted-more">
                    {rows.map(({ id, kind: of, name, isNew, text }) => {
                        const label = of === "value" ? m.valueName : m.callName;
                        return (
                            <div key={id} className="wanted-row">
                                {isNew ? (
                                    <input
                                        className="field technical"
                                        aria-label={label}
                                        placeholder={of === "value" ? label : "Create task"}
                                        required
                                        autoFocus={id === added}
                                        value={name}
                                        onChange={({ target }) => change(id, { name: target.value })}
                                    />
                                ) : (
                                    <span className="technical">{name}</span>
                                )}
                                {of === "value" ? (
                                    <input
                                        className="field"
                                        aria-label={isNew ? m.value : name}
                                        placeholder={m.noValue}
                                        value={text}
                                        onChange={({ target }) => change(id, { text: target.value })}
                                    />
                                ) : (
                                    <span className="line">
                                        <input
                                            className="field times"
                                            type="number"
                                            min={0}
                                            required
                                            aria-label={isNew ? m.count : name}
                                            value={text}
                                            onChange={({ target }) => change(id, { text: target.value })}
                                        />
                                        {m.times}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="button bare"
                                    aria-label={m.leaveOut(name || label)}
                                    title={m.leaveOut(name || label)}
                                    onClick={() => onAnswer({ ...answer, rows: rows.filter((row) => row.id !== id) })}
                                >
                                    <Icon name="close" />
                                </button>
                            </div>
                        );
                    })}
                    <div className="line wrap">
                        <button type="button" className="button bare" onClick={() => add("value")}>
                            <Icon name="plus" />
                            {m.addValue}
                        </button>
                        <button type="button" className="button bare" onClick={() => add("count")}>
                            <Icon name="plus" />
                            {m.addCall}
                        </button>
                    </div>
                    <p className="hint">{m.onlyThese}</p>
                </div>
            )}
            {choice("error", m.error)}
            {kind === "error" && (
                <div className="wanted-more">
                    <input
                        className="field"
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
