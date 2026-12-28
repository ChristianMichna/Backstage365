import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

/** A sentence about pasted rows. */
export interface PasteLine {
    text: string;
    /** Something is lost: a part of the rows that is not taken, or a value they take the place of. */
    lost: boolean;
}

/** Such a sentence, with a mark when something is lost. */
export function PasteLineText({ text, lost }: PasteLine) {
    if (!lost) return <span>{text}</span>;
    return (
        <span className="lost">
            <Icon name="alert" size={14} />
            {text}
        </span>
    );
}

interface PasteDialogProps {
    /** The record the first row goes to, unless the user says another one. */
    firstRecord: number;
    /** What the rows would do to the card, a sentence each, and whether that is anything at all. */
    describe: (text: string, record: number) => { lines: PasteLine[]; fits: boolean };
    onApply: (text: string, record: number) => void;
}

/** "Paste from Excel": a box for copied rows that says what they fill before they do. (Ctrl+V in the table does the same without asking.) */
export function PasteDialog({ firstRecord, describe, onApply }: PasteDialogProps) {
    const m = useMessages().preview.paste;
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    /** The copied rows; null while the dialog is closed, so that it adds no hidden text to the page. */
    const [text, setText] = useState<string | null>(null);
    const [start, setStart] = useState("");
    const record = Number(start);
    const { lines, fits } = text?.trim() && Number.isInteger(record) && record > 0 ? describe(text, record) : { lines: [], fits: false };
    return (
        <>
            <button
                type="button"
                className="btn"
                onClick={() => {
                    flushSync(() => {
                        setText("");
                        setStart(String(firstRecord));
                    });
                    dialog.current?.showModal();
                }}
            >
                {m.open}
            </button>
            <dialog ref={dialog} className="confirm paste" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`} onClose={() => setText(null)}>
                {text !== null && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            onApply(text, record);
                            dialog.current?.close();
                        }}
                    >
                        <h1 id={`${id}-title`}>{m.open}</h1>
                        <p id={`${id}-body`}>{m.body}</p>
                        <textarea
                            className="field-input"
                            aria-label={m.box}
                            rows={7}
                            wrap="off"
                            spellCheck={false}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                        <label className="paste-start">
                            {m.start}
                            <input className="field-input" type="number" min={1} value={start} onChange={(e) => setStart(e.target.value)} />
                        </label>
                        <div role="status">
                            {lines.map((line) => (
                                <p key={line.text}>
                                    <PasteLineText {...line} />
                                </p>
                            ))}
                        </div>
                        <div className="confirm-actions">
                            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
                                {m.cancel}
                            </button>
                            <button type="submit" className="btn primary" disabled={!fits}>
                                {m.confirm}
                            </button>
                        </div>
                    </form>
                )}
            </dialog>
        </>
    );
}
