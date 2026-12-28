import { useImperativeHandle, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { EnvironmentInfo } from "../../core/ports";
import { useMessages } from "../i18n/useMessages";

/** What the user is asked to confirm before anything is deleted. */
export interface CleanupQuestion {
    title: string;
    body: string;
    /** What else the user should know, a paragraph each. */
    notes: string[];
    confirm: string;
    onConfirm: () => void;
}

export type AskCleanup = (question: CleanupQuestion) => void;

/** The confirmation in front of everything that deletes: it names the environment, and Enter alone never deletes. */
export function ConfirmCleanup({ askRef, environment }: { askRef: RefObject<AskCleanup | null>; environment: EnvironmentInfo | null }) {
    const m = useMessages().cleanup;
    const dialog = useRef<HTMLDialogElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    /** The dialog's content exists only while it is open. */
    const [question, setQuestion] = useState<CleanupQuestion | null>(null);
    useImperativeHandle(askRef, () => (next) => {
        flushSync(() => setQuestion(next));
        dialog.current?.showModal();
        cancel.current?.focus();
    });
    return (
        <dialog
            ref={dialog}
            className="confirm"
            aria-labelledby="cleanup-confirm-title"
            onClose={(e) => {
                const confirmed = e.currentTarget.returnValue === "confirm";
                e.currentTarget.returnValue = "";
                setQuestion(null);
                if (confirmed) question?.onConfirm();
            }}
        >
            {question && (
                <>
                    <h1 id="cleanup-confirm-title">{question.title}</h1>
                    <p>{question.body}</p>
                    {question.notes.map((note) => (
                        <p key={note}>{note}</p>
                    ))}
                    <p className="confirm-env">
                        <span className="label">{m.environmentIs}</span> <strong>{environment?.name}</strong>
                        {environment?.stage && <span className="env-stage">{environment.stage}</span>}
                        <code className="confirm-url">{environment?.url}</code>
                    </p>
                    <div className="confirm-actions">
                        <button ref={cancel} type="button" className="btn" onClick={() => dialog.current?.close("")}>
                            {m.cancel}
                        </button>
                        <button type="button" className="btn primary" disabled={environment === null} onClick={() => dialog.current?.close("confirm")}>
                            {question.confirm}
                        </button>
                    </div>
                </>
            )}
        </dialog>
    );
}
